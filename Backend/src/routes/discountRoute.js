import express from 'express';
import * as discountController from '../controllers/discountController.js';
import { verifyToken, requireAdmin } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/discounts', discountController.getAllDiscounts);
router.get('/discounts/:id', discountController.getDiscountById);
router.post('/discounts', verifyToken, requireAdmin, discountController.createDiscount);
router.put('/discounts/:id', verifyToken, requireAdmin, discountController.updateDiscount);
router.patch('/discounts/:id/toggle', verifyToken, requireAdmin, discountController.toggleDiscountActive);
router.delete('/discounts/:id', verifyToken, requireAdmin, discountController.deleteDiscount);

export default router;

