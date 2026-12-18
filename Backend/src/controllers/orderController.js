import db from '../config/database.js';
import jwt from 'jsonwebtoken';
import { createHash } from 'node:crypto';
import * as orderModel from '../models/orderModel.js';
import * as orderItemModel from '../models/orderItemModel.js';
import * as orderItemVariantModel from '../models/orderItemVariantModel.js';
import baseLogger from '../utils/logger.js';
import { createQrisCharge, checkMidtransStatus, verifyMidtransSignature, cancelMidtransTransaction } from '../utils/midtransHelper.js';
import { calculateSumopodQrisFee, createSumopodPayment, checkSumopodPaymentStatus, verifySumopodWebhook } from '../utils/sumopodHelper.js';
import * as productRecipeModel from '../models/productRecipeModel.js';
import * as orderInventoryDeductionModel from '../models/orderInventoryDeductionModel.js';
import { sendNewOrderPush } from '../utils/pushNotificationHelper.js';

const logger = baseLogger.child({ context: 'OrderController' });

export const getOrderNotifications = async (req, res) => {
    const afterMs = Number(req.query.after_ms ?? 0);
    const afterId = Number(req.query.after_id ?? 0);
    const untilMs = Number(req.query.until_ms ?? 0);
    if (![afterMs, afterId, untilMs].every(Number.isFinite) || afterMs < 0 || afterId < 0 || untilMs < 0) {
        return res.status(400).json({ error: 'Cursor notifikasi tidak valid.' });
    }

    const conn = await db.getConnection();
    try {
        const result = await orderModel.getOrderNotificationChanges(conn, afterMs, afterId, untilMs, 200);
        return res.status(200).json(result);
    } catch (error) {
        logger.error(`Error fetching order notification changes: ${error.message}`);
        return res.status(500).json({ error: 'Gagal mengambil notifikasi pesanan.' });
    } finally {
        conn.release();
    }
};

const createCustomerOrderAccessToken = (orderId) => jwt.sign(
    { tokenType: 'customer_order', purpose: 'read_order', orderId: String(orderId) },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
);

const stableSerialize = (value) => {
    if (Array.isArray(value)) return `[${value.map(stableSerialize).join(',')}]`;
    if (value && typeof value === 'object') {
        return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableSerialize(value[key])}`).join(',')}}`;
    }
    return JSON.stringify(value);
};

const sendIdempotentReplay = (res, order, requestHash) => {
    if (order.request_hash !== requestHash) {
        return res.status(409).json({ error: 'Idempotency key sudah digunakan untuk data transaksi yang berbeda.' });
    }
    return res.status(200).json({
        id: order.id,
        subtotal: Number(order.subtotal || 0),
        discount_amount: Number(order.discount_amount || 0),
        admin_fee: Number(order.admin_fee || 0),
        total_amount: Number(order.total_amount || 0),
        qris_image: order.qris_image || '',
        payment_link_url: order.payment_link_url || '',
        customer_access_token: createCustomerOrderAccessToken(order.id),
        idempotent_replay: true
    });
};

export const getAllOrders = async (req, res) => {
    const conn = await db.getConnection();
    logger.debug('Database connection established');
    try{
        const orders = await orderModel.getAllOrders(conn);
        logger.debug('Fetching all orders');
        res.status(200).json(orders);
    } catch (error) {
        logger.error(`Error fetching all orders: ${error.message}`);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
        logger.debug('Database connection released');
    }
};

export const getOrderById = async (req, res) => {
    const orderId = req.params.id;
    const conn = await db.getConnection();
    logger.debug('Database connection established');
    try {
        const order = await orderModel.getOrderById(conn, orderId);
        if (!Array.isArray(order) || order.length === 0) {
            logger.warn(`Order not found with ID: ${orderId}`);
            return res.status(404).json({ error: 'Order Not Found' });
        }
        logger.debug(`Order fetched with ID: ${orderId}`);
        res.status(200).json(order[0]);
    } catch (error) {
        logger.error(`Error fetching order by ID ${orderId}: ${error.message}`);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
        logger.debug('Database connection released');
    }
};

