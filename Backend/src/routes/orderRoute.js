import express from 'express';
import * as orderController from '../controllers/orderController.js';
import baseLogger from '../utils/logger.js';
import { verifyToken } from '../middleware/authMiddleware.js';

const router = express.Router();
const logger = baseLogger.child({ module: 'OrderRoute' });

router.get('/order', orderController.getAllOrders);
router.get('/order/:id', orderController.getOrderById);
router.post('/order', orderController.createOrder);
router.post('/order/:id/complete-transaction', orderController.completeTransaction);
router.post('/order/:id/cancel', orderController.cancelOrder);
router.put('/order/:id/complete-transaction', orderController.completeTransaction);
router.put('/order/:id', verifyToken, orderController.updateOrder);
router.delete('/order/:id', verifyToken, orderController.deleteOrder);
router.put('/order/:id/status', verifyToken, orderController.updateOrderStatus);
router.put('/order/:id/updatePayment', verifyToken, orderController.updatePaymentStatus);
router.get('/order/:id/getStatus', orderController.getOrderStatus);
router.get('/order/:id/payment-status', orderController.checkPaymentStatus);
router.get('/order/:id/midtrans-status', orderController.checkMidtransPaymentStatus);
router.post('/sumopod/webhook', orderController.handleSumopodWebhook);
router.post('/sumopod/notification', orderController.handleSumopodWebhook);
router.post('/midtrans/notification', orderController.handleMidtransNotification);

export default router;
