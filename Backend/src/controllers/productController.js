import db from '../config/database.js';
import * as productsModel from '../models/productModel.js';
import baseLogger from '../utils/logger.js';

const logger = baseLogger.child({ context: 'ProductController' });

const formatProductAvailability = (product) => {
    if (!product) return product;
    const { effective_is_available, ...data } = product;
    return {
        ...data,
        manual_is_available: Number(data.is_available) === 1 ? 1 : 0,
        is_available: Number(effective_is_available) === 1 ? 1 : 0
    };
};

export const getAllProducts = async (req, res) => {
    const conn = await db.getConnection();
    try {
        const products = await productsModel.getAllProducts(conn);
        res.status(200).json(products.map(formatProductAvailability));
    } catch (error) {
        logger.error(`Error fetching all products: ${error.message}`);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
    }
};

export const getProductById = async (req, res) => {
    const productId = req.params.id;
    const conn = await db.getConnection();
    try {
        const product = await productsModel.getProductById(conn, productId);
        if (!product) return res.status(404).json({ error: 'Product Not Found' });
        res.status(200).json(formatProductAvailability(product));
    } catch (error) {
        logger.error(`Error fetching product by ID ${productId}: ${error.message}`);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
    }
};

export const createProduct = async (req, res) => {
    const productData = req.body;
    if (productData.price_type === 'grosir') {
        const minimumQuantity = Number(productData.grosir_min_qty);
        if (!Number.isFinite(minimumQuantity) || minimumQuantity < 3) {
            return res.status(400).json({ error: 'Minimal pembelian grosir adalah 3 pcs.' });
        }
        productData.grosir_min_qty = Math.trunc(minimumQuantity);
    }
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        if (req.file) productData.image_url = req.file.filename;
        const productId = await productsModel.createProduct(conn, productData);
        await conn.commit();
        res.status(201).json({ id: productId });
    } catch (error) {
        await conn.rollback();
        logger.error(`Error creating product: ${error.message}`);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
    }
};

export const updateProduct = async (req, res) => {
    const productId = req.params.id;
    const productData = req.body;
    if (productData.price_type === 'grosir') {
        const minimumQuantity = Number(productData.grosir_min_qty);
        if (!Number.isFinite(minimumQuantity) || minimumQuantity < 3) {
            return res.status(400).json({ error: 'Minimal pembelian grosir adalah 3 pcs.' });
        }
        productData.grosir_min_qty = Math.trunc(minimumQuantity);
    }
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        if (req.file) productData.image_url = req.file.filename;
        const updated = await productsModel.updateProduct(conn, productId, productData);
        if (!updated) {
            await conn.rollback();
            return res.status(404).json({ error: 'Product Not Found' });
        }
        await conn.commit();
        res.status(200).json({ message: 'Product Updated Successfully' });
    } catch (error) {
        await conn.rollback();
        logger.error(`Error updating product with ID ${productId}: ${error.message}`);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
    }
};

export const deleteProduct = async (req, res) => {
    const productId = req.params.id;
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        const deleted = await productsModel.deleteProduct(conn, productId);
        if (!deleted) {
            await conn.rollback();
            return res.status(404).json({ error: 'Product Not Found' });
        }
        await conn.commit();
        res.status(200).json({ message: 'Product Deleted Successfully' });
    } catch (error) {
        await conn.rollback();
        logger.error(`Error deleting product with ID ${productId}: ${error.message}`);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
    }
};

export const updateProductAvailability = async (req, res) => {
    const productId = req.params.id;
    const { is_available } = req.body;
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        const [[product]] = await conn.execute('SELECT id FROM products WHERE id = ?', [productId]);
        if (!product) {
            await conn.rollback();
            return res.status(404).json({ error: 'Product Not Found' });
        }

        const wantsAvailable = is_available === true || is_available === 1 || is_available === '1' || is_available === 'true';
        if (wantsAvailable) {
            const [[recipeSummary]] = await conn.execute(
                `SELECT COUNT(*) AS total,
                        SUM(CASE
                            WHEN requirements.inventory_id IS NULL
                              OR requirements.required_quantity <= 0
                              OR i.id IS NULL
                              OR COALESCE(i.is_available, 0) <> 1
                              OR COALESCE(i.stock_available, 0) < requirements.required_quantity
                            THEN 1 ELSE 0
                        END) AS unavailable
                 FROM (
                    SELECT inventory_id, SUM(quantity_required) AS required_quantity
                    FROM product_recipes
                    WHERE product_id = ?
                    GROUP BY inventory_id
                 ) requirements
                 LEFT JOIN inventories i ON i.id = requirements.inventory_id`,
                [productId]
            );

            if (Number(recipeSummary?.total || 0) === 0) {
                await conn.rollback();
                return res.status(400).json({ error: 'Menu belum bisa tersedia karena belum memiliki komposisi bahan baku.' });
            }
            if (Number(recipeSummary?.unavailable || 0) > 0) {
                await conn.rollback();
                return res.status(400).json({ error: 'Menu belum bisa tersedia karena ada bahan baku yang tidak aktif atau stoknya belum mencukupi.' });
            }
        }

        await productsModel.updateProductAvailability(conn, productId, wantsAvailable ? 1 : 0);
        await conn.commit();
        res.status(200).json({ message: 'Product Availability Updated Successfully' });
    } catch (error) {
        await conn.rollback();
        logger.error(`Error updating product availability with ID ${productId}: ${error.message}`);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
    }
};
