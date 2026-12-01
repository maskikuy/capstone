import db from '../config/database.js';
import * as userModel from '../models/userModel.js';
import baseLogger from '../utils/logger.js';
import bcrypt from 'bcryptjs';

const logger = baseLogger.child({ context: 'UserController' });

const isDuplicateEntry = error => error?.code === 'ER_DUP_ENTRY' || error?.errno === 1062;

export const getAllUsers = async (req, res) => {
    let conn;
    try {
        conn = await db.getConnection();
        const users = await userModel.getAllUsers(conn);
        res.status(200).json(users);
    } catch (error) {
        logger.error(`Error fetching users: ${error.message}`);
        res.status(500).json({ error: 'Gagal mengambil daftar pengguna.' });
    } finally {
        if (conn) conn.release();
    }
};

export const getUserById = async (req, res) => {
    let conn;
    try {
        conn = await db.getConnection();
        const user = await userModel.getUserById(conn, req.params.id);
        if (!user) return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        res.status(200).json(user);
    } catch (error) {
        logger.error(`Error fetching user ${req.params.id}: ${error.message}`);
        res.status(500).json({ error: 'Gagal mengambil data pengguna.' });
    } finally {
        if (conn) conn.release();
    }
};

export const createUser = async (req, res) => {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    const requestedRole = String(req.body?.role || 'kitchen').trim().toLowerCase();

    if (!username || !password) {
        return res.status(400).json({ error: 'Username dan password wajib diisi.' });
    }

    if (username.toLowerCase() === 'super admin') {
        return res.status(400).json({ error: 'Username Super Admin sudah dikhususkan untuk akun utama sistem.' });
    }

    if (requestedRole !== 'kitchen') {
        logger.warn(`Rejected user creation with role: ${requestedRole}`);
        return res.status(400).json({ error: 'Halaman Kelola Pengguna hanya dapat membuat akun staf kasir.' });
    }

    let conn;
    try {
        conn = await db.getConnection();
        await conn.beginTransaction();
        const hashedPassword = await bcrypt.hash(password, 10);
        const userId = await userModel.createUser(conn, { username, password: hashedPassword, role: 'kitchen' });
        await conn.commit();
        logger.info(`Staff user created with ID: ${userId}`);
        res.status(201).json({ id: userId, message: 'Akun staf kasir berhasil dibuat.' });
    } catch (error) {
        if (conn) await conn.rollback();
        if (isDuplicateEntry(error)) {
            return res.status(409).json({ error: 'Username sudah digunakan.' });
        }
        logger.error(`Error creating staff user: ${error.message}`);
        res.status(500).json({ error: 'Gagal membuat akun staf.' });
    } finally {
        if (conn) conn.release();
    }
};

export const updateUser = async (req, res) => {
    const userId = Number(req.params.id);
    const username = String(req.body?.username || '').trim();
    const requestedRole = String(req.body?.role || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!Number.isInteger(userId) || userId <= 0) {
        return res.status(400).json({ error: 'ID pengguna tidak valid.' });
    }

    if (!username || !requestedRole) {
        return res.status(400).json({ error: 'Username dan role wajib diisi.' });
    }

    let conn;
    try {
        conn = await db.getConnection();
        await conn.beginTransaction();
        const existingUser = await userModel.getUserById(conn, userId);

        if (!existingUser) {
            await conn.rollback();
            return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        }

        if (existingUser.role === 'admin') {
            if (Number(req.user.id) !== userId) {
                await conn.rollback();
                return res.status(403).json({ error: 'Akun Super Admin hanya dapat dikelola oleh pemilik akun tersebut.' });
            }
            if (requestedRole !== 'admin' || username !== existingUser.username) {
                await conn.rollback();
                return res.status(400).json({ error: 'Username dan role akun Super Admin tidak dapat diubah.' });
            }
        } else {
            if (requestedRole !== 'kitchen') {
                await conn.rollback();
                return res.status(400).json({ error: 'Akun staf hanya boleh menggunakan role kasir.' });
            }
            if (username.toLowerCase() === 'super admin') {
                await conn.rollback();
                return res.status(400).json({ error: 'Username Super Admin dikhususkan untuk akun utama sistem.' });
            }
        }

        const updateData = {
            username: existingUser.role === 'admin' ? existingUser.username : username,
            role: existingUser.role === 'admin' ? 'admin' : 'kitchen'
        };

        if (password.trim()) updateData.password = await bcrypt.hash(password, 10);

        const success = await userModel.updateUser(conn, userId, updateData);
        if (!success) {
            await conn.rollback();
            return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        }

        await conn.commit();
        res.status(200).json({ message: 'Data pengguna berhasil diperbarui.' });
    } catch (error) {
        if (conn) await conn.rollback();
        if (isDuplicateEntry(error)) {
            return res.status(409).json({ error: 'Username sudah digunakan.' });
        }
        logger.error(`Error updating user ${userId}: ${error.message}`);
        res.status(500).json({ error: 'Gagal memperbarui data pengguna.' });
    } finally {
        if (conn) conn.release();
    }
};

export const deleteUser = async (req, res) => {
    const userId = Number(req.params.id);
    const currentUserId = Number(req.user.id);

    if (!Number.isInteger(userId) || userId <= 0) {
        return res.status(400).json({ error: 'ID pengguna tidak valid.' });
    }

    if (userId === currentUserId) {
        return res.status(403).json({ error: 'Tidak boleh menghapus akun sendiri.' });
    }

    let conn;
    try {
        conn = await db.getConnection();
        await conn.beginTransaction();
        const existingUser = await userModel.getUserById(conn, userId);

        if (!existingUser) {
            await conn.rollback();
            return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        }

        if (existingUser.role === 'admin') {
            await conn.rollback();
            return res.status(403).json({ error: 'Akun Super Admin tidak boleh dihapus.' });
        }

        const success = await userModel.deleteUser(conn, userId);
        if (!success) {
            await conn.rollback();
            return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        }

        await conn.commit();
        res.status(200).json({ message: 'Pengguna berhasil dihapus.' });
    } catch (error) {
        if (conn) await conn.rollback();
        logger.error(`Error deleting user ${userId}: ${error.message}`);
        res.status(500).json({ error: 'Gagal menghapus pengguna.' });
    } finally {
        if (conn) conn.release();
    }
};
