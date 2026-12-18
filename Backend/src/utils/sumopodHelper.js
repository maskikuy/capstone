import QRCode from 'qrcode';
import crypto from 'crypto';
import baseLogger from './logger.js';

const logger = baseLogger.child({ module: 'SumopodHelper' });

const getApiKey = () => process.env.SUMOPOD_API_KEY || '';
const isProduction = () => String(process.env.SUMOPOD_IS_PRODUCTION) === 'true';
const getWebhookToken = () => process.env.SUMOPOD_WEBHOOK_TOKEN || '';
const getSigningSecret = () => process.env.SUMOPOD_SIGNING_SECRET || '';

const getBaseUrl = () => {
    return isProduction() 
        ? 'https://api-pay.sumopod.com' 
        : 'https://api-pay-sandbox.sumopod.com';
};

/**
 * Hitung estimasi biaya layanan resmi QRIS SumoPod (0,7% + Rp300)
 */
export const calculateSumopodQrisFee = (subtotal) => {
    const base = Math.max(0, Math.round(Number(subtotal) || 0));
    if (base <= 0) return 0;
    return Math.round(base * 0.007) + 300;
};

const parseAmountField = (...candidates) => {
    for (const value of candidates) {
        if (value === null || value === undefined || value === '') continue;
        const parsed = Number(value);
        if (Number.isFinite(parsed) && parsed >= 0) {
            return Math.round(parsed);
        }
    }
    return null;
};

/**
 * Ekstrak nominal transaksi dari tag EMVCo 54 pada string QRIS bila tersedia
 */
export const extractAmountFromQrisPayload = (paymentCode = '') => {
    const payload = String(paymentCode || '').trim();
    if (!payload) return null;

    let index = 0;
    while (index + 4 <= payload.length) {
        const tag = payload.slice(index, index + 2);
        const lenStr = payload.slice(index + 2, index + 4);
        const len = Number.parseInt(lenStr, 10);
        if (!Number.isInteger(len) || len < 0 || index + 4 + len > payload.length) {
            return null;
        }
        const value = payload.slice(index + 4, index + 4 + len);
        if (tag === '54') {
            const parsed = Number(value);
            return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : null;
        }
        index += 4 + len;
    }
    return null;
};

/**
 * Ekstrak subtotal, biaya admin (fee), dan total_amount dari respons SumoPod.
 * Jika respons tidak menyertakan fee/total_amount, gunakan rumus tarif QRIS SumoPod.
 */
export const resolveSumopodAmounts = (responseBody = {}, subtotal = 0, paymentMethod = 'QRIS', paymentCode = '') => {
    const baseSubtotal = Math.max(0, Math.round(Number(subtotal) || 0));
    const responseData = (responseBody && typeof responseBody.data === 'object' && responseBody.data !== null)
        ? responseBody.data
        : (responseBody || {});
    const isQris = String(paymentMethod || 'QRIS').toUpperCase() === 'QRIS';

    const responseFee = parseAmountField(
        responseData.fee,
        responseData.admin_fee,
        responseData.fee_amount,
        responseData.customer_fee,
        responseBody?.fee,
        responseBody?.admin_fee,
        responseBody?.fee_amount,
        responseBody?.customer_fee
    );
    const responseTotal = parseAmountField(
        responseData.total_amount,
        responseData.gross_amount,
        responseData.payable_amount,
        responseBody?.total_amount,
        responseBody?.gross_amount,
        responseBody?.payable_amount
    );
    const responseAmount = parseAmountField(responseData.amount, responseBody?.amount);

    let adminFee = null;
    let totalAmount = null;

    if (responseFee !== null && responseTotal !== null) {
        totalAmount = responseTotal;
        adminFee = responseFee;
    } else if (responseFee !== null) {
        adminFee = responseFee;
        totalAmount = (responseAmount !== null && responseAmount > baseSubtotal)
            ? responseAmount
            : baseSubtotal + adminFee;
    } else if (responseTotal !== null) {
        totalAmount = responseTotal;
        adminFee = Math.max(0, totalAmount - baseSubtotal);
    } else if (responseAmount !== null && responseAmount > baseSubtotal) {
        totalAmount = responseAmount;
        adminFee = responseAmount - baseSubtotal;
    } else {
        const qrPayloadAmount = extractAmountFromQrisPayload(paymentCode);
        if (qrPayloadAmount !== null && qrPayloadAmount > baseSubtotal) {
            totalAmount = qrPayloadAmount;
            adminFee = qrPayloadAmount - baseSubtotal;
        } else {
            adminFee = isQris ? calculateSumopodQrisFee(baseSubtotal) : 0;
            totalAmount = baseSubtotal + adminFee;
        }
    }

    return {
        subtotal: baseSubtotal,
        admin_fee: adminFee,
        total_amount: totalAmount
    };
};

