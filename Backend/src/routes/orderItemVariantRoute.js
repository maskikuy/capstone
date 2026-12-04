import express from 'express';
import * as orderItemVariantController from '../controllers/orderItemVariantController.js';
import baseLogger from '../utils/logger.js';
import { verifyToken, requireStaff, requireAdmin } from '../middleware/authMiddleware.js';

const router = express.Router();
const logger = baseLogger.child({ module: 'OrderItemVariantRoute' });

router.get('/order-item-variant', verifyToken, requireStaff, orderItemVariantController.getAllOrderItemVariants);
router.get('/order-item-variant/:id', verifyToken, requireStaff, orderItemVariantController.getOrderItemVariantById);
router.post('/order-item-variant', verifyToken, requireAdmin, orderItemVariantController.createOrderItemVariant);
router.put('/order-item-variant/:id', verifyToken, requireAdmin, orderItemVariantController.updateOrderItemVariant);
router.delete('/order-item-variant/:id', verifyToken, requireAdmin, orderItemVariantController.deleteOrderItemVariant);

export default router;