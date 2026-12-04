import express from 'express';
import * as categoriesController from '../controllers/categoriesController.js';
import baseLogger from '../utils/logger.js';
import { verifyToken, requireAdmin } from '../middleware/authMiddleware.js';

const router = express.Router();
const logger = baseLogger.child({ module: 'CategoriesRoute' });

router.get('/categories', categoriesController.getAllCategories);
router.get('/categories/:id', categoriesController.getCategoryById);
router.post('/categories', verifyToken, requireAdmin, categoriesController.createCategory);
router.put('/categories/:id', verifyToken, requireAdmin, categoriesController.updateCategory);
router.delete('/categories/:id', verifyToken, requireAdmin, categoriesController.deleteCategory);

export default router;