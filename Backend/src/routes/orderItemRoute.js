import express from 'express';
import * as orderItemController from '../controllers/orderItemController.js';
import baseLogger from '../utils/logger.js';
import { verifyToken, requireStaff, requireAdmin } from '../middleware/authMiddleware.js';

const router = express.Router();
const logger = baseLogger.child({ module: 'OrderItemRoute' });

router.get('/order-item', verifyToken, requireStaff, orderItemController.getAllOrderItems);
router.get('/order-item/:id', verifyToken, requireStaff, orderItemController.getOrderItemById);
router.post('/order-item', verifyToken, requireAdmin, orderItemController.createOrderItem);
router.put('/order-item/:id', verifyToken, requireAdmin, orderItemController.updateOrderItem);
router.delete('/order-item/:id', verifyToken, requireAdmin, orderItemController.deleteOrderItem);

export default router;