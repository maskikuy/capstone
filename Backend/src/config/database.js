import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

export const getDbSslConfig = () => {
    const sslEnabled = String(process.env.DB_SSL || '').toLowerCase() === 'true';
    if (!sslEnabled) return undefined;

    const rejectUnauthorized = String(process.env.DB_SSL_REJECT_UNAUTHORIZED || 'true').toLowerCase() !== 'false';
    const sslConfig = { rejectUnauthorized };

    if (process.env.DB_SSL_CA) {
        const caPath = path.resolve(process.env.DB_SSL_CA);
        const localFallbackCaPath = path.resolve(__dirname, '../../certs', path.basename(process.env.DB_SSL_CA));
        if (fs.existsSync(caPath)) {
            sslConfig.ca = fs.readFileSync(caPath, 'utf8');
        } else if (fs.existsSync(localFallbackCaPath)) {
            sslConfig.ca = fs.readFileSync(localFallbackCaPath, 'utf8');
        }
    } else if (process.env.DB_SSL_CA_CERT) {
        sslConfig.ca = process.env.DB_SSL_CA_CERT.replace(/\\n/g, '\n');
    }

    return sslConfig;
};

export const db = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'wow_db',
    port: Number(process.env.DB_PORT || 3306),
    ssl: getDbSslConfig(),
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

export default db;
