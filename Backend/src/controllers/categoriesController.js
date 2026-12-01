import db from '../config/database.js';
import * as categoriesModel from '../models/categoriesModel.js';
import baseLogger from '../utils/logger.js';

const logger = baseLogger.child({ context: 'CategoriesController' });
const categoryNamePattern = /^[\p{L}]+(?:\s+[\p{L}]+)*$/u;
const normalizeCategoryName = (value) => String(value || '').trim().replace(/\s+/g, ' ');
const isValidCategoryName = (value) => categoryNamePattern.test(value) && value.length <= 50;

export const getAllCategories = async (req, res) => {
    const conn = await db.getConnection();
    logger.debug('Database connection established');
    try{
        const { type } = req.query;
        const categories = await categoriesModel.getAllCategories(conn, type);
        logger.debug(`Fetching categories with type filter: ${type || 'none'}`);
        res.status(200).json(categories);
    } catch (error) {
        logger.error(`Error fetching all categories: ${error.message}`);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
        logger.debug('Database connection released');
    }
};

export const getCategoryById = async (req, res) => {
    const categoryId = req.params.id;
    const conn = await db.getConnection();
    logger.debug('Database connection established');
    try {
        const category = await categoriesModel.getCategoryById(conn, categoryId);
        if (!category) {
            logger.warn(`Category not found with ID: ${categoryId}`);
            return res.status(404).json({ error: 'Category Not Found' });
        }
        logger.debug(`Category fetched with ID: ${categoryId}`);
        res.status(200).json(category);
    } catch (error) {
        logger.error(`Error fetching category by ID ${categoryId}: ${error.message}`);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
        logger.debug('Database connection released');
    }
};

export const createCategory = async (req, res) => {
    const categoryData = req.body;
    categoryData.name = normalizeCategoryName(categoryData.name);
    if (!isValidCategoryName(categoryData.name)) {
        return res.status(400).json({ error: 'Nama kategori hanya boleh berisi huruf dan spasi, maksimal 50 karakter.' });
    }
    if (categoryData.type && !['menu', 'inventory'].includes(categoryData.type)) {
        return res.status(400).json({ error: 'Jenis kategori tidak valid.' });
    }
    const conn = await db.getConnection();
    logger.debug('Database connection established');
    try {
        await conn.beginTransaction();
        const categoryId = await categoriesModel.createCategory(conn, categoryData);
        await conn.commit();
        logger.debug(`Category created with ID: ${categoryId}`);
        res.status(201).json({ id: categoryId });
    } catch (error) {
        await conn.rollback();
        logger.error(`Error creating category: ${error.message}`);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
        logger.debug('Database connection released');
    }
};

export const updateCategory = async (req, res) => {
    const categoryId = req.params.id;
    const categoryData = req.body;
    categoryData.name = normalizeCategoryName(categoryData.name);
    if (!isValidCategoryName(categoryData.name)) {
        return res.status(400).json({ error: 'Nama kategori hanya boleh berisi huruf dan spasi, maksimal 50 karakter.' });
    }
    if (categoryData.type && !['menu', 'inventory'].includes(categoryData.type)) {
        return res.status(400).json({ error: 'Jenis kategori tidak valid.' });
    }
    const conn = await db.getConnection();
    logger.debug('Database connection established');
    try {
        await conn.beginTransaction();
        const updated = await categoriesModel.updateCategory(conn, categoryId, categoryData);
        if (!updated) {
            logger.warn(`Category not found for update with ID: ${categoryId}`);
            await conn.rollback();
            return res.status(404).json({ error: 'Category Not Found' });
        }
        await conn.commit();
        logger.debug(`Category updated with ID: ${categoryId}`);
        res.status(200).json({ message: 'Category updated successfully' });
    } catch (error) {
        await conn.rollback();
        logger.error(`Error updating category with ID ${categoryId}: ${error.message}`);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
        logger.debug('Database connection released');
    }
};

export const deleteCategory = async (req, res) => {
    const categoryId = req.params.id;
    const conn = await db.getConnection();
    logger.debug('Database connection established');
    try {
        const category = await categoriesModel.getCategoryById(conn, categoryId);
        if (!category) {
            return res.status(404).json({ error: 'Kategori tidak ditemukan.' });
        }
        const [[productUsage], [inventoryUsage]] = await Promise.all([
            conn.execute('SELECT COUNT(*) AS total FROM products WHERE category_id = ?', [categoryId]),
            conn.execute('SELECT COUNT(*) AS total FROM inventories WHERE category_id = ?', [categoryId])
        ]);
        const assignedCount = Number(productUsage?.total || 0) + Number(inventoryUsage?.total || 0);
        if (assignedCount > 0) {
            return res.status(409).json({ error: 'Kategori tidak dapat dihapus karena masih digunakan. Pindahkan menu atau item inventori ke kategori lain terlebih dahulu.' });
        }
        await conn.beginTransaction();
        const deleted = await categoriesModel.deleteCategory(conn, categoryId);
        if (!deleted) {
            logger.warn(`Category not found for deletion with ID: ${categoryId}`);
            await conn.rollback();
            return res.status(404).json({ error: 'Category Not Found' });
        }
        await conn.commit();
        logger.debug(`Category deleted with ID: ${categoryId}`);
        res.status(200).json({ message: 'Category deleted successfully' });
    } catch (error) {
        await conn.rollback();
        logger.error(`Error deleting category with ID ${categoryId}: ${error.message}`);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
        logger.debug('Database connection released');
    }
};
