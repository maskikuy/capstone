import jwt from 'jsonwebtoken';
import { isStaffRole } from './authMiddleware.js';

const readBearerToken = (req) => {
    const header = String(req.headers.authorization || '');
    const match = header.match(/^Bearer\s+(.+)$/i);
    return match ? match[1].trim() : '';
};

export const authorizeOrderRead = (req, res, next) => {
    const orderId = String(req.params.id || '');
    const customerToken = String(req.headers['x-order-access-token'] || '').trim();

    if (customerToken) {
        try {
            const decoded = jwt.verify(customerToken, process.env.JWT_SECRET);
            const validPurpose = decoded?.tokenType === 'customer_order' && decoded?.purpose === 'read_order';
            if (!validPurpose || String(decoded.orderId) !== orderId) {
                return res.status(403).json({ error: 'Token tidak memiliki akses ke pesanan ini.' });
            }
            req.customerOrderAccess = true;
            req.customerOrderId = orderId;
            return next();
        } catch (error) {
            return res.status(401).json({ error: 'Token akses pesanan tidak valid atau sudah kedaluwarsa.' });
        }
    }

    const bearerToken = readBearerToken(req);
    if (!bearerToken) {
        return res.status(401).json({ error: 'Login staf atau token akses pesanan diperlukan.' });
    }

    try {
        const decoded = jwt.verify(bearerToken, process.env.JWT_SECRET);
        if (!isStaffRole(decoded?.role)) {
            return res.status(403).json({ error: 'Role tidak memiliki akses untuk membaca pesanan.' });
        }
        req.user = decoded;
        req.staffOrderAccess = true;
        return next();
    } catch (error) {
        return res.status(401).json({ error: 'Token tidak valid atau kadaluarsa.' });
    }
};
