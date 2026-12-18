import baseLogger from '../utils/logger.js';

const logger = baseLogger.child({ context: 'OrderModel' });

export const getAllOrders = async (conn) => {
    logger.debug('Fetching all orders from the database');
    const sql = `
        SELECT 
            o.id AS order_id, 
            o.table_number, 
            o.customer_name, 
            o.location, 
            o.subtotal,
            o.discount_id,
            o.discount_name,
            o.discount_amount,
            o.admin_fee,
            o.total_amount, 
            o.payment_method, 
            o.payment_status, 
            o.order_status, 
            o.created_at,
            oi.id AS item_id, 
            oi.quantity, 
            oi.price_at_order, 
            oi.notes,
            p.name AS product_name,
            oiv.id AS variant_id,
            oiv.variant_name,
            oiv.variant_group_name,
            oiv.variant_price
        FROM orders o
        LEFT JOIN order_items oi ON o.id = oi.order_id
        LEFT JOIN products p ON oi.product_id = p.id
        LEFT JOIN order_item_variants oiv ON oi.id = oiv.order_item_id
        ORDER BY o.created_at DESC, oi.id ASC
    `;
    const [rows] = await conn.execute(sql);
    const ordersMap = new Map();

    for (const row of rows) {
        if (!ordersMap.has(row.order_id)) {
            ordersMap.set(row.order_id, {
                id: row.order_id,
                table_number: row.table_number,
                customer_name: row.customer_name,
                location: row.location,
                subtotal: row.subtotal || row.total_amount,
                discount_id: row.discount_id,
                discount_name: row.discount_name,
                discount_amount: parseFloat(row.discount_amount) || 0,
                admin_fee: parseFloat(row.admin_fee) || 0,
                total_amount: row.total_amount,
                payment_method: row.payment_method,
                payment_status: row.payment_status,
                order_status: row.order_status,
                created_at: row.created_at,
                items: [] 
            });
        }

        const order = ordersMap.get(row.order_id);

        if (row.item_id) {
            let item = order.items.find(i => i.id === row.item_id);

            if (!item) {
                item = {
                    id: row.item_id,
                    product_name: row.product_name,
                    quantity: row.quantity,
                    price_at_order: row.price_at_order,
                    notes: row.notes,
                    variants: [] 
                };
                order.items.push(item);
            }

            if (row.variant_id) {
                item.variants.push({
                    id: row.variant_id,
                    variant_name: row.variant_name,
                    variant_group_name: row.variant_group_name,
                    variant_price: row.variant_price
                });
            }
        }
    }

    const result = Array.from(ordersMap.values());
    logger.info(`Fetched ${result.length} orders`);
    return result;
}


export const getOrderNotificationChanges = async (conn, afterMs, afterId, untilMs, pageSize = 200) => {
    const [clockRows] = await conn.query("SELECT CAST(UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3)) * 1000 AS UNSIGNED) AS server_now_ms");
    const serverNowMs = Number(clockRows?.[0]?.server_now_ms || Date.now());
    const upperBoundMs = untilMs > 0 ? Math.min(untilMs, serverNowMs) : serverNowMs;
    const requestedAfterMs = Math.max(0, Number(afterMs) || 0);
    const safeAfterMs = requestedAfterMs > 0 ? Math.min(requestedAfterMs, serverNowMs) : serverNowMs;
    const safeAfterId = Math.max(0, Number(afterId) || 0);
    const safePageSize = Math.min(500, Math.max(1, Math.trunc(Number(pageSize)) || 200));
    const limitPlusOne = safePageSize + 1;

    const sql = `
        SELECT
            id,
            payment_method,
            payment_status,
            order_status,
            CAST(UNIX_TIMESTAMP(updated_at) * 1000 AS UNSIGNED) AS updated_at_ms
        FROM orders
        WHERE (
            updated_at > FROM_UNIXTIME(? / 1000)
            OR (updated_at = FROM_UNIXTIME(? / 1000) AND id > ?)
        )
          AND updated_at <= FROM_UNIXTIME(? / 1000)
          AND order_status IN ('pending', 'processing')
          AND (COALESCE(payment_method, 'cash') <> 'qris' OR payment_status = 'paid')
        ORDER BY updated_at ASC, id ASC
        LIMIT ${limitPlusOne}
    `;
    const [rows] = await conn.execute(sql, [safeAfterMs, safeAfterMs, safeAfterId, upperBoundMs]);
    const hasMore = rows.length > safePageSize;
    const pageRows = hasMore ? rows.slice(0, safePageSize) : rows;
    let nextAfterMs = upperBoundMs;
    let nextAfterId = 0;

    if (hasMore && pageRows.length) {
        const lastRow = pageRows[pageRows.length - 1];
        nextAfterMs = Number(lastRow.updated_at_ms);
        nextAfterId = Number(lastRow.id);
    }

    return {
        orders: pageRows.map(row => ({
            id: row.id,
            payment_method: row.payment_method,
            payment_status: row.payment_status,
            order_status: row.order_status,
            updated_at_ms: Number(row.updated_at_ms)
        })),
        until_ms: upperBoundMs,
        next_after_ms: nextAfterMs,
        next_after_id: nextAfterId,
        has_more: hasMore
    };
};

