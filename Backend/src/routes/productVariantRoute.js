import express from 'express';
import * as productVariantController from '../controllers/productVariantController.js';
import { verifyToken, requireAdmin } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/product-variant', productVariantController.getAllProductVariants);
router.get('/product-variant/:id/ingredient-changes', verifyToken, requireAdmin, productVariantController.getVariantIngredientChanges);
router.get('/product-variant/:id', productVariantController.getProductVariantById);
router.post('/product-variant', verifyToken, requireAdmin, productVariantController.createProductVariant);
router.put('/product-variant/:id', verifyToken, requireAdmin, productVariantController.updateProductVariant);
router.delete('/product-variant/:id', verifyToken, requireAdmin, productVariantController.deleteProductVariant);

export default router;
