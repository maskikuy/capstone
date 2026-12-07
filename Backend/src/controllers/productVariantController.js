import db from '../config/database.js';
import * as productVariantModel from '../models/productVariantModel.js';
import baseLogger from '../utils/logger.js';

const logger = baseLogger.child({ context: 'ProductVariantController' });

export const getAllProductVariants = async (req, res) => {
    const conn = await db.getConnection();
    try {
        const variants = await productVariantModel.getAllProductVariants(conn);
        res.status(200).json(variants);
    } catch (error) {
        logger.error(`Error fetching product variants: ${error.message}`);
        res.status(500).json({ error: 'Gagal mengambil varian produk.' });
    } finally {
        conn.release();
    }
};

export const getProductVariantById = async (req, res) => {
    const conn = await db.getConnection();
    try {
        const variant = await productVariantModel.getProductVariantById(conn, req.params.id);
        if (!variant) return res.status(404).json({ error: 'Varian produk tidak ditemukan.' });
        res.status(200).json(variant);
    } catch (error) {
        logger.error(`Error fetching product variant ${req.params.id}: ${error.message}`);
        res.status(500).json({ error: 'Gagal mengambil varian produk.' });
    } finally {
        conn.release();
    }
};

export const getVariantIngredientChanges = async (req, res) => {
    const conn = await db.getConnection();
    try {
        const variant = await productVariantModel.getProductVariantById(conn, req.params.id);
        if (!variant) return res.status(404).json({ error: 'Varian produk tidak ditemukan.' });
        const changes = await productVariantModel.getVariantIngredientChanges(conn, req.params.id);
        res.status(200).json(changes);
    } catch (error) {
        logger.error(`Error fetching ingredient changes for variant ${req.params.id}: ${error.message}`);
        res.status(500).json({ error: 'Gagal mengambil penyesuaian bahan varian.' });
    } finally {
        conn.release();
    }
};

export const createProductVariant = async (req, res) => {
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        const variantId = await productVariantModel.createProductVariant(conn, req.body || {});
        await conn.commit();
        res.status(201).json({ id: variantId });
    } catch (error) {
        await conn.rollback();
        logger.error(`Error creating product variant: ${error.message}`);
        res.status(error.statusCode || 500).json({ error: error.message || 'Gagal membuat varian produk.' });
    } finally {
        conn.release();
    }
};

export const updateProductVariant = async (req, res) => {
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        const updated = await productVariantModel.updateProductVariant(conn, req.params.id, req.body || {});
        if (!updated) {
            await conn.rollback();
            return res.status(404).json({ error: 'Varian produk tidak ditemukan.' });
        }
        await conn.commit();
        res.status(200).json({ message: 'Varian dan penyesuaian bahan berhasil diperbarui.' });
    } catch (error) {
        await conn.rollback();
        logger.error(`Error updating product variant ${req.params.id}: ${error.message}`);
        res.status(error.statusCode || 500).json({ error: error.message || 'Gagal memperbarui varian produk.' });
    } finally {
        conn.release();
    }
};

export const deleteProductVariant = async (req, res) => {
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        const deleted = await productVariantModel.deleteProductVariant(conn, req.params.id);
        if (!deleted) {
            await conn.rollback();
            return res.status(404).json({ error: 'Varian produk tidak ditemukan.' });
        }
        await conn.commit();
        res.status(200).json({ message: 'Varian produk berhasil dihapus.' });
    } catch (error) {
        await conn.rollback();
        logger.error(`Error deleting product variant ${req.params.id}: ${error.message}`);
        res.status(500).json({ error: 'Gagal menghapus varian produk.' });
    } finally {
        conn.release();
    }
};