export const getOrderByIdempotencyKey = async (conn, idempotencyKey) => {
    const [rows] = await conn.execute(
        'SELECT id, request_hash, subtotal, discount_amount, admin_fee, total_amount, qris_image, payment_link_url FROM orders WHERE idempotency_key = ? LIMIT 1',
        [idempotencyKey]
    );
    return rows[0] || null;
};

export const getOrderById = async (conn, orderId) => {
    logger.debug(`Fetching order with ID: ${orderId}`);
    const sql = `
        SELECT 
            o.id AS order_id, 
            o.table_number, 
            o.customer_name, 
            o.location, 
            o.subtotal,
            o.discount_id,
            o.discount_name,
            o.discount_amount,
            o.admin_fee,
            o.total_amount, 
            o.payment_method, 
            o.payment_status, 
            o.order_status, 
            o.sumopod_payment_id,
            o.midtrans_order_id,
            o.qris_image,
            o.payment_link_url,
            o.created_at,
            oi.id AS item_id, 
            oi.quantity, 
            oi.price_at_order, 
            oi.notes,
            p.name AS product_name,
            oiv.id AS variant_id,
            oiv.variant_name,
            oiv.variant_group_name,
            oiv.variant_price
        FROM orders o
        LEFT JOIN order_items oi ON o.id = oi.order_id
        LEFT JOIN products p ON oi.product_id = p.id
        LEFT JOIN order_item_variants oiv ON oi.id = oiv.order_item_id
        WHERE o.id = ?
    `;
    const [rows] = await conn.execute(sql, [orderId]);
    const ordersMap = new Map();

    for (const row of rows) {
        if (!ordersMap.has(row.order_id)) {
            ordersMap.set(row.order_id, {
                id: row.order_id,
                table_number: row.table_number,
                customer_name: row.customer_name,
                location: row.location,
                subtotal: row.subtotal || row.total_amount,
                discount_id: row.discount_id,
                discount_name: row.discount_name,
                discount_amount: parseFloat(row.discount_amount) || 0,
                admin_fee: parseFloat(row.admin_fee) || 0,
                total_amount: row.total_amount,
                payment_method: row.payment_method,
                payment_status: row.payment_status,
                order_status: row.order_status,
                qris_cancel_supported: String(row.payment_method).toLowerCase() === 'qris'
                    && String(row.payment_status).toLowerCase() === 'pending'
                    && String(row.order_status).toLowerCase() === 'pending',
                qris_image: row.qris_image,
                payment_link_url: row.payment_link_url,
                created_at: row.created_at,
                items: [] 
            });
        }

        const order = ordersMap.get(row.order_id);

        if (row.item_id) {
            let item = order.items.find(i => i.id === row.item_id);

            if (!item) {
                item = {
                    id: row.item_id,
                    product_name: row.product_name,
                    quantity: row.quantity,
                    price_at_order: row.price_at_order,
                    notes: row.notes,
                    variants: [] 
                };
                order.items.push(item);
            }

            if (row.variant_id) {
                item.variants.push({
                    id: row.variant_id,
                    variant_name: row.variant_name,
                    variant_group_name: row.variant_group_name,
                    variant_price: row.variant_price
                });
            }
        }
    }
    const result = Array.from(ordersMap.values());
    logger.info(`Order detail query completed. Found: ${result.length > 0}`);
    return result;
}

