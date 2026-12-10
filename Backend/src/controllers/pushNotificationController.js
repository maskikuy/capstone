import { getVapidPublicKey, savePushSubscription, removePushSubscription } from '../utils/pushNotificationHelper.js';

export const getPublicKey = (req, res) => {
    const publicKey = getVapidPublicKey();
    if (!publicKey) {
        return res.status(503).json({ error: 'Push notification belum dikonfigurasi. Atur VAPID_PUBLIC_KEY dan VAPID_PRIVATE_KEY di .env backend.' });
    }
    return res.status(200).json({ publicKey });
};

export const subscribe = async (req, res) => {
    const userId = Number(req.user?.id);
    const role = String(req.user?.role || '').trim().toLowerCase();
    if (!Number.isInteger(userId) || userId <= 0) return res.status(401).json({ error: 'Sesi staf tidak valid.' });
    if (!['kitchen', 'kasir', 'cashier'].includes(role)) return res.status(403).json({ error: 'Notifikasi pesanan hanya tersedia untuk akun kasir.' });

    try {
        await savePushSubscription({ userId, role, subscription: req.body });
        return res.status(201).json({ message: 'Notifikasi latar belakang berhasil diaktifkan.' });
    } catch (error) {
        return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Gagal menyimpan subscription notifikasi.' });
    }
};

export const unsubscribe = async (req, res) => {
    const userId = Number(req.user?.id);
    if (!Number.isInteger(userId) || userId <= 0) return res.status(401).json({ error: 'Sesi staf tidak valid.' });
    try {
        await removePushSubscription({ userId, endpoint: req.body?.endpoint });
        return res.status(200).json({ message: 'Notifikasi latar belakang dinonaktifkan untuk sesi ini.' });
    } catch (error) {
        return res.status(500).json({ error: 'Gagal menonaktifkan notifikasi latar belakang.' });
    }
};
