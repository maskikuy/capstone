import baseLogger from '../utils/logger.js';

const logger = baseLogger.child({ context: 'ProductModel' });

const productAvailabilitySql = `
    CASE
        WHEN p.is_available = 1
        AND EXISTS (
            SELECT 1
            FROM product_recipes pr
            WHERE pr.product_id = p.id
              AND pr.inventory_id IS NOT NULL
              AND pr.quantity_required > 0
        )
        AND NOT EXISTS (
            SELECT 1
            FROM (
                SELECT pr.product_id, pr.inventory_id, SUM(pr.quantity_required) AS required_quantity
                FROM product_recipes pr
                GROUP BY pr.product_id, pr.inventory_id
            ) requirements
            LEFT JOIN inventories i ON i.id = requirements.inventory_id
            WHERE requirements.product_id = p.id
              AND (
                  requirements.inventory_id IS NULL
                  OR requirements.required_quantity <= 0
                  OR i.id IS NULL
                  OR COALESCE(i.is_available, 0) <> 1
                  OR COALESCE(i.stock_available, 0) < requirements.required_quantity
              )
        )
        THEN 1
        ELSE 0
    END AS effective_is_available
`;

export const getAllProducts = async (conn) => {
    logger.debug('Fetching all products from the database');
    const sql = `
        SELECT p.*, c.name AS category_name, c.type AS category_type,
               ${productAvailabilitySql}
        FROM products p
        LEFT JOIN categories c ON p.category_id = c.id
        ORDER BY p.id DESC
    `;
    const [result] = await conn.execute(sql);
    logger.info(`Fetched ${result.length} products`);
    return result;
};

export const getProductById = async (conn, productId) => {
    logger.debug(`Fetching product with ID: ${productId}`);
    const sql = `
        SELECT p.*, c.name AS category_name, c.type AS category_type,
               ${productAvailabilitySql}
        FROM products p
        LEFT JOIN categories c ON p.category_id = c.id
        WHERE p.id = ?
    `;
    const [result] = await conn.execute(sql, [productId]);
    if (result.length === 0) {
        logger.warn(`No product found with ID: ${productId}`);
        return null;
    }
    return result[0];
};

const normalizeVariantSelectionMode = (mode) => (
    String(mode || '').trim().toLowerCase() === 'single' ? 'single' : 'multiple'
);

export const createProduct = async (conn, productData) => {
    logger.debug(`Creating new product with data: ${JSON.stringify(productData)}`);
    const sql = 'INSERT INTO products (category_id, name, description, base_price, image_url, is_available, price_type, grosir_price_per_unit, grosir_min_qty, variant_selection_mode) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';
    const [result] = await conn.execute(sql, [
        productData.category_id ? Number(productData.category_id) : null,
        productData.name,
        productData.description || '',
        Number(productData.base_price) || 0,
        productData.image_url || '',
        productData.is_available == null ? 1 : (Number(productData.is_available) ? 1 : 0),
        productData.price_type || 'retail',
        Number(productData.grosir_price_per_unit) || 0.00,
        Number(productData.grosir_min_qty) || 0,
        normalizeVariantSelectionMode(productData.variant_selection_mode)
    ]);
    logger.info(`Product created with ID: ${result.insertId}`);
    return result.insertId;
};

export const updateProduct = async (conn, productId, productData) => {
    logger.debug(`Updating product with ID: ${productId}`);
    const [existing] = await conn.execute('SELECT id FROM products WHERE id = ?', [productId]);
    if (existing.length === 0) {
        logger.warn(`No product found to update with ID: ${productId}`);
        return false;
    }
    const sql = 'UPDATE products SET category_id = ?, name = ?, description = ?, base_price = ?, image_url = ?, is_available = ?, price_type = ?, grosir_price_per_unit = ?, grosir_min_qty = ?, variant_selection_mode = ? WHERE id = ?';
    await conn.execute(sql, [
        productData.category_id ? Number(productData.category_id) : null,
        productData.name,
        productData.description || '',
        Number(productData.base_price) || 0,
        productData.image_url || '',
        productData.is_available == null ? 1 : (Number(productData.is_available) ? 1 : 0),
        productData.price_type || 'retail',
        Number(productData.grosir_price_per_unit) || 0.00,
        Number(productData.grosir_min_qty) || 0,
        normalizeVariantSelectionMode(productData.variant_selection_mode),
        productId
    ]);
    logger.info(`Product with ID: ${productId} updated successfully`);
    return true;
};

export const deleteProduct = async (conn, productId) => {
    logger.debug(`Deleting product with ID: ${productId}`);
    const sql = 'DELETE FROM products WHERE id = ?';
    const [result] = await conn.execute(sql, [productId]);
    if (result.affectedRows === 0) {
        logger.warn(`No product found to delete with ID: ${productId}`);
        return false;
    }
    logger.info(`Product with ID: ${productId} deleted successfully`);
    return true;
};

export const updateProductAvailability = async (conn, productId, isAvailable) => {
    logger.debug(`Updating availability for product with ID: ${productId}`);
    const [existing] = await conn.execute('SELECT id FROM products WHERE id = ?', [productId]);
    if (existing.length === 0) {
        logger.warn(`No product found to update availability with ID: ${productId}`);
        return false;
    }
    await conn.execute('UPDATE products SET is_available = ? WHERE id = ?', [isAvailable, productId]);
    logger.info(`Product availability updated for ID: ${productId}`);
    return true;
};