export const createOrder = async (req, res) => {
    const orderData = req.body || {};
    const idempotencyKey = String(req.get('Idempotency-Key') || orderData.idempotency_key || '').trim();
    if (!idempotencyKey || idempotencyKey.length > 100) {
        return res.status(400).json({ error: 'Idempotency-Key wajib dikirim dan maksimal 100 karakter.' });
    }
    if (!Array.isArray(orderData.items) || orderData.items.length === 0) {
        return res.status(400).json({ error: 'Pesanan harus memiliki minimal satu item.' });
    }
    const invalidItem = orderData.items.find(item =>
        !Number.isInteger(Number(item.product_id)) || Number(item.product_id) <= 0 ||
        !Number.isInteger(Number(item.quantity)) || Number(item.quantity) <= 0 ||
        (item.itemVariants !== undefined && !Array.isArray(item.itemVariants))
    );
    if (invalidItem) return res.status(400).json({ error: 'Data item pesanan tidak valid.' });

    const requestHash = createHash('sha256').update(stableSerialize(orderData)).digest('hex');
    const method = String(orderData.payment_method || 'cash').toLowerCase();
    if (!['cash', 'qris'].includes(method)) return res.status(400).json({ error: 'Metode pembayaran tidak valid.' });

    const isStaffRequest = Boolean(req.user && ['admin', 'kitchen', 'kasir', 'cashier'].includes(String(req.user.role || '').toLowerCase()));
    const conn = await db.getConnection();
    let transactionStarted = false;
    try {
        const existing = await orderModel.getOrderByIdempotencyKey(conn, idempotencyKey);
        if (existing) return sendIdempotentReplay(res, existing, requestHash);

        await conn.beginTransaction();
        transactionStarted = true;

        // Never trust prices sent by a browser. Recalculate menu and variant prices from DB.
        const validatedItems = [];
        let serverSubtotal = 0;
        for (const requestedItem of orderData.items) {
            const productId = Number(requestedItem.product_id);
            const quantity = Number(requestedItem.quantity);
            const [productRows] = await conn.execute(
                'SELECT id, name, base_price, price_type, grosir_price_per_unit, grosir_min_qty, is_available, variant_selection_mode FROM products WHERE id = ? FOR UPDATE',
                [productId]
            );
            if (!productRows.length) {
                const error = new Error(`Produk dengan ID ${productId} tidak ditemukan.`);
                error.code = 'ORDER_PRODUCT_NOT_FOUND';
                throw error;
            }
            const product = productRows[0];
            if (Number(product.is_available) !== 1) {
                const error = new Error(`Menu ${product.name} sedang tidak tersedia.`);
                error.code = 'ORDER_PRODUCT_UNAVAILABLE';
                throw error;
            }

            const baseUnitPrice = product.price_type === 'grosir' && quantity >= Number(product.grosir_min_qty || 0)
                ? Number(product.grosir_price_per_unit || 0)
                : Number(product.base_price || 0);
            if (!Number.isFinite(baseUnitPrice) || baseUnitPrice < 0) {
                const error = new Error(`Harga menu ${product.name} tidak valid.`);
                error.code = 'ORDER_INVALID_PRICE';
                throw error;
            }

            const [availableVariants] = await conn.execute(
                'SELECT id, name, extra_price, selection_mode, group_name FROM product_variants WHERE product_id = ?',
                [productId]
            );
            const requestedVariants = Array.isArray(requestedItem.itemVariants) ? requestedItem.itemVariants : [];
            const validatedVariants = [];
            const usedVariantIds = new Set();
            const singleModeVariantCounts = new Map();
            let variantUnitTotal = 0;

            for (const requestedVariant of requestedVariants) {
                const requestedName = String(requestedVariant.variant_name || '').trim();
                const requestedVariantId = Number(requestedVariant.variant_id ?? requestedVariant.id);
                const variant = Number.isInteger(requestedVariantId) && requestedVariantId > 0
                    ? availableVariants.find(row => Number(row.id) === requestedVariantId)
                    : availableVariants.find(row => String(row.name).trim().toLocaleLowerCase('id') === requestedName.toLocaleLowerCase('id'));
                if (!variant || usedVariantIds.has(Number(variant.id)) || (!requestedName && !(Number.isInteger(requestedVariantId) && requestedVariantId > 0))) {
                    const error = new Error(`Varian menu ${product.name} tidak valid atau sudah tidak tersedia.`);
                    error.code = 'ORDER_INVALID_VARIANT';
                    throw error;
                }
                usedVariantIds.add(Number(variant.id));
                if (String(variant.selection_mode || 'multiple').trim().toLowerCase() === 'single') {
                    const groupName = String(variant.group_name || '').trim().toLocaleLowerCase('id');
                    const groupKey = groupName ? `group:${groupName}` : 'legacy:single';
                    const selectedInGroup = (singleModeVariantCounts.get(groupKey) || 0) + 1;
                    singleModeVariantCounts.set(groupKey, selectedInGroup);
                    if (selectedInGroup > 1) {
                        const error = new Error(`Menu ${product.name} hanya memperbolehkan memilih 1 pilihan pada grup ${variant.group_name || 'varian'}.`);
                        error.code = 'ORDER_INVALID_VARIANT';
                        throw error;
                    }
                }
                const variantPrice = Math.max(0, Number(variant.extra_price) || 0);
                variantUnitTotal += variantPrice;
                validatedVariants.push({
                    variant_id: Number(variant.id),
                    variant_name: variant.name,
                    variant_group_name: variant.group_name || null,
                    variant_price: variantPrice
                });
            }

            serverSubtotal += (baseUnitPrice + variantUnitTotal) * quantity;
            validatedItems.push({
                product_id: productId,
                quantity,
                price_at_order: baseUnitPrice,
                notes: requestedItem.notes == null ? null : String(requestedItem.notes).slice(0, 255),
                itemVariants: validatedVariants
            });
        }

        // Discounts are available to authenticated cashier/admin POS transactions only.
        let discountId = null;
        let discountName = null;
        let discountAmount = 0;
        if (isStaffRequest && orderData.discount_id !== null && orderData.discount_id !== undefined && String(orderData.discount_id).trim() !== '') {
            const [discountRows] = await conn.execute(
                'SELECT id, name, type, value, min_order, max_discount, is_active FROM discounts WHERE id = ? FOR UPDATE',
                [orderData.discount_id]
            );
            if (!discountRows.length || Number(discountRows[0].is_active) !== 1) {
                const error = new Error('Diskon tidak ditemukan atau sudah tidak aktif.');
                error.code = 'ORDER_INVALID_DISCOUNT';
                throw error;
            }
            const discount = discountRows[0];
            const minimumOrder = Math.max(0, Number(discount.min_order) || 0);
            if (serverSubtotal < minimumOrder) {
                const error = new Error(`Minimal belanja untuk diskon ini adalah Rp ${minimumOrder.toLocaleString('id-ID')}.`);
                error.code = 'ORDER_MINIMUM_NOT_MET';
                throw error;
            }
            const discountValue = Math.max(0, Number(discount.value) || 0);
            discountAmount = discount.type === 'percentage'
                ? (serverSubtotal * discountValue) / 100
                : discountValue;
            const maximumDiscount = Math.max(0, Number(discount.max_discount) || 0);
            if (maximumDiscount > 0) discountAmount = Math.min(discountAmount, maximumDiscount);
            discountAmount = Math.min(Math.max(0, Math.round(discountAmount)), serverSubtotal);
            discountId = discount.id;
            discountName = discount.name;
        }

        const netSubtotal = Math.max(0, serverSubtotal - discountAmount);
        const staffMarksPaid = isStaffRequest && String(orderData.payment_status).toLowerCase() === 'paid';
        const requiresGatewayQris = method === 'qris' && !staffMarksPaid;
        let adminFee = requiresGatewayQris ? calculateSumopodQrisFee(netSubtotal) : 0;
        let totalAmount = netSubtotal + adminFee;
        if (staffMarksPaid) {
            const submittedTotal = Number(orderData.total_amount);
            const submittedCents = Number.isFinite(submittedTotal) ? Math.round(submittedTotal * 100) : -1;
            const serverCents = Math.round(totalAmount * 100);
            if (submittedCents !== serverCents) {
                const error = new Error('Total transaksi berubah. Muat ulang menu/keranjang lalu periksa kembali tagihan sebelum menyelesaikan pembayaran.');
                error.code = 'ORDER_AMOUNT_CHANGED';
                throw error;
            }
        }
        if (staffMarksPaid && method === 'cash') {
            const cashReceived = Number(orderData.cash_received);
            if (!Number.isFinite(cashReceived) || cashReceived < totalAmount) {
                const error = new Error('Uang tunai yang diterima kurang dari total transaksi berdasarkan harga server.');
                error.code = 'ORDER_CASH_INSUFFICIENT';
                throw error;
            }
        }
        const orderLocation = ['dine-in', 'takeaway', 'delivery'].includes(orderData.location) ? orderData.location : 'dine-in';
        const rawTableNumber = orderData.table_number == null ? '' : String(orderData.table_number).trim();
        let normalizedTableNumber = orderLocation === 'takeaway' ? '' : rawTableNumber.slice(0, 10);
        if (isStaffRequest && orderLocation === 'dine-in') {
            if (!/^[1-9]\d{0,9}$/.test(normalizedTableNumber)) {
                const error = new Error('Nomor meja wajib diisi dengan angka valid untuk pesanan Makan di Sini.');
                error.code = 'ORDER_TABLE_REQUIRED';
                throw error;
            }
        }
        const orderInfo = {
            table_number: normalizedTableNumber,
            customer_name: String(orderData.customer_name || 'Pelanggan').trim().slice(0, 50),
            location: orderLocation,
            subtotal: serverSubtotal,
            discount_id: discountId,
            discount_name: discountName,
            discount_amount: discountAmount,
            admin_fee: adminFee,
            total_amount: totalAmount,
            payment_method: method,
            // Public customers can never mark their own order as paid.
            payment_status: staffMarksPaid ? 'paid' : 'pending',
            order_status: 'pending'
        };

        const orderId = await orderModel.createOrder(conn, orderInfo, idempotencyKey, requestHash);
        for (const item of validatedItems) {
            const createdItem = await orderItemModel.createOrderItem(conn, {
                order_id: orderId,
                product_id: item.product_id,
                quantity: item.quantity,
                price_at_order: item.price_at_order,
                notes: item.notes
            });
            const inventoryDeductions = await productRecipeModel.deductInventoryStockForProduct(
                conn,
                item.product_id,
                item.quantity,
                item.itemVariants.map(variant => variant.variant_id)
            );
            await orderInventoryDeductionModel.saveOrderItemDeductions(conn, createdItem.id, inventoryDeductions);
            for (const variant of item.itemVariants) {
                await orderItemVariantModel.createOrderItemVariant(conn, {
                    order_item_id: createdItem.id,
                    variant_name: variant.variant_name,
                    variant_group_name: variant.variant_group_name,
                    variant_price: variant.variant_price
                });
            }
        }

        await conn.commit();
        transactionStarted = false;

        if (!isStaffRequest && orderInfo.payment_method === 'cash') {
            sendNewOrderPush({
                id: orderId,
                customerName: orderInfo.customer_name,
                paymentMethod: orderInfo.payment_method,
                paymentStatus: orderInfo.payment_status
            }).catch(pushError => {
                logger.warn(`Push notification untuk pesanan tunai #${orderId} tidak terkirim: ${pushError.message}`);
            });
        }

        let qrisImage = '';
        let paymentLinkUrl = '';
        if (orderInfo.payment_method === 'qris' && orderInfo.payment_status !== 'paid') {
            const sumopodOrderId = `order-${orderId}-${Date.now()}`;
            try {
                // Kirim nominal dasar menu (netSubtotal) ke SumoPod karena fitur
                // "Charge fee to customer" pada SumoPod menambahkan biaya layanan QRIS secara otomatis.
                const sumopodData = await createSumopodPayment({
                    orderId: sumopodOrderId,
                    amount: netSubtotal,
                    paymentMethod: 'QRIS',
                    customerName: orderInfo.customer_name || 'Customer'
                });
                qrisImage = sumopodData.qr_image || '';
                paymentLinkUrl = sumopodData.payment_link_url || '';
                adminFee = Number(sumopodData.admin_fee ?? adminFee);
                totalAmount = Number(sumopodData.total_amount ?? (netSubtotal + adminFee));
                await orderModel.saveSumopodInfo(
                    conn,
                    orderId,
                    sumopodData.payment_id || sumopodOrderId,
                    qrisImage,
                    paymentLinkUrl,
                    adminFee,
                    totalAmount
                );
            } catch (sumopodError) {
                logger.error(`SumoPod payment error for order ${orderId}: ${sumopodError.message}`);
                try {
                    const midtransOrderId = `order-${orderId}`;
                    const qrisData = await createQrisCharge({
                        orderId: midtransOrderId,
                        grossAmount: netSubtotal,
                        customerName: orderInfo.customer_name || 'Customer'
                    });
                    qrisImage = qrisData.qr_image || '';
                    adminFee = 0;
                    totalAmount = netSubtotal;
                    await orderModel.saveMidtransInfo(
                        conn,
                        orderId,
                        midtransOrderId,
                        qrisData.transaction_id,
                        qrisImage,
                        adminFee,
                        totalAmount
                    );
                } catch (midtransError) {
                    logger.error(`Midtrans fallback failed for order ${orderId}: ${midtransError.message}`);
                }
            }
        }

        return res.status(201).json({
            id: orderId,
            subtotal: serverSubtotal,
            discount_amount: discountAmount,
            admin_fee: adminFee,
            total_amount: totalAmount,
            qris_image: qrisImage,
            payment_link_url: paymentLinkUrl,
            customer_access_token: createCustomerOrderAccessToken(orderId),
            idempotent_replay: false
        });
    } catch (error) {
        if (transactionStarted) {
            try { await conn.rollback(); } catch (rollbackError) { logger.error(`Order rollback failed: ${rollbackError.message}`); }
        }
        if (error.code === 'ER_DUP_ENTRY') {
            try {
                const existing = await orderModel.getOrderByIdempotencyKey(conn, idempotencyKey);
                if (existing) return sendIdempotentReplay(res, existing, requestHash);
            } catch (lookupError) {
                logger.error(`Idempotency replay lookup failed: ${lookupError.message}`);
            }
        }
        logger.error(`Error creating order: ${error.message}`);
        const validationError = String(error.code || '').startsWith('RECIPE_') || String(error.code || '').startsWith('ORDER_');
        return res.status(validationError ? 400 : (error.statusCode || 500)).json({
            error: validationError ? error.message : (error.statusCode ? error.message : 'Internal Server Error')
        });
    } finally {
        conn.release();
    }
};

