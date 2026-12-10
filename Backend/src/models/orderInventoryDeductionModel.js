export const saveOrderItemDeductions = async (conn, orderItemId, deductions = []) => {
    const rows = (Array.isArray(deductions) ? deductions : []).filter(item => (
        Number(item.inventory_id) > 0 && Number(item.quantity_deducted) > 0
    ));

    if (rows.length === 0) {
        await conn.execute(
            `INSERT INTO order_inventory_deductions
             (order_item_id, inventory_id, quantity_deducted, real_stock_deducted)
             VALUES (?, NULL, 0, 0)`,
            [orderItemId]
        );
        return true;
    }

    for (const row of rows) {
        await conn.execute(
            `INSERT INTO order_inventory_deductions
             (order_item_id, inventory_id, quantity_deducted, real_stock_deducted)
             VALUES (?, ?, ?, ?)`,
            [
                orderItemId,
                Number(row.inventory_id),
                Number(row.quantity_deducted),
                Math.max(0, Number(row.real_stock_deducted) || 0)
            ]
        );
    }

    return true;
};

export const getOrderItemDeductions = async (conn, orderItemId) => {
    const [rows] = await conn.execute(
        `SELECT inventory_id, quantity_deducted, real_stock_deducted
         FROM order_inventory_deductions
         WHERE order_item_id = ?
         FOR UPDATE`,
        [orderItemId]
    );
    return rows;
};
