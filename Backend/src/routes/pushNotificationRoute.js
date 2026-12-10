import express from 'express';
import * as pushController from '../controllers/pushNotificationController.js';
import { verifyToken, requireRoles } from '../middleware/authMiddleware.js';

const router = express.Router();
const cashierOnly = [verifyToken, requireRoles('kitchen', 'kasir', 'cashier')];

router.get('/notifications/push-public-key', pushController.getPublicKey);
router.post('/notifications/push-subscriptions', ...cashierOnly, pushController.subscribe);
router.delete('/notifications/push-subscriptions', ...cashierOnly, pushController.unsubscribe);

export default router;