const restoreInventoryForOrder = async (conn, orderId) => {
    const [items] = await conn.execute(
        'SELECT id, product_id, quantity FROM order_items WHERE order_id = ? FOR UPDATE',
        [orderId]
    );

    for (const item of items) {
        const savedDeductions = await orderInventoryDeductionModel.getOrderItemDeductions(conn, item.id);
        if (savedDeductions.length > 0) {
            for (const deduction of savedDeductions) {
                const inventoryId = Number(deduction.inventory_id);
                const stockQuantity = Number(deduction.quantity_deducted);
                const realStockQuantity = Number(deduction.real_stock_deducted);
                if (!inventoryId || !Number.isFinite(stockQuantity) || stockQuantity <= 0) continue;
                await conn.execute(
                    `UPDATE inventories
                     SET stock_available = stock_available + ?,
                         real_stock = real_stock + ?,
                         is_available = IF(stock_available + ? > 0, 1, is_available)
                     WHERE id = ?`,
                    [stockQuantity, Number.isFinite(realStockQuantity) ? Math.max(0, realStockQuantity) : 0, stockQuantity, inventoryId]
                );
            }
        } else {
            const [savedVariantRows] = await conn.execute(
                'SELECT variant_name, variant_group_name FROM order_item_variants WHERE order_item_id = ?',
                [item.id]
            );
            const matchingConditions = [];
            const matchingParams = [];
            savedVariantRows.forEach(row => {
                if (row.variant_group_name) {
                    matchingConditions.push("(LOWER(TRIM(name)) = LOWER(TRIM(?)) AND LOWER(TRIM(group_name)) = LOWER(TRIM(?)))");
                    matchingParams.push(row.variant_name, row.variant_group_name);
                } else {
                    matchingConditions.push("(LOWER(TRIM(name)) = LOWER(TRIM(?)))");
                    matchingParams.push(row.variant_name);
                }
            });
            const [matchingVariants] = savedVariantRows.length > 0
                ? await conn.execute(
                    `SELECT id FROM product_variants
                     WHERE product_id = ? AND (${matchingConditions.join(' OR ')})`,
                    [item.product_id, ...matchingParams]
                )
                : [[], []];
            await productRecipeModel.restoreInventoryStockForProduct(
                conn,
                item.product_id,
                item.quantity,
                matchingVariants.map(variant => variant.id)
            );
        }
    }
};