export const createOrder = async (conn, orderData, idempotencyKey, requestHash) => {
    const sql = `
        INSERT INTO orders (
            table_number, customer_name, location,
            subtotal, discount_id, discount_name, discount_amount, admin_fee, total_amount,
            payment_method, payment_status, order_status, idempotency_key, request_hash
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    const subtotal = orderData.subtotal !== undefined && orderData.subtotal !== null ? orderData.subtotal : (orderData.total_amount || 0);
    const [result] = await conn.execute(sql, [
        orderData.table_number ?? '',
        orderData.customer_name ?? 'Pelanggan',
        orderData.location ?? 'dine-in',
        subtotal,
        orderData.discount_id || null,
        orderData.discount_name || null,
        Number(orderData.discount_amount) || 0,
        Number(orderData.admin_fee) || 0,
        Number(orderData.total_amount) || 0,
        orderData.payment_method ?? 'cash',
        orderData.payment_status || 'pending',
        orderData.order_status || 'pending',
        idempotencyKey,
        requestHash
    ]);
    logger.info(`Order created with ID: ${result.insertId}`);
    return result.insertId;
};

export const updateOrder = async (conn, orderId, orderData) => {
    logger.debug(`Updating customer/table/status fields for order ID: ${orderId}`);
    const sql = `
        UPDATE orders
        SET customer_name = COALESCE(?, customer_name),
            table_number = COALESCE(?, table_number),
            order_status = COALESCE(?, order_status),
            updated_at = CURRENT_TIMESTAMP(3)
        WHERE id = ?
    `;
    const [result] = await conn.execute(sql, [
        orderData.customer_name ?? null,
        orderData.table_number ?? null,
        orderData.order_status ?? null,
        orderId
    ]);
    if (result.affectedRows === 0) {
        const [rows] = await conn.execute('SELECT id FROM orders WHERE id = ?', [orderId]);
        if (!rows.length) {
            logger.warn(`No order found to update with ID: ${orderId}`);
            return false;
        }
    }
    logger.info(`Order with ID: ${orderId} updated successfully`);
    return true;
}

export const deleteOrder = async (conn, orderId) => {
    logger.debug(`Deleting order with ID: ${orderId}`);
    const sql = 'DELETE FROM orders WHERE id = ?';
    const [result] = await conn.execute(sql, [orderId]);
    if (result.affectedRows === 0) {
        logger.warn(`No order found to delete with ID: ${orderId}`);
        return false;
    }
    logger.info(`Order with ID: ${orderId} deleted successfully`);
    return true;
}

export const updateOrderStatus = async (conn, orderId, status) => {
    logger.debug(`Updating order status for ID: ${orderId} to status: ${status}`);
    const sql = 'UPDATE orders SET order_status = ? WHERE id = ?';
    const [result] = await conn.execute(sql, [status, orderId]);
    if (result.affectedRows === 0) {
        logger.warn(`No order found to update status with ID: ${orderId}`);
        return false;
    }
    logger.info(`Order status for ID: ${orderId} updated to ${status}`);
    return true;
}

export const updatePaymentStatus = async (conn, orderId, status) => {
    logger.debug(`Updating payment status for ID: ${orderId} to status: ${status}`);
    const sql = `UPDATE orders
                 SET payment_status = ?, updated_at = CURRENT_TIMESTAMP(3)
                 WHERE id = ?
                   AND order_status <> 'cancelled'
                   AND payment_status <> ?`;
    const [result] = await conn.execute(sql, [status, orderId, status]);
    if (result.affectedRows === 0) {
        logger.warn(`Payment status unchanged or order unavailable for ID: ${orderId}`);
        return false;
    }
    logger.info(`Payment status for ID: ${orderId} updated to ${status}`);
    return true;
}

export const saveMidtransInfo = async (conn, orderId, midtransOrderId, midtransTransactionId, qrisImage, adminFee = null, totalAmount = null) => {
    logger.debug(`Saving Midtrans info for order ID: ${orderId}`);
    if (adminFee !== null && totalAmount !== null) {
        const sql = 'UPDATE orders SET midtrans_order_id = ?, midtrans_transaction_id = ?, qris_image = ?, admin_fee = ?, total_amount = ? WHERE id = ?';
        await conn.execute(sql, [midtransOrderId, midtransTransactionId || null, qrisImage || null, Number(adminFee) || 0, Number(totalAmount) || 0, orderId]);
    } else {
        const sql = 'UPDATE orders SET midtrans_order_id = ?, midtrans_transaction_id = ?, qris_image = ? WHERE id = ?';
        await conn.execute(sql, [midtransOrderId, midtransTransactionId || null, qrisImage || null, orderId]);
    }
    logger.info(`Midtrans info saved for order ID: ${orderId}`);
};

export const saveSumopodInfo = async (conn, orderId, sumopodPaymentId, qrisImage, paymentLinkUrl, adminFee = null, totalAmount = null) => {
    logger.debug(`Saving SumoPod payment info for order ID: ${orderId}`);
    // Also save sumopodPaymentId into midtrans_order_id as fallback so legacy queries still work
    if (adminFee !== null && totalAmount !== null) {
        const sql = 'UPDATE orders SET sumopod_payment_id = ?, midtrans_order_id = ?, qris_image = ?, payment_link_url = ?, admin_fee = ?, total_amount = ? WHERE id = ?';
        await conn.execute(sql, [sumopodPaymentId || null, sumopodPaymentId || null, qrisImage || null, paymentLinkUrl || null, Number(adminFee) || 0, Number(totalAmount) || 0, orderId]);
    } else {
        const sql = 'UPDATE orders SET sumopod_payment_id = ?, midtrans_order_id = ?, qris_image = ?, payment_link_url = ? WHERE id = ?';
        await conn.execute(sql, [sumopodPaymentId || null, sumopodPaymentId || null, qrisImage || null, paymentLinkUrl || null, orderId]);
    }
    logger.info(`SumoPod payment info saved for order ID: ${orderId}`);
};

export const getOrderStatus = async (conn, orderId) => {
    logger.debug(`Fetching order status for ID: ${orderId}`);
    const sql = 'SELECT order_status, payment_status FROM orders WHERE id = ?';
    const [result] = await conn.execute(sql, [orderId]);
    if (result.length === 0) {
        logger.warn(`No order found with ID: ${orderId}`);
        return null;
    }
    logger.info(`Order status for ID: ${orderId} is ${result[0].order_status}, payment status is ${result[0].payment_status}`);
    return result[0];
}