import express from 'express';
import * as userController from '../controllers/userController.js';
import { verifyToken, requireAdmin } from '../middleware/authMiddleware.js';

const router = express.Router();

// Proteksi Super Admin hanya berlaku untuk endpoint pengelolaan pengguna.
// Jangan menggunakan router.use() di sini karena middleware itu akan ikut
// memblokir request ke router API lain yang diproses setelah userRoute.
router.get('/user', verifyToken, requireAdmin, userController.getAllUsers);
router.get('/user/:id', verifyToken, requireAdmin, userController.getUserById);
router.post('/user', verifyToken, requireAdmin, userController.createUser);
router.put('/user/:id', verifyToken, requireAdmin, userController.updateUser);
router.delete('/user/:id', verifyToken, requireAdmin, userController.deleteUser);

export default router;