const notifyCashierAfterQrisPaid = async (conn, orderId, source) => {
    const changed = await orderModel.updatePaymentStatus(conn, orderId, 'paid');
    if (!changed) return false;
    const [rows] = await conn.execute(
        `SELECT id, customer_name, payment_method, payment_status, order_status
         FROM orders WHERE id = ? LIMIT 1`,
        [orderId]
    );
    const order = rows[0];
    if (order && String(order.payment_method).toLowerCase() === 'qris'
        && String(order.payment_status).toLowerCase() === 'paid'
        && String(order.order_status).toLowerCase() !== 'cancelled') {
        sendNewOrderPush({
            id: order.id,
            customerName: order.customer_name,
            paymentMethod: order.payment_method,
            paymentStatus: order.payment_status
        }).catch(pushError => logger.warn(`Push QRIS lunas #${orderId} gagal (${source}): ${pushError.message}`));
        return true;
    }
    return false;
};

export const cancelOrderByStaff = async (req, res) => {
    const orderId = req.params.id;
    const conn = await db.getConnection();
    let transactionStarted = false;

    try {
        await conn.beginTransaction();
        transactionStarted = true;

        const [orderRows] = await conn.execute(
            `SELECT id, payment_method, payment_status, order_status
             FROM orders
             WHERE id = ?
             FOR UPDATE`,
            [orderId]
        );

        if (!orderRows.length) {
            await conn.rollback();
            transactionStarted = false;
            return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
        }

        const order = orderRows[0];
        if (String(order.payment_method).toLowerCase() !== 'cash') {
            await conn.rollback();
            transactionStarted = false;
            return res.status(409).json({ error: 'Pembatalan dari kasir melalui tindakan ini hanya berlaku untuk pesanan tunai.' });
        }

        if (String(order.payment_status).toLowerCase() === 'paid') {
            await conn.rollback();
            transactionStarted = false;
            return res.status(409).json({ error: 'Pesanan yang sudah dibayar tidak dapat dibatalkan melalui tindakan ini.' });
        }

        if (String(order.order_status).toLowerCase() !== 'pending') {
            await conn.rollback();
            transactionStarted = false;
            return res.status(409).json({ error: 'Hanya pesanan tunai yang masih menunggu konfirmasi kasir yang dapat dibatalkan.' });
        }

        await restoreInventoryForOrder(conn, orderId);

        await conn.execute(
            `UPDATE orders
             SET order_status = 'cancelled', updated_at = CURRENT_TIMESTAMP(3)
             WHERE id = ?`,
            [orderId]
        );

        await conn.commit();
        transactionStarted = false;
        return res.status(200).json({
            message: 'Pesanan berhasil dibatalkan oleh kasir.',
            order_id: Number(orderId),
            order_status: 'cancelled',
            payment_status: order.payment_status
        });
    } catch (error) {
        if (transactionStarted) {
            try { await conn.rollback(); } catch (rollbackError) {
                logger.error(`Order cancellation rollback failed: ${rollbackError.message}`);
            }
        }
        logger.error(`Error cancelling order ${orderId}: ${error.message}`);
        return res.status(500).json({ error: 'Gagal membatalkan pesanan. Tidak ada perubahan yang disimpan.' });
    } finally {
        conn.release();
    }
};

