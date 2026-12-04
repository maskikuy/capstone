import baseLogger from '../utils/logger.js';

const logger = baseLogger.child({ context: 'DiscountModel' });

const normalizeActiveFlag = (value, fallback = 1) => {
    if (value === true) return 1;
    if (value === false || value == null) return value == null ? fallback : 0;
    if (typeof value === 'number') return Number.isFinite(value) && value !== 0 ? 1 : 0;
    if (Buffer.isBuffer(value)) return value.some(byte => Number(byte) !== 0) ? 1 : 0;
    if (Array.isArray(value)) return value.some(item => Number(item) !== 0) ? 1 : 0;
    if (value && typeof value === 'object') {
        if (value.type === 'Buffer' && Array.isArray(value.data)) return value.data.some(byte => Number(byte) !== 0) ? 1 : 0;
        if (Array.isArray(value.data)) return value.data.some(item => Number(item) !== 0) ? 1 : 0;
        if (typeof value.value !== 'undefined') return normalizeActiveFlag(value.value, fallback);
        return 1;
    }

    const normalized = String(value).trim().toLowerCase();
    if (['', '0', '0.0', 'false', 'no', 'n', 'tidak', 'nonaktif', 'non-aktif', 'inactive', 'off', 'disabled', 'null', 'undefined'].includes(normalized)) return 0;
    if (['1', 'true', 'yes', 'y', 'aktif', 'active', 'on', 'enabled'].includes(normalized)) return 1;
    const numeric = Number(normalized);
    if (Number.isFinite(numeric)) return numeric !== 0 ? 1 : 0;
    return normalized ? 1 : fallback;
};

export const ensureDiscountsTable = async (conn) => {
    await conn.query(`CREATE TABLE IF NOT EXISTS discounts (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        type ENUM('percentage', 'fixed') NOT NULL DEFAULT 'percentage',
        value DECIMAL(18,2) NOT NULL DEFAULT 0.00,
        min_order DECIMAL(18,2) NOT NULL DEFAULT 0.00,
        max_discount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB;`);
};

export const getAllDiscounts = async (conn, activeOnly = false) => {
    logger.debug(`Fetching discounts from database (activeOnly: ${activeOnly})`);
    let rows;
    try {
        [rows] = await conn.query('SELECT * FROM discounts ORDER BY created_at DESC');
    } catch (err) {
        if (err.code === 'ER_NO_SUCH_TABLE' || err.message?.includes("doesn't exist")) {
            logger.warn('Discounts table does not exist, creating it now...');
            await ensureDiscountsTable(conn);
            [rows] = await conn.query('SELECT * FROM discounts ORDER BY created_at DESC');
        } else {
            throw err;
        }
    }

    const normalizedRows = rows.map(row => ({
        ...row,
        is_active: normalizeActiveFlag(row.is_active, 0)
    }));
    const result = activeOnly ? normalizedRows.filter(row => row.is_active === 1) : normalizedRows;
    logger.info(`Fetched ${result.length} discounts (activeOnly: ${activeOnly})`);
    return result;
};

export const getDiscountById = async (conn, id) => {
    logger.debug(`Fetching discount with ID: ${id}`);
    const sql = 'SELECT * FROM discounts WHERE id = ?';
    const [rows] = await conn.execute(sql, [id]);
    if (rows.length === 0) {
        logger.warn(`No discount found with ID: ${id}`);
        return null;
    }
    return rows[0];
};

export const createDiscount = async (conn, data) => {
    logger.debug(`Creating discount with data: ${JSON.stringify(data)}`);
    await ensureDiscountsTable(conn);
    const sql = `
        INSERT INTO discounts (name, type, value, min_order, max_discount, is_active)
        VALUES (?, ?, ?, ?, ?, ?)
    `;
    const [result] = await conn.execute(sql, [
        data.name,
        data.type || 'percentage',
        parseFloat(data.value) || 0,
        parseFloat(data.min_order) || 0,
        parseFloat(data.max_discount) || 0,
        normalizeActiveFlag(data.is_active, 1)
    ]);
    logger.info(`Discount created with ID: ${result.insertId}`);
    return result.insertId;
};

export const updateDiscount = async (conn, id, data) => {
    logger.debug(`Updating discount with ID: ${id} with data: ${JSON.stringify(data)}`);
    const sql = `
        UPDATE discounts
        SET name = ?, type = ?, value = ?, min_order = ?, max_discount = ?, is_active = ?
        WHERE id = ?
    `;
    const [result] = await conn.execute(sql, [
        data.name,
        data.type || 'percentage',
        parseFloat(data.value) || 0,
        parseFloat(data.min_order) || 0,
        parseFloat(data.max_discount) || 0,
        normalizeActiveFlag(data.is_active, 1),
        id
    ]);
    if (result.affectedRows === 0) {
        logger.warn(`No discount found to update with ID: ${id}`);
        return false;
    }
    logger.info(`Discount with ID: ${id} updated successfully`);
    return true;
};

export const toggleDiscountActive = async (conn, id) => {
    logger.debug(`Toggling active status for discount ID: ${id}`);
    const [rows] = await conn.execute('SELECT is_active FROM discounts WHERE id = ?', [id]);
    if (rows.length === 0) {
        logger.warn(`No discount found to toggle with ID: ${id}`);
        return false;
    }
    const nextStatus = normalizeActiveFlag(rows[0].is_active, 0) === 1 ? 0 : 1;
    const [result] = await conn.execute('UPDATE discounts SET is_active = ? WHERE id = ?', [nextStatus, id]);
    if (result.affectedRows === 0) return false;
    logger.info(`Discount with ID: ${id} active status changed to ${nextStatus}`);
    return true;
};

export const deleteDiscount = async (conn, id) => {
    logger.debug(`Deleting discount with ID: ${id}`);
    const sql = 'DELETE FROM discounts WHERE id = ?';
    const [result] = await conn.execute(sql, [id]);
    if (result.affectedRows === 0) {
        logger.warn(`No discount found to delete with ID: ${id}`);
        return false;
    }
    logger.info(`Discount with ID: ${id} deleted successfully`);
    return true;
};

