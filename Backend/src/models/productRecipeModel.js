import baseLogger from '../utils/logger.js';

const logger = baseLogger.child({ context: 'ProductRecipeModel' });

const makeRecipeError = (code, message) => {
    const error = new Error(message);
    error.code = code;
    return error;
};

export const getRecipesByProductId = async (conn, productId) => {
    logger.debug(`Fetching recipes for product ID: ${productId}`);
    const sql = `
        SELECT pr.*, i.name AS inventory_name, i.stock_unit,
               i.stock_available, i.is_available AS inventory_is_available
        FROM product_recipes pr
        LEFT JOIN inventories i ON pr.inventory_id = i.id
        WHERE pr.product_id = ?
        ORDER BY pr.id ASC
    `;
    const [rows] = await conn.execute(sql, [productId]);
    logger.info(`Fetched ${rows.length} recipe items for product ID: ${productId}`);
    return rows;
};

export const saveProductRecipes = async (conn, productId, recipes) => {
    logger.debug(`Updating recipes for product ID: ${productId}`);
    await conn.execute('DELETE FROM product_recipes WHERE product_id = ?', [productId]);

    if (Array.isArray(recipes) && recipes.length > 0) {
        for (const recipe of recipes) {
            const inventoryId = Number(recipe.inventory_id);
            const quantityRequired = Number(recipe.quantity_required);
            if (inventoryId > 0 && Number.isFinite(quantityRequired) && quantityRequired > 0) {
                await conn.execute(
                    'INSERT INTO product_recipes (product_id, inventory_id, quantity_required) VALUES (?, ?, ?)',
                    [productId, inventoryId, quantityRequired]
                );
            }
        }
    }

    logger.info(`Saved recipes for product ID: ${productId}`);
    return true;
};

export const deductInventoryStockForProduct = async (conn, productId, orderQuantity, selectedVariantIds = []) => {
    const quantity = Number(orderQuantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
        throw makeRecipeError('RECIPE_INVALID_QUANTITY', 'Jumlah pesanan tidak valid.');
    }

    const [[product]] = await conn.execute(
        'SELECT id, is_available FROM products WHERE id = ? FOR UPDATE',
        [productId]
    );
    if (!product) throw makeRecipeError('RECIPE_PRODUCT_NOT_FOUND', 'Menu yang dipilih tidak ditemukan.');
    if (Number(product.is_available) !== 1) {
        throw makeRecipeError('RECIPE_PRODUCT_UNAVAILABLE', 'Menu sedang tidak tersedia untuk dipesan.');
    }

    const [baseRecipes] = await conn.execute(
        `SELECT pr.inventory_id, pr.quantity_required,
                i.name AS inventory_name, i.stock_unit, i.stock_available, i.real_stock,
                i.is_available AS inventory_is_available
         FROM product_recipes pr
         INNER JOIN inventories i ON i.id = pr.inventory_id
         WHERE pr.product_id = ?
         FOR UPDATE`,
        [productId]
    );
    if (baseRecipes.length === 0) {
        throw makeRecipeError('RECIPE_REQUIRED', 'Menu tidak dapat dipesan karena belum memiliki komposisi bahan baku.');
    }

    // Kuantitas dasar resep disimpan per satu porsi. Jika bahan yang sama muncul
    // lebih dari sekali pada resep, seluruh takaran dijumlahkan terlebih dahulu.
    const requirementMap = new Map();
    for (const recipe of baseRecipes) {
        const inventoryId = Number(recipe.inventory_id);
        const baseQuantity = Number(recipe.quantity_required);
        if (!inventoryId || !Number.isFinite(baseQuantity) || baseQuantity <= 0) {
            throw makeRecipeError('RECIPE_INVALID', 'Komposisi bahan dasar menu tidak valid. Periksa resep menu di Manajemen Menu.');
        }
        const current = requirementMap.get(inventoryId) || {
            inventory_id: inventoryId,
            inventory_name: recipe.inventory_name,
            stock_unit: recipe.stock_unit,
            stock_available: Number(recipe.stock_available),
            real_stock: Number(recipe.real_stock),
            inventory_is_available: Number(recipe.inventory_is_available),
            quantity_per_portion: 0
        };
        current.quantity_per_portion += baseQuantity;
        requirementMap.set(inventoryId, current);
    }

    const variantIds = [...new Set((Array.isArray(selectedVariantIds) ? selectedVariantIds : [])
        .map(Number).filter(id => Number.isInteger(id) && id > 0))];

    if (variantIds.length > 0) {
        const placeholders = variantIds.map(() => '?').join(',');
        const [variantChanges] = await conn.execute(
            `SELECT pvr.variant_id, pvr.inventory_id, pvr.quantity_adjustment,
                    i.name AS inventory_name, i.stock_unit, i.stock_available, i.real_stock,
                    i.is_available AS inventory_is_available
             FROM product_variant_recipes pvr
             INNER JOIN product_variants pv ON pv.id = pvr.variant_id
             INNER JOIN inventories i ON i.id = pvr.inventory_id
             WHERE pv.product_id = ? AND pvr.variant_id IN (${placeholders})
             FOR UPDATE`,
            [productId, ...variantIds]
        );

        for (const change of variantChanges) {
            const inventoryId = Number(change.inventory_id);
            const adjustment = Number(change.quantity_adjustment);
            if (!inventoryId || !Number.isFinite(adjustment)) {
                throw makeRecipeError('RECIPE_VARIANT_INVALID', 'Pengaturan bahan pada varian tidak valid.');
            }
            const current = requirementMap.get(inventoryId) || {
                inventory_id: inventoryId,
                inventory_name: change.inventory_name,
                stock_unit: change.stock_unit,
                stock_available: Number(change.stock_available),
                real_stock: Number(change.real_stock),
                inventory_is_available: Number(change.inventory_is_available),
                quantity_per_portion: 0
            };
            current.quantity_per_portion += adjustment;
            // An adjustment may not make ingredient consumption negative.
            if (current.quantity_per_portion < -0.000001) {
                throw makeRecipeError(
                    'RECIPE_VARIANT_OVER_REDUCTION',
                    `Varian membuat takaran ${current.inventory_name || 'bahan baku'} menjadi negatif. Periksa penyesuaian resep varian.`
                );
            }
            requirementMap.set(inventoryId, current);
        }
    }

    // Aggregate the final recipe per ingredient before checking/deducting stock.
    const requirements = [...requirementMap.values()]
        .map(item => ({ ...item, totalRequired: Math.max(0, item.quantity_per_portion) * quantity }))
        .filter(item => item.totalRequired > 0.000001);

    const insufficient = requirements.find(item => (
        !Number.isFinite(item.totalRequired)
        || item.inventory_is_available !== 1
        || item.stock_available < item.totalRequired
    ));
    if (insufficient) {
        throw makeRecipeError(
            'RECIPE_STOCK_INSUFFICIENT',
            `Stok ${insufficient.inventory_name || 'bahan baku'} tidak mencukupi untuk varian/pesanan ini. Dibutuhkan ${insufficient.totalRequired} ${insufficient.stock_unit || ''}, tersedia ${insufficient.stock_available}.`.trim()
        );
    }

    for (const recipe of requirements) {
        const [result] = await conn.execute(
            `UPDATE inventories
             SET stock_available = stock_available - ?,
                 real_stock = GREATEST(0, real_stock - ?),
                 is_available = IF(stock_available - ? <= 0, 0, is_available)
             WHERE id = ? AND is_available = 1 AND stock_available >= ?`,
            [recipe.totalRequired, recipe.totalRequired, recipe.totalRequired, recipe.inventory_id, recipe.totalRequired]
        );
        if (result.affectedRows === 0) {
            throw makeRecipeError(
                'RECIPE_STOCK_INSUFFICIENT',
                `Stok ${recipe.inventory_name || 'bahan baku'} berubah dan tidak lagi mencukupi. Silakan coba kembali.`
            );
        }
    }

    return requirements.map(item => ({
        inventory_id: item.inventory_id,
        quantity_deducted: item.totalRequired,
        real_stock_deducted: Math.min(Math.max(0, Number(item.real_stock) || 0), item.totalRequired)
    }));
};

