import express from 'express';
import { getRecipesByProductId, saveProductRecipes } from '../controllers/productRecipeController.js';
import { verifyToken, requireAdmin } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/product-recipe/:productId', verifyToken, requireAdmin, getRecipesByProductId);
router.post('/product-recipe/:productId', verifyToken, requireAdmin, saveProductRecipes);
router.put('/product-recipe/:productId', verifyToken, requireAdmin, saveProductRecipes);

export default router;
