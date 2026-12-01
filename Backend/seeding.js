import db from './src/config/database.js';
import bcrypt from 'bcryptjs';
import { createUser } from './src/models/userModel.js';

const seedDatabase = async () => {
    let conn;
    try {
        conn = await db.getConnection();
        const [admins] = await conn.execute("SELECT id, username FROM users WHERE role = 'admin' LIMIT 1");
        if (admins.length > 0) {
            console.log(`Super Admin already exists with ID ${admins[0].id}. No new admin account was created.`);
            return;
        }

        const [reservedUsername] = await conn.execute('SELECT id, role FROM users WHERE LOWER(username) = LOWER(?) LIMIT 1', ['Super Admin']);
        if (reservedUsername.length > 0) {
            console.error('Username Super Admin sudah digunakan oleh akun non-admin. Periksa data pengguna sebelum menjalankan seed.');
            return;
        }

        const hashedPassword = await bcrypt.hash('123', 10);
        const userId = await createUser(conn, {
            username: 'Super Admin',
            password: hashedPassword,
            role: 'admin'
        });
        console.log(`Super Admin created successfully with ID ${userId}.`);
    } catch (error) {
        if (error?.code === 'ER_DUP_ENTRY' || error?.errno === 1062) {
            console.error('Akun administrator utama sudah ada. Tidak ada akun admin baru yang dibuat.');
        } else {
            console.error('Error seeding database:', error);
        }
    } finally {
        if (conn) conn.release();
    }
};

seedDatabase();