/**
 * Buat transaksi pembayaran (default QRIS) via SumoPod Managed Payment API
 * Endpoint: POST /api/v1/payments
 */
export const createSumopodPayment = async ({ orderId, amount, paymentMethod = 'QRIS', customerName = 'Pelanggan' }) => {
    const apiKey = getApiKey();
    const roundedAmount = Math.round(Number(amount) || 0);
    const url = `${getBaseUrl()}/api/v1/payments`;

    if (!apiKey) {
        logger.warn('SUMOPOD_API_KEY is not set in environment. Running in mock/simulation mode.');
        // Jika API Key belum diset, generate dummy QRIS data agar flow aplikasi tidak crash saat setup
        const dummyQrString = `00020101021126660014ID.CO.QRIS.WWW01189360091531536780960214818451100140220303UMI51440014ID.CO.QRIS.WWW0215ID10200220303660303UMI5204581253033605802ID5914DUMMY SUMOPOD6006JAKARTA610512345621605120121102717016304E856`;
        const qrImage = await QRCode.toDataURL(dummyQrString, {
            width: 320,
            margin: 2,
            color: { dark: '#000000', light: '#FFFFFF' }
        });
        const mockAmounts = resolveSumopodAmounts({}, roundedAmount, paymentMethod);
        return {
            payment_id: `mock-sp-${Date.now()}`,
            order_id: String(orderId),
            subtotal: mockAmounts.subtotal,
            amount: mockAmounts.subtotal,
            fee: mockAmounts.admin_fee,
            admin_fee: mockAmounts.admin_fee,
            total_amount: mockAmounts.total_amount,
            payment_code: dummyQrString,
            qr_image: qrImage,
            payment_link_url: '',
            status: 'PENDING'
        };
    }

    const payload = {
        order_id: String(orderId),
        amount: roundedAmount,
        currency: 'IDR',
        payment_method_type_code: paymentMethod
    };

    logger.info(`Sending payment request to SumoPod for order: ${orderId}, amount: ${roundedAmount}`);

    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Accept': 'application/json',
            'Content-Type': 'application/json',
            'X-Api-Key': apiKey,
            'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify(payload)
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        const errorMsg = data.message || data.error || response.statusText || 'Gagal membuat pembayaran di SumoPod';
        logger.error(`SumoPod payment creation error (${response.status}): ${errorMsg}`);
        throw new Error(`SumoPod API Error: ${errorMsg}`);
    }

    const responseData = (data && typeof data.data === 'object' && data.data !== null) ? data.data : data;

    // SumoPod response can return payment_code (QR string) and payment_link_url
    const paymentCode = responseData.payment_code || responseData.qr_string || responseData.qr_code || data.payment_code || data.qr_string || data.qr_code || '';
    const paymentLinkUrl = responseData.payment_link_url || responseData.payment_url || data.payment_link_url || data.payment_url || '';
    const resolvedAmounts = resolveSumopodAmounts(data, roundedAmount, paymentMethod, paymentCode);

    logger.info(
        `SumoPod payment created successfully for order: ${orderId} (subtotal=${resolvedAmounts.subtotal}, admin_fee=${resolvedAmounts.admin_fee}, total_amount=${resolvedAmounts.total_amount})`
    );
    let qrImage = '';

    if (paymentCode) {
        try {
            qrImage = await QRCode.toDataURL(paymentCode, {
                width: 320,
                margin: 2,
                color: { dark: '#000000', light: '#FFFFFF' }
            });
        } catch (qrErr) {
            logger.warn(`Failed generating QR Data URL from payment_code: ${qrErr.message}`);
        }
    }

    // Jika SumoPod mengembalikan payment_link_url (hosted checkout), otomatis ambil gambar QRIS bawaannya
    // sehingga QR Code muncul langsung di aplikasi tanpa customer harus dialihkan ke halaman luar SumoPod
    if (!qrImage && paymentLinkUrl) {
        try {
            logger.info(`Extracting embedded QRIS from SumoPod payment link: ${paymentLinkUrl}`);
            const pageRes = await fetch(paymentLinkUrl);
            if (pageRes.ok) {
                const html = await pageRes.text();
                const svgMatch = html.match(/<svg[^>]*id="qrcode"[^>]*>[\s\S]*?<\/svg>/i);
                if (svgMatch) {
                    const svgBase64 = Buffer.from(svgMatch[0]).toString('base64');
                    qrImage = `data:image/svg+xml;base64,${svgBase64}`;
                    logger.info('Successfully extracted direct QRIS SVG from SumoPod checkout page');
                }
            }
        } catch (fetchErr) {
            logger.warn(`Failed extracting QRIS SVG from paymentLinkUrl: ${fetchErr.message}`);
        }
    }

    return {
        payment_id: responseData.id || responseData.payment_id || data.id || data.payment_id || '',
        order_id: responseData.order_id || data.order_id || String(orderId),
        subtotal: resolvedAmounts.subtotal,
        amount: resolvedAmounts.subtotal,
        fee: resolvedAmounts.admin_fee,
        admin_fee: resolvedAmounts.admin_fee,
        total_amount: resolvedAmounts.total_amount,
        payment_code: paymentCode,
        qr_image: qrImage,
        payment_link_url: paymentLinkUrl,
        status: responseData.status || data.status || 'PENDING'
    };
};

