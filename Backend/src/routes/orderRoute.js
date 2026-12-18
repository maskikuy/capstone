import express from 'express';
import * as orderController from '../controllers/orderController.js';
import { verifyToken, optionalVerifyToken, requireStaff, requireAdmin } from '../middleware/authMiddleware.js';
import { authorizeOrderRead } from '../middleware/orderAccessMiddleware.js';

const router = express.Router();

// Lightweight, paginated event feed for the cashier notification badge/banner.
router.get('/order/notifications', verifyToken, requireStaff, orderController.getOrderNotifications);

// Full order list is staff-only; public/customer must never retrieve the whole list.
router.get('/order', verifyToken, requireStaff, orderController.getAllOrders);

// Customer can read only their own order using the per-order token returned by checkout.
router.get('/order/:id', authorizeOrderRead, orderController.getOrderById);
router.get('/order/:id/getStatus', authorizeOrderRead, orderController.getOrderStatus);
router.get('/order/:id/payment-status', authorizeOrderRead, orderController.checkPaymentStatus);
router.get('/order/:id/midtrans-status', authorizeOrderRead, orderController.checkMidtransPaymentStatus);
router.post('/order/:id/cancel-payment', authorizeOrderRead, orderController.cancelPendingQrisPaymentByCustomer);

// Public QR table checkout is allowed. If a staff JWT exists, the controller recognizes it.
router.post('/order', optionalVerifyToken, orderController.createOrder);

// Payment and kitchen workflow actions require a staff login.
router.post('/order/:id/complete-transaction', verifyToken, requireStaff, orderController.completeTransaction);
router.put('/order/:id/complete-transaction', verifyToken, requireStaff, orderController.completeTransaction);
router.put('/order/:id/status', verifyToken, requireStaff, orderController.updateOrderStatus);
router.put('/order/:id/updatePayment', verifyToken, requireStaff, orderController.updatePaymentStatus);

// Editing and deleting order records requires an authenticated admin session (kasir is read-only).
router.put('/order/:id', verifyToken, requireAdmin, orderController.updateOrder);
router.delete('/order/:id', verifyToken, requireAdmin, orderController.deleteOrder);

router.post('/order/:id/cancel', verifyToken, requireStaff, orderController.cancelOrderByStaff);

// Provider callbacks use provider signature/token validation inside the webhook controllers.
router.post('/sumopod/webhook', orderController.handleSumopodWebhook);
router.post('/sumopod/notification', orderController.handleSumopodWebhook);
router.post('/midtrans/notification', orderController.handleMidtransNotification);

export default router;