export const cancelPendingQrisPaymentByCustomer = async (req, res) => {
    const orderId = req.params.id;
    if (!req.customerOrderAccess || String(req.customerOrderId) !== String(orderId)) {
        return res.status(403).json({ error: 'Hanya pemilik token pesanan yang dapat membatalkan pembayaran ini.' });
    }

    const conn = await db.getConnection();
    let transactionStarted = false;
    try {
        await conn.beginTransaction();
        transactionStarted = true;

        const [rows] = await conn.execute(
            `SELECT id, payment_method, payment_status, order_status,
                    sumopod_payment_id, midtrans_order_id
             FROM orders WHERE id = ? FOR UPDATE`,
            [orderId]
        );
        if (!rows.length) {
            await conn.rollback();
            transactionStarted = false;
            return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
        }

        const order = rows[0];
        if (String(order.payment_method).toLowerCase() !== 'qris') {
            await conn.rollback();
            transactionStarted = false;
            return res.status(409).json({ error: 'Pembatalan dari halaman ini hanya berlaku untuk pembayaran QRIS.' });
        }
        if (String(order.payment_status).toLowerCase() === 'paid') {
            await conn.rollback();
            transactionStarted = false;
            return res.status(409).json({ error: 'Pembayaran sudah berhasil. Pesanan tidak dapat dibatalkan dari halaman QRIS.' });
        }
        if (String(order.order_status).toLowerCase() !== 'pending') {
            await conn.rollback();
            transactionStarted = false;
            return res.status(409).json({ error: 'Pesanan tidak lagi berada pada status menunggu pembayaran.' });
        }

        const cancellationMode = String(process.env.QRIS_CANCEL_MODE || 'sandbox').toLowerCase();
        if (cancellationMode === 'live') {
            if (order.sumopod_payment_id) {
                await conn.rollback();
                transactionStarted = false;
                return res.status(501).json({ error: 'Adapter pembatalan QRIS SumoPod belum dikonfigurasi.' });
            }
            if (!order.midtrans_order_id || String(order.midtrans_order_id).includes('-17')) {
                await conn.rollback();
                transactionStarted = false;
                return res.status(409).json({ error: 'Referensi transaksi Midtrans tidak tersedia untuk pembatalan.' });
            }
            try {
                await cancelMidtransTransaction(order.midtrans_order_id);
            } catch (gatewayError) {
                let latestStatus = null;
                try {
                    latestStatus = await checkMidtransStatus(order.midtrans_order_id);
                } catch (statusError) {
                    logger.warn(`Tidak dapat memastikan status Midtrans saat pembatalan #${orderId}: ${statusError.message}`);
                }
                if (['settlement', 'capture'].includes(String(latestStatus?.transaction_status || '').toLowerCase())) {
                    const paidChanged = await notifyCashierAfterQrisPaid(conn, orderId, 'customer-cancel-race');
                    await conn.commit();
                    transactionStarted = false;
                    return res.status(409).json({ error: 'Pembayaran sudah berhasil diterima. Pesanan diteruskan ke kasir.', payment_status: 'paid', notification_sent: paidChanged });
                }
                await conn.rollback();
                transactionStarted = false;
                return res.status(409).json({ error: gatewayError.message || 'Gateway menolak pembatalan QRIS.' });
            }
        }

        await restoreInventoryForOrder(conn, orderId);
        await conn.execute(
            `UPDATE orders
             SET order_status = 'cancelled', updated_at = CURRENT_TIMESTAMP(3)
             WHERE id = ? AND payment_status = 'pending' AND order_status = 'pending'`,
            [orderId]
        );
        await conn.commit();
        transactionStarted = false;

        return res.status(200).json({
            message: cancellationMode === 'live' ? 'Pembayaran QRIS berhasil dibatalkan. Stok bahan telah dikembalikan.' : 'Pesanan QRIS berhasil dibatalkan dalam mode sandbox. Stok bahan telah dikembalikan.',
            order_id: Number(orderId),
            order_status: 'cancelled',
            payment_status: 'pending',
            cancellation_mode: cancellationMode
        });
    } catch (error) {
        if (transactionStarted) {
            try { await conn.rollback(); } catch (rollbackError) { logger.error(`QRIS cancellation rollback failed: ${rollbackError.message}`); }
        }
        logger.error(`Error cancelling customer QRIS payment #${orderId}: ${error.message}`);
        return res.status(500).json({ error: 'Gagal membatalkan pembayaran QRIS. Tidak ada perubahan yang disimpan.' });
    } finally {
        conn.release();
    }
};

