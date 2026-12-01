import baseLogger from '../utils/logger.js';

const logger = baseLogger.child({ context: 'UserModel' });

export const getAllUsers = async (conn) => {
    const [result] = await conn.execute('SELECT id, username, role, created_at FROM users ORDER BY id ASC');
    logger.info(`Fetched ${result.length} users`);
    return result;
};

export const getUserById = async (conn, userId) => {
    const [result] = await conn.execute('SELECT id, username, role, created_at FROM users WHERE id = ?', [userId]);
    return result.length ? result[0] : null;
};

export const createUser = async (conn, userData) => {
    const sql = 'INSERT INTO users (username, password, role) VALUES (?, ?, ?)';
    const [result] = await conn.execute(sql, [userData.username, userData.password, userData.role]);
    logger.info(`User created with ID: ${result.insertId}`);
    return result.insertId;
};

export const updateUser = async (conn, userId, userData) => {
    if (Object.prototype.hasOwnProperty.call(userData, 'password') && userData.password) {
        const sql = 'UPDATE users SET username = ?, password = ?, role = ? WHERE id = ?';
        const [result] = await conn.execute(sql, [userData.username, userData.password, userData.role, userId]);
        return result.affectedRows > 0;
    }

    const sql = 'UPDATE users SET username = ?, role = ? WHERE id = ?';
    const [result] = await conn.execute(sql, [userData.username, userData.role, userId]);
    return result.affectedRows > 0;
};

export const deleteUser = async (conn, userId) => {
    const [result] = await conn.execute('DELETE FROM users WHERE id = ?', [userId]);
    return result.affectedRows > 0;
};
