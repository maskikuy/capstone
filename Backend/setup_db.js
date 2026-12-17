import mysql from 'mysql2/promise';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { createUser } from './src/models/userModel.js';
import { getDbSslConfig } from './src/config/database.js';

dotenv.config();

const setupDatabase = async () => {
    try {
        console.log('Connecting to MySQL server...');
        const connection = await mysql.createConnection({
            host: process.env.DB_HOST || 'localhost',
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || '',
            port: Number(process.env.DB_PORT || 3306),
            ssl: getDbSslConfig(),
            multipleStatements: true
        });

        const dbName = process.env.DB_NAME || 'wow_db';
        console.log(`Creating database ${dbName} if not exists...`);
        await connection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\`;`);
        await connection.query(`USE \`${dbName}\`;`);

        console.log('Reading wow_db.sql file...');
        const sqlPath = path.resolve('wow_db.sql');
        if (fs.existsSync(sqlPath)) {
            let sql = fs.readFileSync(sqlPath, 'utf8');
            sql = sql.replace(/CREATE DATABASE\s+(?:IF NOT EXISTS\s+)?`?wow_db`?;/gi, '');
            sql = sql.replace(/USE\s+`?wow_db`?;/gi, '');
            sql = sql.replace(/CREATE TABLE\s+(?!IF NOT EXISTS)/gi, 'CREATE TABLE IF NOT EXISTS ');
            sql = sql.replace(/INSERT INTO\s+inventories/gi, 'INSERT IGNORE INTO inventories');
            console.log('Executing wow_db.sql schema and seed data...');
            await connection.query(sql);
            console.log('Database schema & initial data created successfully.');
        } else {
            console.warn('wow_db.sql file not found.');
        }

        const [adminRows] = await connection.query("SELECT id, username FROM users WHERE role = 'admin' ORDER BY id");
        if (adminRows.length > 1) {
            throw new Error('Ditemukan lebih dari satu akun admin. Sisakan satu akun Super Admin sebelum melanjutkan setup.');
        }

        const [guardColumns] = await connection.query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'admin_singleton_guard'");
        if (guardColumns.length === 0) {
            await connection.query("ALTER TABLE users ADD COLUMN admin_singleton_guard TINYINT GENERATED ALWAYS AS (CASE WHEN role = 'admin' THEN 1 ELSE NULL END) STORED");
        }

        const [guardIndexes] = await connection.query("SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = 'uq_users_single_admin'");
        if (guardIndexes.length === 0) {
            await connection.query('CREATE UNIQUE INDEX uq_users_single_admin ON users (admin_singleton_guard)');
        }

        const [admins] = await connection.query("SELECT id, username FROM users WHERE role = 'admin' LIMIT 1");
        if (admins.length > 0) {
            console.log(`Super Admin sudah tersedia dengan ID ${admins[0].id}. Akun baru tidak dibuat.`);
        } else {
            const initialAdminUsername = process.env.INITIAL_ADMIN_USERNAME || 'Super Admin';
            const initialAdminPassword = process.env.INITIAL_ADMIN_PASSWORD || '123';
            const [reservedUsername] = await connection.query('SELECT id, role FROM users WHERE LOWER(username) = LOWER(?) LIMIT 1', [initialAdminUsername]);
            if (reservedUsername.length > 0) {
                throw new Error(`Username ${initialAdminUsername} sudah digunakan oleh akun non-admin. Periksa data pengguna terlebih dahulu.`);
            }
            const hashedPassword = await bcrypt.hash(initialAdminPassword, 10);
            const userId = await createUser(connection, {
                username: initialAdminUsername,
                password: hashedPassword,
                role: 'admin'
            });
            console.log(`Super Admin berhasil dibuat dengan ID ${userId}.`);
        }

        await connection.end();
        console.log('Database setup finished successfully!');
    } catch (error) {
        console.error('Error during database setup:', error);
        process.exit(1);
    }
};

setupDatabase();