export const updateOrder = async (req, res) => {
    const orderId = req.params.id;
    const body = req.body || {};
    const forbiddenFields = ['items', 'payment_status', 'payment_method', 'total_amount', 'subtotal', 'admin_fee', 'discount_id', 'discount_name', 'discount_amount'];
    const attemptedForbiddenField = forbiddenFields.find(field => Object.prototype.hasOwnProperty.call(body, field));
    if (attemptedForbiddenField) {
        return res.status(400).json({ error: 'Informasi harga, item, promo, dan pembayaran tidak dapat diubah melalui edit pesanan.' });
    }

    const customerName = body.customer_name === undefined ? undefined : String(body.customer_name).trim().slice(0, 50);
    const tableNumber = body.table_number === undefined ? undefined : String(body.table_number ?? '').trim().slice(0, 10);
    const orderStatus = body.order_status === undefined ? undefined : String(body.order_status).trim().toLowerCase();

    if (customerName !== undefined && !customerName) {
        return res.status(400).json({ error: 'Nama pelanggan tidak boleh kosong.' });
    }
    if (orderStatus !== undefined && !['pending', 'processing', 'completed'].includes(orderStatus)) {
        return res.status(400).json({ error: 'Status pesanan tidak valid.' });
    }
    if (tableNumber !== undefined && tableNumber !== '' && !/^\d{1,10}$/.test(tableNumber)) {
        return res.status(400).json({ error: 'Nomor meja harus berupa angka.' });
    }
    if (customerName === undefined && tableNumber === undefined && orderStatus === undefined) {
        return res.status(400).json({ error: 'Tidak ada perubahan pesanan yang dikirim.' });
    }

    const conn = await db.getConnection();
    let transactionStarted = false;
    try {
        await conn.beginTransaction();
        transactionStarted = true;
        const [currentRows] = await conn.execute(
            'SELECT id, payment_status, order_status FROM orders WHERE id = ? FOR UPDATE',
            [orderId]
        );
        if (!currentRows.length) {
            await conn.rollback();
            transactionStarted = false;
            return res.status(404).json({ error: 'Order Not Found' });
        }
        if (currentRows[0].order_status === 'cancelled') {
            await conn.rollback();
            transactionStarted = false;
            return res.status(409).json({ error: 'Pesanan yang dibatalkan tidak dapat diedit.' });
        }
        if (orderStatus === 'completed' && currentRows[0].payment_status !== 'paid') {
            await conn.rollback();
            transactionStarted = false;
            return res.status(409).json({ error: 'Pesanan belum lunas dan tidak dapat diselesaikan.' });
        }

        const updated = await orderModel.updateOrder(conn, orderId, {
            customer_name: customerName,
            table_number: tableNumber,
            order_status: orderStatus
        });
        if (!updated) {
            await conn.rollback();
            transactionStarted = false;
            return res.status(404).json({ error: 'Order Not Found' });
        }

        await conn.commit();
        transactionStarted = false;
        return res.status(200).json({ message: 'Order updated successfully' });
    } catch (error) {
        if (transactionStarted) await conn.rollback();
        logger.error(`Error updating order with ID ${orderId}: ${error.message}`);
        return res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        conn.release();
    }
};

export const deleteOrder = async (req, res) => {
    const orderId = req.params.id;
    const conn = await db.getConnection();
    logger.debug('Database connection established');
    try {
        await conn.beginTransaction();
        const deleted = await orderModel.deleteOrder(conn, orderId);
        if (!deleted) {
            await conn.rollback();
            logger.warn(`Order not found for deletion with ID: ${orderId}`);
            return res.status(404).json({ error: 'Order Not Found' });
        }
        await conn.commit();
        logger.debug(`Order deleted with ID: ${orderId}`);
        res.status(200).json({ message: 'Order deleted successfully' });
    } catch (error) {
        await conn.rollback();
        logger.error(`Error deleting order with ID ${orderId}: ${error.message}`);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
        logger.debug('Database connection released');
    }
};

export const updateOrderStatus = async (req, res) => {
    const orderId = req.params.id;
    const { order_status } = req.body || {};
    if (!['pending', 'processing', 'completed'].includes(order_status)) {
        return res.status(400).json({ error: 'Status pesanan tidak valid.' });
    }
    const conn = await db.getConnection();
    let transactionStarted = false;
    try {
        await conn.beginTransaction();
        transactionStarted = true;
        const [rows] = await conn.execute('SELECT payment_status, order_status FROM orders WHERE id = ? FOR UPDATE', [orderId]);
        if (!rows.length) {
            await conn.rollback();
            transactionStarted = false;
            return res.status(404).json({ error: 'Order Not Found' });
        }
        if (rows[0].order_status === 'cancelled') {
            await conn.rollback();
            transactionStarted = false;
            return res.status(409).json({ error: 'Pesanan yang dibatalkan tidak dapat diubah.' });
        }
        if (order_status === 'completed' && rows[0].payment_status !== 'paid') {
            await conn.rollback();
            transactionStarted = false;
            return res.status(409).json({ error: 'Pesanan belum lunas dan tidak dapat diselesaikan.' });
        }
        await orderModel.updateOrderStatus(conn, orderId, order_status);
        await conn.commit();
        transactionStarted = false;
        return res.status(200).json({ message: 'Order status updated successfully' });
    } catch (error) {
        if (transactionStarted) await conn.rollback();
        logger.error(`Error updating order status for ID ${orderId}: ${error.message}`);
        return res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        conn.release();
    }
};