/**
 * Cek status transaksi pembayaran langsung ke SumoPod (Active Polling)
 * Endpoint: GET /api/v1/payments/:id
 */
export const checkSumopodPaymentStatus = async (paymentId) => {
    const apiKey = getApiKey();
    if (!apiKey || !paymentId) return null;
    const url = `${getBaseUrl()}/api/v1/payments/${paymentId}`;
    try {
        const response = await fetch(url, {
            method: 'GET',
            headers: {
                'Accept': 'application/json',
                'X-Api-Key': apiKey,
                'Authorization': `Bearer ${apiKey}`
            }
        });
        if (!response.ok) return null;
        return await response.json();
    } catch (err) {
        logger.warn(`Failed checking SumoPod payment status for ${paymentId}: ${err.message}`);
        return null;
    }
};

/**
 * Validasi Webhook dari SumoPod
 * SumoPod mendukung verifikasi via:
 * 1. X-Webhook-Token header (whtok_...)
 * 2. Svix signatures (svix-id, svix-timestamp, svix-signature)
 */
export const verifySumopodWebhook = (headers = {}, rawBody = '') => {
    const configuredToken = getWebhookToken();
    const configuredSecret = getSigningSecret();

    // 1. Verifikasi dengan X-Webhook-Token jika dikonfigurasi
    const receivedToken = headers['x-webhook-token'] || headers['X-Webhook-Token'];
    if (configuredToken) {
        if (receivedToken && receivedToken === configuredToken) {
            return true;
        }
        logger.warn('SumoPod webhook token mismatch or missing header X-Webhook-Token');
        return false;
    }

    // 2. Verifikasi dengan Svix Signature jika signing secret dikonfigurasi
    const svixId = headers['svix-id'];
    const svixTimestamp = headers['svix-timestamp'];
    const svixSignature = headers['svix-signature'];

    if (configuredSecret && svixId && svixTimestamp && svixSignature) {
        try {
            const secretBytes = configuredSecret.startsWith('whsec_') 
                ? Buffer.from(configuredSecret.slice(6), 'base64') 
                : Buffer.from(configuredSecret, 'utf-8');
            const toSign = `${svixId}.${svixTimestamp}.${typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody)}`;
            const expectedSig = crypto.createHmac('sha256', secretBytes).update(toSign).digest('base64');
            
            // Signature header can contain multiple space-delimited signatures formatted as "v1,..."
            const signatures = svixSignature.split(' ');
            const matched = signatures.some(sig => {
                const parts = sig.split(',');
                return parts.length === 2 && parts[1] === expectedSig;
            });
            return matched;
        } catch (err) {
            logger.error(`Error verifying svix signature: ${err.message}`);
            return false;
        }
    }

    // Jika belum mengatur webhook token di .env, loloskan dengan warning log (agar mudah testing)
    logger.warn('SUMOPOD_WEBHOOK_TOKEN is not set in .env. Skipping signature verification in sandbox.');
    return true;
};

export default {
    calculateSumopodQrisFee,
    extractAmountFromQrisPayload,
    resolveSumopodAmounts,
    createSumopodPayment,
    checkSumopodPaymentStatus,
    verifySumopodWebhook
};

