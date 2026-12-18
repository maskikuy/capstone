import baseLogger from '../utils/logger.js';

const Logger = baseLogger.child({ context: 'ProductVariantModel' });

const makeVariantError = (code, message, statusCode = 400) => {
    const error = new Error(message);
    error.code = code;
    error.statusCode = statusCode;
    return error;
};

const normalizeIngredientChanges = (changes) => {
    if (changes == null) return [];
    if (!Array.isArray(changes)) {
        throw makeVariantError('VARIANT_INVALID_INGREDIENT_CHANGES', 'Penyesuaian bahan varian harus berupa daftar.');
    }

    const seenInventoryIds = new Set();
    return changes.map((change) => {
        const inventoryId = Number(change.inventory_id);
        const rawQuantity = Number(String(change.quantity_adjustment ?? '').replace(',', '.'));
        const adjustment = Math.abs(rawQuantity);
        if (!Number.isInteger(inventoryId) || inventoryId <= 0) {
            throw makeVariantError('VARIANT_INVALID_INVENTORY', 'Pilih bahan inventori yang valid untuk setiap penyesuaian varian.');
        }
        if (!Number.isFinite(adjustment) || adjustment <= 0 || adjustment > 1000000000) {
            throw makeVariantError('VARIANT_INVALID_ADJUSTMENT', 'Takaran penggunaan bahan pada pilihan harus berupa angka lebih dari 0.');
        }
        if (Math.abs(adjustment * 1000 - Math.round(adjustment * 1000)) > 0.000001) {
            throw makeVariantError('VARIANT_INVALID_PRECISION', 'Takaran penyesuaian maksimal 3 angka di belakang koma.');
        }
        if (seenInventoryIds.has(inventoryId)) {
            throw makeVariantError('VARIANT_DUPLICATE_INVENTORY', 'Bahan yang sama hanya boleh dimasukkan sekali dalam satu varian.');
        }
        seenInventoryIds.add(inventoryId);
        return { inventory_id: inventoryId, quantity_adjustment: adjustment };
    });
};

export const getAllProductVariants = async (conn) => {
    Logger.debug('Fetching all product variants from the database');
    const [result] = await conn.execute('SELECT * FROM product_variants ORDER BY product_id, id');
    Logger.info(`Fetched ${result.length} product variants`);
    return result;
};

export const getProductVariantById = async (conn, variantId) => {
    const [result] = await conn.execute('SELECT * FROM product_variants WHERE id = ?', [variantId]);
    return result.length ? result[0] : null;
};

export const getVariantIngredientChanges = async (conn, variantId) => {
    const [rows] = await conn.execute(
        `SELECT pvr.id, pvr.variant_id, pvr.inventory_id, pvr.quantity_adjustment,
                i.name AS inventory_name, i.stock_unit
         FROM product_variant_recipes pvr
         INNER JOIN inventories i ON i.id = pvr.inventory_id
         WHERE pvr.variant_id = ?
         ORDER BY pvr.id ASC`,
        [variantId]
    );
    return rows.map((row) => ({
        ...row,
        quantity_adjustment: Number(row.quantity_adjustment)
    }));
};

export const saveVariantIngredientChanges = async (conn, variantId, productId, changes) => {
    const normalized = normalizeIngredientChanges(changes);

    const [[variant]] = await conn.execute(
        'SELECT id, product_id FROM product_variants WHERE id = ? FOR UPDATE',
        [variantId]
    );
    if (!variant) throw makeVariantError('VARIANT_NOT_FOUND', 'Varian produk tidak ditemukan.', 404);
    if (Number(variant.product_id) !== Number(productId)) {
        throw makeVariantError('VARIANT_PRODUCT_MISMATCH', 'Varian tidak sesuai dengan menu yang dipilih.');
    }

    // Bahan pada pilihan varian berdiri sendiri dari resep dasar menu.
    // Bahan tersebut akan ditambahkan ke konsumsi stok hanya jika pilihan ini dipilih.
    for (const change of normalized) {
        const [[inventory]] = await conn.execute('SELECT id FROM inventories WHERE id = ? FOR UPDATE', [change.inventory_id]);
        if (!inventory) throw makeVariantError('VARIANT_INVENTORY_NOT_FOUND', 'Bahan inventori untuk varian tidak ditemukan.');
    }

    await conn.execute('DELETE FROM product_variant_recipes WHERE variant_id = ?', [variantId]);
    for (const change of normalized) {
        await conn.execute(
            'INSERT INTO product_variant_recipes (variant_id, inventory_id, quantity_adjustment) VALUES (?, ?, ?)',
            [variantId, change.inventory_id, change.quantity_adjustment]
        );
    }
    return true;
};

const normalizeSelectionMode = (mode) => (
    String(mode || '').trim().toLowerCase() === 'single' ? 'single' : 'multiple'
);

export const createProductVariant = async (conn, variantData) => {
    const productId = Number(variantData.product_id);
    const name = String(variantData.name || '').trim();
    const extraPrice = Number(variantData.extra_price) || 0;
    const selectionMode = normalizeSelectionMode(variantData.selection_mode);
    const groupName = String(variantData.group_name || '').trim() || null;
    if (!Number.isInteger(productId) || productId <= 0 || !name) {
        throw makeVariantError('VARIANT_INVALID_DATA', 'Menu dan nama varian wajib diisi.');
    }
    const [result] = await conn.execute(
        'INSERT INTO product_variants (product_id, name, extra_price, selection_mode, group_name) VALUES (?, ?, ?, ?, ?)',
        [productId, name, extraPrice, selectionMode, groupName]
    );
    await saveVariantIngredientChanges(conn, result.insertId, productId, variantData.ingredient_changes || []);
    Logger.info(`Product variant created with ID: ${result.insertId}`);
    return result.insertId;
};

export const updateProductVariant = async (conn, variantId, variantData) => {
    const productId = Number(variantData.product_id);
    const name = String(variantData.name || '').trim();
    const extraPrice = Number(variantData.extra_price) || 0;
    const selectionMode = normalizeSelectionMode(variantData.selection_mode);
    const groupName = String(variantData.group_name || '').trim() || null;
    if (!Number.isInteger(productId) || productId <= 0 || !name) {
        throw makeVariantError('VARIANT_INVALID_DATA', 'Menu dan nama varian wajib diisi.');
    }
    const [result] = await conn.execute(
        'UPDATE product_variants SET product_id = ?, name = ?, extra_price = ?, selection_mode = ?, group_name = ? WHERE id = ?',
        [productId, name, extraPrice, selectionMode, groupName, variantId]
    );
    if (result.affectedRows === 0) {
        const existing = await getProductVariantById(conn, variantId);
        if (!existing) return false;
    }
    await saveVariantIngredientChanges(conn, variantId, productId, variantData.ingredient_changes || []);
    Logger.info(`Product variant ${variantId} updated successfully`);
    return true;
};

export const deleteProductVariant = async (conn, variantId) => {
    const [result] = await conn.execute('DELETE FROM product_variants WHERE id = ?', [variantId]);
    return result.affectedRows > 0;
};
