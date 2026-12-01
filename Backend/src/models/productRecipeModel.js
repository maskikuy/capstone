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

export const deductInventoryStockForProduct = async (conn, productId, orderQuantity) => {
    const quantity = Number(orderQuantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
        throw makeRecipeError('RECIPE_INVALID_QUANTITY', 'Jumlah pesanan tidak valid.');
    }

    const [[product]] = await conn.execute(
        'SELECT id, is_available FROM products WHERE id = ? FOR UPDATE',
        [productId]
    );
    if (!product) {
        throw makeRecipeError('RECIPE_PRODUCT_NOT_FOUND', 'Menu yang dipilih tidak ditemukan.');
    }
    if (Number(product.is_available) !== 1) {
        throw makeRecipeError('RECIPE_PRODUCT_UNAVAILABLE', 'Menu sedang tidak tersedia untuk dipesan.');
    }

    const [recipes] = await conn.execute(
        `SELECT pr.inventory_id, pr.quantity_required, i.name AS inventory_name,
                i.stock_available, i.is_available AS inventory_is_available
         FROM product_recipes pr
         LEFT JOIN inventories i ON i.id = pr.inventory_id
         WHERE pr.product_id = ?
         FOR UPDATE`,
        [productId]
    );

    if (recipes.length === 0) {
        throw makeRecipeError('RECIPE_REQUIRED', 'Menu tidak dapat dipesan karena belum memiliki komposisi bahan baku.');
    }

    const requirementMap = new Map();
    let invalidRecipe = null;

    for (const recipe of recipes) {
        const inventoryId = Number(recipe.inventory_id);
        const quantityRequired = Number(recipe.quantity_required);
        const totalRequired = quantityRequired * quantity;

        if (!inventoryId || !Number.isFinite(totalRequired) || totalRequired <= 0) {
            invalidRecipe = recipe;
            break;
        }

        const current = requirementMap.get(inventoryId) || {
            inventory_id: inventoryId,
            inventory_name: recipe.inventory_name,
            stock_available: Number(recipe.stock_available),
            inventory_is_available: Number(recipe.inventory_is_available),
            totalRequired: 0
        };

        current.totalRequired += totalRequired;
        requirementMap.set(inventoryId, current);
    }

    const requirements = Array.from(requirementMap.values());
    const insufficient = invalidRecipe || requirements.find(recipe => (
        !Number.isFinite(recipe.totalRequired)
        || recipe.totalRequired <= 0
        || recipe.inventory_is_available !== 1
        || recipe.stock_available < recipe.totalRequired
    ));

    if (insufficient) {
        throw makeRecipeError(
            'RECIPE_STOCK_INSUFFICIENT',
            `Stok ${insufficient.inventory_name || 'bahan baku'} tidak mencukupi untuk pesanan ini.`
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

    return true;
};

export const restoreInventoryStockForProduct = async (conn, productId, orderQuantity) => {
    const quantity = Number(orderQuantity);
    if (!Number.isFinite(quantity) || quantity <= 0) return true;

    const [recipes] = await conn.execute(
        'SELECT inventory_id, quantity_required FROM product_recipes WHERE product_id = ?',
        [productId]
    );

    for (const recipe of recipes) {
        const totalRestored = Number(recipe.quantity_required) * quantity;
        if (!recipe.inventory_id || !Number.isFinite(totalRestored) || totalRestored <= 0) continue;
        await conn.execute(
            `UPDATE inventories
             SET stock_available = stock_available + ?,
                 real_stock = real_stock + ?,
                 is_available = IF(stock_available + ? > 0, 1, is_available)
             WHERE id = ?`,
            [totalRestored, totalRestored, totalRestored, recipe.inventory_id]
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