export const updatePaymentStatus = async (req, res) => {
    const orderId = req.params.id;
    const requestedStatus = String(req.body?.payment_status || '').toLowerCase();
    if (requestedStatus !== 'paid') return res.status(400).json({ error: 'Pembayaran hanya dapat dikonfirmasi menjadi lunas.' });
    const conn = await db.getConnection();
    let transactionStarted = false;
    try {
        await conn.beginTransaction();
        transactionStarted = true;
        const [rows] = await conn.execute('SELECT payment_method, payment_status, order_status FROM orders WHERE id = ? FOR UPDATE', [orderId]);
        if (!rows.length) {
            await conn.rollback();
            transactionStarted = false;
            return res.status(404).json({ error: 'Order Not Found' });
        }
        const order = rows[0];
        if (order.order_status === 'cancelled') {
            await conn.rollback();
            transactionStarted = false;
            return res.status(409).json({ error: 'Pesanan yang dibatalkan tidak dapat dikonfirmasi pembayarannya.' });
        }
        if (order.payment_status === 'paid') {
            await conn.commit();
            transactionStarted = false;
            return res.status(200).json({ message: 'Pembayaran sudah lunas.', payment_status: 'paid' });
        }
        if (order.payment_method === 'qris') {
            await conn.rollback();
            transactionStarted = false;
            return res.status(409).json({ error: 'Pembayaran QRIS hanya dikonfirmasi oleh payment gateway.' });
        }
        await orderModel.updatePaymentStatus(conn, orderId, 'paid');
        await conn.commit();
        transactionStarted = false;
        return res.status(200).json({ message: 'Pembayaran berhasil dikonfirmasi.', payment_status: 'paid' });
    } catch (error) {
        if (transactionStarted) await conn.rollback();
        logger.error(`Error updating payment status for ID ${orderId}: ${error.message}`);
        return res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        conn.release();
    }
};

export const completeTransaction = async (req, res) => {
    const orderId = req.params.id;
    const conn = await db.getConnection();
    let transactionStarted = false;
    try {
        await conn.beginTransaction();
        transactionStarted = true;
        const [rows] = await conn.execute('SELECT payment_method, payment_status, order_status FROM orders WHERE id = ? FOR UPDATE', [orderId]);
        if (!rows.length) {
            await conn.rollback();
            transactionStarted = false;
            return res.status(404).json({ error: 'Order Not Found' });
        }
        const order = rows[0];
        if (order.order_status === 'cancelled') {
            await conn.rollback();
            transactionStarted = false;
            return res.status(409).json({ error: 'Pesanan dibatalkan dan tidak dapat dibayar.' });
        }
        if (order.payment_status === 'paid') {
            await conn.commit();
            transactionStarted = false;
            return res.status(200).json({ message: 'Pembayaran sudah lunas.', payment_status: 'paid' });
        }
        if (order.payment_method !== 'cash') {
            await conn.rollback();
            transactionStarted = false;
            return res.status(409).json({ error: 'Pembayaran non-tunai hanya dapat dikonfirmasi oleh payment gateway.', payment_status: 'pending' });
        }
        await orderModel.updatePaymentStatus(conn, orderId, 'paid');
        await conn.commit();
        transactionStarted = false;
        return res.status(200).json({ message: 'Transaction completed successfully', payment_status: 'paid' });
    } catch (error) {
        if (transactionStarted) await conn.rollback();
        logger.error(`Error completing transaction for ID ${orderId}: ${error.message}`);
        return res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        conn.release();
    }
};

export const getOrderStatus = async (req, res) => {
    const orderId = req.params.id;
    const conn = await db.getConnection();
    logger.debug('Database connection established');
    try {
        const statusInfo = await orderModel.getOrderStatus(conn, orderId);
        if (statusInfo === null) {
            logger.warn(`Order not found for status fetch with ID: ${orderId}`);
            return res.status(404).json({ error: 'Order Not Found' });
        }
        logger.debug(`Order status fetched for ID: ${orderId}`);
        res.status(200).json({
            order_status: statusInfo.order_status,
            payment_status: statusInfo.payment_status
        });
    } catch (error) {
        logger.error(`Error fetching order status for ID ${orderId}: ${error.message}`);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
        logger.debug('Database connection released');
    }
};

