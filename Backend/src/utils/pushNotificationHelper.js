import webpush from 'web-push';
import { createHash } from 'node:crypto';
import db from '../config/database.js';

let configuredPublicKey = '';

const getVapidConfiguration = () => {
    const publicKey = String(process.env.VAPID_PUBLIC_KEY || '').trim();
    const privateKey = String(process.env.VAPID_PRIVATE_KEY || '').trim();
    const subject = String(process.env.VAPID_SUBJECT || 'mailto:admin@example.com').trim();
    if (!publicKey || !privateKey) return null;

    if (configuredPublicKey !== publicKey) {
        webpush.setVapidDetails(subject, publicKey, privateKey);
        configuredPublicKey = publicKey;
    }
    return { publicKey };
};

export const getVapidPublicKey = () => getVapidConfiguration()?.publicKey || '';

export const savePushSubscription = async ({ userId, role, subscription }) => {
    const endpoint = String(subscription?.endpoint || '').trim();
    const p256dh = String(subscription?.keys?.p256dh || '').trim();
    const auth = String(subscription?.keys?.auth || '').trim();
    if (!endpoint.startsWith('https://') || !p256dh || !auth) {
        const error = new Error('Data subscription notifikasi tidak valid.');
        error.statusCode = 400;
        throw error;
    }

    const endpointHash = createHash('sha256').update(endpoint).digest('hex');
    const subscriptionJson = JSON.stringify({ endpoint, keys: { p256dh, auth } });
    await db.execute(`
        INSERT INTO push_subscriptions
            (user_id, user_role, endpoint, endpoint_hash, subscription_json)
        VALUES (?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
            user_id = VALUES(user_id),
            user_role = VALUES(user_role),
            endpoint = VALUES(endpoint),
            subscription_json = VALUES(subscription_json),
            updated_at = CURRENT_TIMESTAMP
    `, [Number(userId), String(role).toLowerCase(), endpoint, endpointHash, subscriptionJson]);
    return endpointHash;
};

export const removePushSubscription = async ({ userId, endpoint }) => {
    const cleanEndpoint = String(endpoint || '').trim();
    if (cleanEndpoint) {
        const endpointHash = createHash('sha256').update(cleanEndpoint).digest('hex');
        await db.execute('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint_hash = ?', [Number(userId), endpointHash]);
    } else {
        await db.execute('DELETE FROM push_subscriptions WHERE user_id = ?', [Number(userId)]);
    }
};

export const sendNewOrderPush = async (order) => {
    if (String(order?.paymentMethod || '').toLowerCase() === 'qris' && String(order?.paymentStatus || '').toLowerCase() !== 'paid') {
        return { sent: 0, skipped: true, reason: 'qris_not_paid' };
    }
    if (!getVapidConfiguration()) return { sent: 0, skipped: true };

    const [subscriptions] = await db.execute(`
        SELECT id, subscription_json
        FROM push_subscriptions
        WHERE user_role IN ('kitchen', 'kasir', 'cashier')
    `);

    if (!subscriptions.length) return { sent: 0, skipped: false };

    const payload = JSON.stringify({
        title: 'Pesanan Baru Masuk!',
        body: `Pesanan #${order.id} dari ${order.customerName || 'Pelanggan'} baru diterima.`,
        orderId: Number(order.id),
        url: '/kasir/dashboard',
        tag: `billion-order-${order.id}`
    });

    let sent = 0;
    await Promise.all(subscriptions.map(async row => {
        try {
            const subscription = JSON.parse(row.subscription_json);
            await webpush.sendNotification(subscription, payload, {
                TTL: 120,
                urgency: 'high'
            });
            sent += 1;
        } catch (error) {
            if (error.statusCode === 404 || error.statusCode === 410) {
                await db.execute('DELETE FROM push_subscriptions WHERE id = ?', [row.id]);
            } else {
                console.error(`Gagal mengirim push notification untuk subscription ${row.id}:`, error.message);
            }
        }
    }));

    return { sent, skipped: false };
};
