import express from 'express';
import * as settingsController from '../controllers/settingsController.js';
import { verifyToken, requireAdmin } from '../middleware/authMiddleware.js';
import baseLogger from '../utils/logger.js';

const router = express.Router();
const logger = baseLogger.child({ module: 'SettingsRoute' });

router.get('/settings', settingsController.getSettings);
router.put('/settings', verifyToken, requireAdmin, settingsController.updateSettings);
router.get('/server-info', settingsController.getServerInfo);
router.post('/feedback', settingsController.createFeedback);
router.get('/feedback', verifyToken, requireAdmin, settingsController.getAllFeedbacks);

export default router;
