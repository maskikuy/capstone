import mysql from 'mysql2/promise';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { createUser } from './src/models/userModel.js';

dotenv.config();

const setupDatabase = async () => {
    try {
        console.log('Connecting to MySQL server...');
        const connection = await mysql.createConnection({
            host: process.env.DB_HOST || 'localhost',
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || '',
            port: process.env.DB_PORT || 3306,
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
            sql = sql.replace(/CREATE DATABASE `?wow_db`?;/gi, 'CREATE DATABASE IF NOT EXISTS `wow_db`;');
            sql = sql.replace(/CREATE DATABASE wow_db;/gi, 'CREATE DATABASE IF NOT EXISTS `wow_db`;');
            sql = sql.replace(/CREATE TABLE /gi, 'CREATE TABLE IF NOT EXISTS ');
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
            const [reservedUsername] = await connection.query('SELECT id, role FROM users WHERE LOWER(username) = LOWER(?) LIMIT 1', ['Super Admin']);
            if (reservedUsername.length > 0) {
                throw new Error('Username Super Admin sudah digunakan oleh akun non-admin. Periksa data pengguna terlebih dahulu.');
            }
            const hashedPassword = await bcrypt.hash('123', 10);
            const userId = await createUser(connection, {
                username: 'Super Admin',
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
