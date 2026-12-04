import jwt from 'jsonwebtoken';
import baseLogger from '../utils/logger.js';

const logger = baseLogger.child({ module: 'authMiddleware' });

export const normalizeRole = (role) => String(role || '').trim().toLowerCase();

// In this application, the database role "kitchen" is shown as "kasir" in the UI.
export const isStaffRole = (role) => ['admin', 'kasir', 'kitchen', 'cashier'].includes(normalizeRole(role));

const readBearerToken = (req) => {
    const header = String(req.headers.authorization || '');
    const match = header.match(/^Bearer\s+(.+)$/i);
    return match ? match[1].trim() : '';
};

export const verifyToken = (req, res, next) => {
    const token = readBearerToken(req);
    if (!token) {
        return res.status(401).json({ error: 'Akses ditolak. Token tidak ditemukan.' });
    }

    try {
        req.user = jwt.verify(token, process.env.JWT_SECRET);
        return next();
    } catch (error) {
        logger.warn(`Invalid or expired token. IP: ${req.ip}`);
        return res.status(401).json({ error: 'Token tidak valid atau kadaluarsa.' });
    }
};

// Public customer checkout is allowed; a supplied but invalid token is never ignored.
export const optionalVerifyToken = (req, res, next) => {
    const token = readBearerToken(req);
    if (!token) return next();

    try {
        req.user = jwt.verify(token, process.env.JWT_SECRET);
        return next();
    } catch (error) {
        logger.warn(`Invalid optional token. IP: ${req.ip}`);
        return res.status(401).json({ error: 'Token tidak valid atau kadaluarsa.' });
    }
};

export const requireRoles = (...roles) => {
    const allowedRoles = new Set(roles.flat().map(normalizeRole));
    return (req, res, next) => {
        const role = normalizeRole(req.user?.role);
        if (!role || !allowedRoles.has(role)) {
            logger.warn(`Role ${role || 'unknown'} denied for ${req.method} ${req.originalUrl}`);
            return res.status(403).json({ error: 'Akses ditolak. Role Anda tidak memiliki izin untuk tindakan ini.' });
        }
        return next();
    };
};

export const requireAdmin = requireRoles('admin');
export const requireStaff = requireRoles('admin', 'kasir', 'kitchen', 'cashier');
export const requireCashierOrAdmin = requireRoles('admin', 'kasir', 'kitchen', 'cashier');