export const checkPaymentStatus = async (req, res) => {
    const orderId = req.params.id;
    const conn = await db.getConnection();
    try {
        const [rows] = await conn.execute(
            `SELECT id, midtrans_order_id, sumopod_payment_id, payment_method,
                    payment_status, order_status
             FROM orders WHERE id = ?`,
            [orderId]
        );
        if (!rows.length) return res.status(404).json({ error: 'Order Not Found' });

        let order = rows[0];
        const canCancelQris = String(order.payment_method).toLowerCase() === 'qris'
            && String(order.payment_status).toLowerCase() === 'pending'
            && String(order.order_status).toLowerCase() === 'pending';

        if (String(order.order_status).toLowerCase() === 'cancelled') {
            return res.json({ payment_status: order.payment_status || 'pending', order_status: 'cancelled', qris_cancel_supported: false });
        }
        if (String(order.payment_status).toLowerCase() === 'paid') {
            return res.json({ payment_status: 'paid', order_status: order.order_status, qris_cancel_supported: false });
        }

        let confirmed = false;
        if (order.sumopod_payment_id) {
            try {
                const spStatus = await checkSumopodPaymentStatus(order.sumopod_payment_id);
                const statusStr = String(spStatus?.status || '').toUpperCase();
                logger.info(`SumoPod status for ${order.sumopod_payment_id}: ${statusStr}`);
                confirmed = ['SUCCESS', 'PAID', 'SETTLED', 'COMPLETED'].includes(statusStr);
            } catch (err) {
                logger.warn(`Could not check SumoPod status: ${err.message}`);
            }
        } else if (order.midtrans_order_id && !String(order.midtrans_order_id).includes('-17')) {
            try {
                const mtStatus = await checkMidtransStatus(order.midtrans_order_id);
                logger.info(`Midtrans status for ${order.midtrans_order_id}: ${mtStatus.transaction_status}`);
                confirmed = ['settlement', 'capture'].includes(String(mtStatus.transaction_status || '').toLowerCase())
                    && String(mtStatus.fraud_status || 'accept').toLowerCase() !== 'deny';
            } catch (err) {
                logger.warn(`Could not check Midtrans status: ${err.message}`);
            }
        }

        if (confirmed) {
            await notifyCashierAfterQrisPaid(conn, orderId, 'customer-payment-poll');
            const [updatedRows] = await conn.execute(
                'SELECT payment_status, order_status FROM orders WHERE id = ?',
                [orderId]
            );
            order = { ...order, ...(updatedRows[0] || {}) };
        }

        return res.json({
            payment_status: order.payment_status || 'pending',
            order_status: order.order_status,
            qris_cancel_supported: !confirmed && canCancelQris
        });
    } catch (error) {
        logger.error(`Error checking payment status for order ${orderId}: ${error.message}`);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
    }
};

export const checkMidtransPaymentStatus = checkPaymentStatus;

export const handleSumopodWebhook = async (req, res) => {
    try {
        const headers = req.headers;
        const body = req.body;
        logger.info('SumoPod webhook received.');

        const isValid = verifySumopodWebhook(headers, body);
        if (!isValid) {
            logger.warn('Invalid SumoPod webhook verification');
            return res.status(403).json({ error: 'Invalid webhook token / signature' });
        }

        const payloadData = body.data || body;
        const eventType = body.event_type || body.event || payloadData.event_type || payloadData.event || '';
        const orderIdRaw = payloadData.order_id || body.order_id || '';
        const paymentIdRaw = payloadData.payment_id || body.payment_id || '';
        const status = (payloadData.status || body.status || '').toUpperCase();

        logger.info(`SumoPod webhook event: ${eventType}, order: ${orderIdRaw}, payment_id: ${paymentIdRaw}, status: ${status}`);

        if (eventType === 'test' || eventType === 'ping' || (!orderIdRaw && !paymentIdRaw)) {
            logger.info('SumoPod test webhook ping acknowledged successfully');
            return res.status(200).json({ received: true, message: 'Test webhook acknowledged' });
        }

        const isSuccess =
            eventType === 'payment.completed' ||
            eventType === 'payment_completed' ||
            status === 'COMPLETED' ||
            status === 'PAID' ||
            status === 'SETTLED' ||
            status === 'SUCCESS';

        if (isSuccess) {
            let dbOrderId = null;
            const match = String(orderIdRaw).match(/order-(\d+)/);
            if (match) {
                dbOrderId = match[1];
            } else if (orderIdRaw && !isNaN(orderIdRaw)) {
                dbOrderId = orderIdRaw;
            }

            const conn = await db.getConnection();
            try {
                if (dbOrderId) {
                    await notifyCashierAfterQrisPaid(conn, dbOrderId, 'sumopod-webhook');
                    logger.info(`Payment confirmed via SumoPod webhook for order ID: ${dbOrderId}`);
                } else if (paymentIdRaw) {
                    const [matchedOrders] = await conn.execute('SELECT id FROM orders WHERE sumopod_payment_id = ? LIMIT 1', [paymentIdRaw]);
                    if (matchedOrders[0]) await notifyCashierAfterQrisPaid(conn, matchedOrders[0].id, 'sumopod-webhook');
                    logger.info(`Payment confirmed via SumoPod webhook for payment ID: ${paymentIdRaw}`);
                }
            } finally {
                conn.release();
            }
        }

        return res.status(200).json({ received: true });
    } catch (error) {
        logger.error(`Error handling SumoPod webhook: ${error.message}`);
        res.status(500).json({ error: 'Internal Server Error' });
    }
};

export const handleMidtransNotification = async (req, res) => {
    const { order_id, transaction_status, fraud_status, gross_amount, status_code, signature_key } = req.body;
    logger.info(`Midtrans notification received: order=${order_id} status=${transaction_status}`);

    const isValid = verifyMidtransSignature(order_id, status_code, gross_amount, signature_key);
    if (!isValid) {
        logger.warn(`Invalid Midtrans signature for order: ${order_id}`);
        return res.status(403).json({ error: 'Invalid signature' });
    }

    const dbOrderId = order_id.replace('order-', '');
    const conn = await db.getConnection();
    try {
        if (
            (transaction_status === 'settlement' || transaction_status === 'capture') &&
            fraud_status !== 'deny'
        ) {
            await notifyCashierAfterQrisPaid(conn, dbOrderId, 'midtrans-webhook');
            logger.info(`Payment confirmed via webhook for order ID: ${dbOrderId}`);
        }
        res.json({ status: 'ok' });
    } catch (error) {
        logger.error(`Error handling Midtrans notification: ${error.message}`);
        res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        if (conn) conn.release();
    }
};
