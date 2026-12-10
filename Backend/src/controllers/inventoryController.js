import db from '../config/database.js';
import * as inventoryModel from '../models/inventoryModel.js';
import baseLogger from '../utils/logger.js';

const logger = baseLogger.child({ context: 'InventoryController' });

export const syncInventoryToProduct = async (conn, inventoryId, data, imageFilename) => {
    const [existing] = await conn.execute(
        'SELECT id, image_url, category_id, is_available FROM products WHERE inventory_id = ?',
        [inventoryId]
    );

    const basePrice = Number(data.selling_price) || 0;
    const grosirPrice = data.price_type === 'grosir' ? (Number(data.grosir_price_per_unit) || 0) : 0;
    const grosirQty = data.price_type === 'grosir' ? (Number(data.grosir_min_qty) || 0) : 0;
    const imageUrl = imageFilename || (data.image_url ? data.image_url : '');

    let resolvedCategoryId = data.category_id ? Number(data.category_id) : null;

    let productId;
    if (existing.length > 0) {
        productId = existing[0].id;
        const currentImage = existing[0].image_url;
        const finalImage = imageUrl || currentImage || '';
        const manualAvailability = Number(existing[0].is_available) === 1 ? 1 : 0;

        const existingCatId = existing[0].category_id;
        if (existingCatId) {
            const [catCheck] = await conn.execute(
                "SELECT id FROM categories WHERE id = ? AND type = 'menu'",
                [existingCatId]
            );
            if (catCheck.length > 0) {
                resolvedCategoryId = existingCatId;
            }
        }

        const updateSql = `
            UPDATE products
            SET name = ?, category_id = ?, base_price = ?, is_available = ?, price_type = ?,
                grosir_price_per_unit = ?, grosir_min_qty = ?, image_url = ?
            WHERE id = ?
        `;
        await conn.execute(updateSql, [
            data.name,
            resolvedCategoryId,
            basePrice,
            manualAvailability,
            data.price_type,
            grosirPrice,
            grosirQty,
            finalImage,
            productId
        ]);
        logger.info(`Synced product ID: ${productId} from inventory ID: ${inventoryId}`);
    } else {
        const [catCheck] = await conn.execute(
            "SELECT id FROM categories WHERE id = ? AND type = 'menu'",
            [resolvedCategoryId]
        );
        const finalCatId = catCheck.length > 0 ? resolvedCategoryId : null;

        const insertSql = `
            INSERT INTO products
            (category_id, name, description, base_price, image_url, is_available, price_type, grosir_price_per_unit, grosir_min_qty, inventory_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        const [res] = await conn.execute(insertSql, [
            finalCatId,
            data.name,
            data.description || `Produk ${data.name}`,
            basePrice,
            imageUrl,
            1,
            data.price_type,
            grosirPrice,
            grosirQty,
            inventoryId
        ]);
        productId = res.insertId;
        logger.info(`Created new product ID: ${productId} from inventory ID: ${inventoryId}`);
    }

    const [recipes] = await conn.execute(
        'SELECT id FROM product_recipes WHERE product_id = ? AND inventory_id = ?',
        [productId, inventoryId]
    );
    if (recipes.length === 0) {
        await conn.execute(
            'INSERT INTO product_recipes (product_id, inventory_id, quantity_required) VALUES (?, ?, 1.000)',
            [productId, inventoryId]
        );
        logger.info(`Created automatic 1:1 recipe for product ID: ${productId} & inventory ID: ${inventoryId}`);
    }
};

const cleanInventoryItem = (item) => {
    if (!item) return item;
    const toNum = (val) => {
        if (val === null || val === undefined) return 0;
        const n = Number(val);
        return isNaN(n) ? 0 : n;
    };
    return {
        ...item,
        selling_price: toNum(item.selling_price),
        initial_cost: toNum(item.initial_cost),
        retail_price_per_unit: toNum(item.retail_price_per_unit),
        grosir_price_per_unit: toNum(item.grosir_price_per_unit),
        grosir_min_qty: toNum(item.grosir_min_qty),
        stock_available: toNum(item.stock_available),
        warehouse_stock: toNum(item.warehouse_stock),
        low_stock_threshold: toNum(item.low_stock_threshold),
        real_stock: toNum(item.real_stock)
    };
};

export const getAllInventories = async (req, res) => {
    const conn = await db.getConnection();
    try {
        const items = await inventoryModel.getAllInventories(conn);
        res.status(200).json(items.map(cleanInventoryItem));
    } catch (error) {
        logger.error(`Error fetching inventories: ${error.message}`);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
    }
};

export const getInventoryById = async (req, res) => {
    const id = req.params.id;
    const conn = await db.getConnection();
    try {
        const item = await inventoryModel.getInventoryById(conn, id);
        if (!item) return res.status(404).json({ error: 'Inventory Not Found' });
        res.status(200).json(cleanInventoryItem(item));
    } catch (error) {
        logger.error(`Error fetching inventory ${id}: ${error.message}`);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
    }
};

export const createInventory = async (req, res) => {
    const data = req.body;
    if (req.file) data.image_url = req.file.filename;
    data.real_stock = Number(data.stock_available) || 0;
    const isAvail = (data.is_available === 'true' || data.is_available === true || data.is_available === 1 || data.is_available === '1' || data.is_available === 'on');
    data.is_available = (isAvail && data.real_stock > 0) ? 1 : 0;

    if (data.price_type === 'grosir') {
        data.grosir_min_qty = Math.max(3, Number(data.grosir_min_qty) || 3);
        if (!data.grosir_price_per_unit || Number(data.grosir_price_per_unit) <= 0) {
            data.grosir_price_per_unit = Math.max(0, Number(data.selling_price || 0) - 2000);
        }
    } else if (data.price_type === 'bahan_baku') {
        data.selling_price = 0;
        data.grosir_price_per_unit = 0;
        data.grosir_min_qty = 0;
    }

    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        const id = await inventoryModel.createInventory(conn, data);

        if (data.price_type === 'retail' || data.price_type === 'grosir') {
            await syncInventoryToProduct(conn, id, data, req.file ? req.file.filename : null);
        }

        await conn.commit();
        res.status(201).json({ id });
    } catch (error) {
        await conn.rollback();
        logger.error(`Error creating inventory: ${error.message}`);
        res.status(500).json({ error: error.message || 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
    }
};

export const updateInventory = async (req, res) => {
    const id = req.params.id;
    const data = req.body;
    if (req.file) data.image_url = req.file.filename;
    data.real_stock = Number(data.stock_available) || 0;
    const isAvail = (data.is_available === 'true' || data.is_available === true || data.is_available === 1 || data.is_available === '1' || data.is_available === 'on');
    data.is_available = (isAvail && data.real_stock > 0) ? 1 : 0;

    if (data.price_type === 'grosir') {
        data.grosir_min_qty = Math.max(3, Number(data.grosir_min_qty) || 3);
        if (!data.grosir_price_per_unit || Number(data.grosir_price_per_unit) <= 0) {
            data.grosir_price_per_unit = Math.max(0, Number(data.selling_price || 0) - 2000);
        }
    } else if (data.price_type === 'bahan_baku') {
        data.selling_price = 0;
        data.grosir_price_per_unit = 0;
        data.grosir_min_qty = 0;
    }

    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        const updated = await inventoryModel.updateInventory(conn, id, data);
        if (!updated) {
            await conn.rollback();
            return res.status(404).json({ error: 'Inventory Not Found' });
        }

        if (data.price_type === 'retail' || data.price_type === 'grosir') {
            await syncInventoryToProduct(conn, id, data, req.file ? req.file.filename : null);
        } else if (data.price_type === 'bahan_baku') {
            await conn.execute('DELETE FROM products WHERE inventory_id = ?', [id]);
            logger.info(`Removed product from sales for inventory ID: ${id} because it was changed to bahan_baku`);
        }

        await conn.commit();
        res.status(200).json({ message: 'Inventory Updated' });
    } catch (error) {
        await conn.rollback();
        logger.error(`Error updating inventory ${id}: ${error.message}`);
        res.status(500).json({ error: error.message || 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
    }
};

export const deleteInventory = async (req, res) => {
    const id = req.params.id;
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        await conn.execute('DELETE FROM products WHERE inventory_id = ?', [id]);

        const deleted = await inventoryModel.deleteInventory(conn, id);
        if (!deleted) {
            await conn.rollback();
            return res.status(404).json({ error: 'Inventory Not Found' });
        }
        await conn.commit();
        res.status(200).json({ message: 'Inventory Deleted' });
    } catch (error) {
        await conn.rollback();
        logger.error(`Error deleting inventory ${id}: ${error.message}`);
        res.status(500).json({ error: error.message || 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
    }
};

export const getLowStock = async (req, res) => {
    const conn = await db.getConnection();
    try {
        const items = await inventoryModel.getLowStock(conn);
        res.status(200).json(items);
    } catch (error) {
        logger.error(`Error fetching low stock: ${error.message}`);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
    }
};