export const restoreInventoryStockForProduct = async (conn, productId, orderQuantity, selectedVariantIds = []) => {
    const quantity = Number(orderQuantity);
    if (!Number.isFinite(quantity) || quantity <= 0) return true;

    const [baseRecipes] = await conn.execute(
        'SELECT inventory_id, quantity_required FROM product_recipes WHERE product_id = ? FOR UPDATE',
        [productId]
    );
    const requirements = new Map();

    for (const recipe of baseRecipes) {
        const inventoryId = Number(recipe.inventory_id);
        const baseQuantity = Number(recipe.quantity_required);
        if (!inventoryId || !Number.isFinite(baseQuantity) || baseQuantity <= 0) continue;
        requirements.set(inventoryId, (requirements.get(inventoryId) || 0) + baseQuantity);
    }

    const variantIds = [...new Set((Array.isArray(selectedVariantIds) ? selectedVariantIds : [])
        .map(Number).filter(id => Number.isInteger(id) && id > 0))];

    if (variantIds.length > 0) {
        const placeholders = variantIds.map(() => '?').join(',');
        const [variantChanges] = await conn.execute(
            `SELECT pvr.inventory_id, pvr.quantity_adjustment
             FROM product_variant_recipes pvr
             INNER JOIN product_variants pv ON pv.id = pvr.variant_id
             WHERE pv.product_id = ? AND pvr.variant_id IN (${placeholders})
             FOR UPDATE`,
            [productId, ...variantIds]
        );

        for (const change of variantChanges) {
            const inventoryId = Number(change.inventory_id);
            const adjustment = Number(change.quantity_adjustment);
            if (!inventoryId || !Number.isFinite(adjustment)) continue;
            requirements.set(inventoryId, (requirements.get(inventoryId) || 0) + adjustment);
        }
    }

    for (const [inventoryId, quantityPerPortion] of requirements.entries()) {
        const totalRestored = Math.max(0, quantityPerPortion) * quantity;
        if (totalRestored <= 0.000001) continue;
        await conn.execute(
            `UPDATE inventories
             SET stock_available = stock_available + ?,
                 real_stock = real_stock + ?,
                 is_available = IF(stock_available + ? > 0, 1, is_available)
             WHERE id = ?`,
            [totalRestored, totalRestored, totalRestored, inventoryId]
        );
    }

    return true;
};

export default {
    getRecipesByProductId,
    saveProductRecipes,
    deductInventoryStockForProduct,
    restoreInventoryStockForProduct
};
