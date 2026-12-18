import db from '../config/database.js';
import baseLogger from './logger.js';

const logger = baseLogger.child({ module: 'InitDB' });

const safeQuery = async (conn, sql, params = []) => {
    try {
        return await conn.query(sql, params);
    } catch (err) {
        if (
            err.code === 'ER_DUP_FIELDNAME' ||
            err.errno === 1060 ||
            err.code === 'ER_FK_DUP_NAME' ||
            err.errno === 1826 ||
            err.code === 'ER_CANT_DROP_FIELD_OR_KEY' ||
            err.errno === 1091 ||
            err.message?.includes('Duplicate column') ||
            err.message?.includes('already exists')
        ) {
            logger.warn(`Notice during DB init: ${err.message}`);
            return null;
        }
        logger.error(`Error during DB init query: ${err.message}`);
        return null;
    }
};

export const ensureInventoryTable = async () => {
    const createSql = `CREATE TABLE IF NOT EXISTS inventories (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        image_url VARCHAR(255) DEFAULT NULL,
        category_id INT DEFAULT NULL,
        selling_price DECIMAL(18,2) DEFAULT 0,
        initial_cost DECIMAL(18,2) DEFAULT 0,
        price_type ENUM('retail','grosir','bahan_baku') DEFAULT 'bahan_baku',
        retail_price_per_unit DECIMAL(18,2) DEFAULT 0,
        grosir_price_per_unit DECIMAL(18,2) DEFAULT 0,
        grosir_min_qty BIGINT UNSIGNED DEFAULT 0,
        stock_available DECIMAL(18,3) DEFAULT 0,
        stock_unit ENUM('gram','pcs') DEFAULT 'pcs',
        low_stock_threshold DECIMAL(18,3) DEFAULT 0,
        warehouse_stock DECIMAL(18,3) DEFAULT 0,
        real_stock DECIMAL(18,3) DEFAULT 0,
        is_available BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
    );`;

    const conn = await db.getConnection();
    try {
        await safeQuery(conn, "ALTER TABLE categories ADD COLUMN type ENUM('menu','inventory') NOT NULL DEFAULT 'menu'");
        await conn.query(createSql);
        await safeQuery(conn, `UPDATE categories c
            SET c.type = 'inventory'
            WHERE EXISTS (SELECT 1 FROM inventories i WHERE i.category_id = c.id)
              AND NOT EXISTS (SELECT 1 FROM products p WHERE p.category_id = c.id)`);
        await safeQuery(conn, "ALTER TABLE inventories ADD COLUMN image_url VARCHAR(255) NULL");
        await conn.query("ALTER TABLE inventories MODIFY COLUMN price_type ENUM('retail','grosir','bahan_baku') DEFAULT 'bahan_baku'");
        await safeQuery(conn, "ALTER TABLE inventories MODIFY COLUMN selling_price DECIMAL(18,2) DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE inventories MODIFY COLUMN initial_cost DECIMAL(18,2) DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE inventories MODIFY COLUMN retail_price_per_unit DECIMAL(18,2) DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE inventories MODIFY COLUMN grosir_price_per_unit DECIMAL(18,2) DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE inventories MODIFY COLUMN grosir_min_qty BIGINT UNSIGNED DEFAULT 0");
        await safeQuery(conn, "ALTER TABLE inventories MODIFY COLUMN stock_available DECIMAL(18,3) DEFAULT 0.000");
        await safeQuery(conn, "ALTER TABLE inventories MODIFY COLUMN low_stock_threshold DECIMAL(18,3) DEFAULT 0.000");
        await safeQuery(conn, "ALTER TABLE inventories MODIFY COLUMN warehouse_stock DECIMAL(18,3) DEFAULT 0.000");
        await safeQuery(conn, "ALTER TABLE inventories MODIFY COLUMN real_stock DECIMAL(18,3) DEFAULT 0.000");
        logger.info('Ensured inventories table exists');

        await conn.query(`CREATE TABLE IF NOT EXISTS settings (
            setting_key VARCHAR(100) PRIMARY KEY,
            setting_value TEXT NOT NULL
        );`);
        logger.info('Ensured settings table exists');

        await conn.query(`INSERT IGNORE INTO settings (setting_key, setting_value) VALUES
            ('google_review_url', 'https://www.google.com/search?kgmid=%2Fg%2F11ss4k_t11&hl=id-ID&q=Billioncoffee&shem=epsdc%2Crimspwouoe&shndl=30&source=sh%2Fx%2Floc%2Fosrp%2Fm5%2F1&kgs=3794780af58c5109'),
            ('review_threshold', '4');`);
        logger.info('Seeded default settings');

        await conn.query(`CREATE TABLE IF NOT EXISTS feedbacks (
            id INT AUTO_INCREMENT PRIMARY KEY,
            order_id INT DEFAULT NULL,
            rating INT,
            comments TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_feedbacks_order_id (order_id),
            CONSTRAINT fk_feedbacks_orders FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL
        ) ENGINE=InnoDB;`);
        logger.info('Ensured feedbacks table exists');

        await safeQuery(conn, "ALTER TABLE products MODIFY COLUMN base_price DECIMAL(15,2) NOT NULL DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE products ADD COLUMN price_type ENUM('retail','grosir','bahan_baku') DEFAULT 'retail'");
        await safeQuery(conn, "ALTER TABLE products ADD COLUMN grosir_price_per_unit DECIMAL(15,2) DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE products MODIFY COLUMN grosir_price_per_unit DECIMAL(15,2) DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE product_variants MODIFY COLUMN extra_price DECIMAL(15,2) DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE product_variants ADD COLUMN selection_mode ENUM('single','multiple') NOT NULL DEFAULT 'multiple'");
        await safeQuery(conn, "ALTER TABLE product_variants ADD COLUMN group_name VARCHAR(100) NULL DEFAULT NULL");
        await safeQuery(conn, "ALTER TABLE order_item_variants ADD COLUMN variant_group_name VARCHAR(100) NULL DEFAULT NULL");
        await safeQuery(conn, "ALTER TABLE products ADD COLUMN grosir_min_qty INT DEFAULT 0");
        await safeQuery(conn, "ALTER TABLE products MODIFY COLUMN price_type ENUM('retail','grosir','bahan_baku') DEFAULT 'retail'");
        await safeQuery(conn, "ALTER TABLE products ADD COLUMN variant_selection_mode ENUM('single','multiple') NOT NULL DEFAULT 'multiple'");
        await safeQuery(conn, "ALTER TABLE products ADD COLUMN inventory_id INT NULL");

        // Pastikan relasi products.inventory_id -> inventories.id hanya dibuat sekali.
        // MySQL/MariaDB dapat menolak nama constraint yang sudah dipakai tabel lain.
        const [existingProductInventoryForeignKey] = await conn.query(`
            SELECT CONSTRAINT_NAME
            FROM information_schema.KEY_COLUMN_USAGE
            WHERE CONSTRAINT_SCHEMA = DATABASE()
              AND TABLE_NAME = 'products'
              AND COLUMN_NAME = 'inventory_id'
              AND REFERENCED_TABLE_NAME = 'inventories'
              AND REFERENCED_COLUMN_NAME = 'id'
            LIMIT 1
        `);

        if (!existingProductInventoryForeignKey.length) {
            const baseConstraintName = 'fk_products_inventory';
            let constraintName = baseConstraintName;
            let suffix = 1;

            while (true) {
                const [constraintNameRows] = await conn.query(`
                    SELECT CONSTRAINT_NAME
                    FROM information_schema.REFERENTIAL_CONSTRAINTS
                    WHERE CONSTRAINT_SCHEMA = DATABASE()
                      AND CONSTRAINT_NAME = ?
                    LIMIT 1
                `, [constraintName]);

                if (!constraintNameRows.length) break;
                constraintName = `${baseConstraintName}_${suffix++}`;
            }

            await conn.query(`
                ALTER TABLE products
                ADD CONSTRAINT \`${constraintName}\`
                FOREIGN KEY (inventory_id)
                REFERENCES inventories(id)
                ON DELETE CASCADE
            `);
        }

        // table_number is optional for QR-table customers; make legacy numeric columns string-safe.
        await safeQuery(conn, "ALTER TABLE orders MODIFY COLUMN table_number VARCHAR(10) NOT NULL DEFAULT ''");
        await safeQuery(conn, "ALTER TABLE orders MODIFY COLUMN total_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE orders ADD COLUMN midtrans_order_id VARCHAR(100) NULL");
        await safeQuery(conn, "ALTER TABLE orders ADD COLUMN midtrans_transaction_id VARCHAR(100) NULL");
        await safeQuery(conn, "ALTER TABLE orders ADD COLUMN qris_image LONGTEXT NULL");
        await safeQuery(conn, "ALTER TABLE orders ADD COLUMN sumopod_payment_id VARCHAR(100) NULL");
        await safeQuery(conn, "ALTER TABLE orders ADD COLUMN payment_link_url TEXT NULL");
        await safeQuery(conn, "ALTER TABLE products MODIFY COLUMN base_price DECIMAL(18,2) NOT NULL DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE products MODIFY COLUMN grosir_price_per_unit DECIMAL(18,2) DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE products MODIFY COLUMN grosir_min_qty BIGINT UNSIGNED DEFAULT 0");
        await safeQuery(conn, "ALTER TABLE product_variants MODIFY COLUMN extra_price DECIMAL(18,2) NOT NULL DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE inventories MODIFY COLUMN selling_price DECIMAL(18,2) DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE inventories MODIFY COLUMN initial_cost DECIMAL(18,2) DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE inventories MODIFY COLUMN retail_price_per_unit DECIMAL(18,2) DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE inventories MODIFY COLUMN grosir_price_per_unit DECIMAL(18,2) DEFAULT 0.00");

        await safeQuery(conn, "ALTER TABLE orders ADD COLUMN discount_id INT NULL");
        await safeQuery(conn, "ALTER TABLE orders ADD COLUMN discount_name VARCHAR(100) NULL");
        await safeQuery(conn, "ALTER TABLE orders ADD COLUMN discount_amount DECIMAL(18,2) DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE orders MODIFY COLUMN discount_amount DECIMAL(18,2) DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE orders ADD COLUMN subtotal DECIMAL(18,2) NULL");
        await safeQuery(conn, "ALTER TABLE orders MODIFY COLUMN subtotal DECIMAL(18,2) NULL");
        await safeQuery(conn, "ALTER TABLE orders ADD COLUMN admin_fee DECIMAL(18,2) NOT NULL DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE orders MODIFY COLUMN admin_fee DECIMAL(18,2) NOT NULL DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE orders MODIFY COLUMN total_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE orders ADD COLUMN updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)");
        await safeQuery(conn, "ALTER TABLE orders MODIFY COLUMN updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)");
        await safeQuery(conn, "ALTER TABLE orders ADD COLUMN idempotency_key VARCHAR(100) NULL");
        await safeQuery(conn, "ALTER TABLE orders ADD COLUMN request_hash CHAR(64) NULL");
        const [idempotencyIndexes] = await conn.query("SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND INDEX_NAME = 'uq_orders_idempotency_key'");
        if (!idempotencyIndexes.length) {
            await conn.query("CREATE UNIQUE INDEX uq_orders_idempotency_key ON orders (idempotency_key)");
        }
        const [notificationIndexes] = await conn.query("SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND INDEX_NAME = 'idx_orders_updated_at_id'");
        if (!notificationIndexes.length) {
            await conn.query("CREATE INDEX idx_orders_updated_at_id ON orders (updated_at, id)");
        }
        await safeQuery(conn, "ALTER TABLE order_items MODIFY COLUMN price_at_order DECIMAL(18,2) NOT NULL DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE order_item_variants MODIFY COLUMN variant_price DECIMAL(18,2) DEFAULT 0.00");
        logger.info('Ensured orders columns exist');

        await safeQuery(conn, `CREATE TABLE IF NOT EXISTS discounts (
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
        await safeQuery(conn, "ALTER TABLE discounts MODIFY COLUMN value DECIMAL(18,2) NOT NULL DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE discounts MODIFY COLUMN min_order DECIMAL(18,2) NOT NULL DEFAULT 0.00");
        await safeQuery(conn, "ALTER TABLE discounts MODIFY COLUMN max_discount DECIMAL(18,2) NOT NULL DEFAULT 0.00");
        logger.info('Ensured discounts table exists');

        await conn.query(`CREATE TABLE IF NOT EXISTS product_recipes (
            id INT AUTO_INCREMENT PRIMARY KEY,
            product_id INT NOT NULL,
            inventory_id INT NOT NULL,
            quantity_required DECIMAL(18,3) NOT NULL DEFAULT 0.000,
            FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
            FOREIGN KEY (inventory_id) REFERENCES inventories(id) ON DELETE CASCADE
        ) ENGINE=InnoDB;`);
        logger.info('Ensured product_recipes table exists');
        await safeQuery(conn, "ALTER TABLE product_recipes MODIFY COLUMN quantity_required DECIMAL(18,3) NOT NULL DEFAULT 0.000");

        // Takaran bahan tambahan per pilihan varian: dihitung terpisah dari resep dasar dan dipakai hanya jika opsi dipilih.
        await conn.query(`CREATE TABLE IF NOT EXISTS product_variant_recipes (
            id INT AUTO_INCREMENT PRIMARY KEY,
            variant_id INT NOT NULL,
            inventory_id INT NOT NULL,
            quantity_adjustment DECIMAL(18,3) NOT NULL,
            UNIQUE KEY uq_variant_inventory_adjustment (variant_id, inventory_id),
            INDEX idx_variant_recipe_inventory (inventory_id),
            CONSTRAINT fk_pvr_variant FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE CASCADE,
            CONSTRAINT fk_pvr_inventory FOREIGN KEY (inventory_id) REFERENCES inventories(id) ON DELETE CASCADE
        ) ENGINE=InnoDB;`);
        await safeQuery(conn, "ALTER TABLE product_variant_recipes MODIFY COLUMN quantity_adjustment DECIMAL(18,3) NOT NULL");
        logger.info('Ensured product_variant_recipes table exists');

        await conn.query(`CREATE TABLE IF NOT EXISTS order_inventory_deductions (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            order_item_id INT NOT NULL,
            inventory_id INT NULL,
            quantity_deducted DECIMAL(18,3) NOT NULL DEFAULT 0.000,
            real_stock_deducted DECIMAL(18,3) NOT NULL DEFAULT 0.000,
            UNIQUE KEY uq_order_item_inventory_deduction (order_item_id, inventory_id),
            INDEX idx_order_inventory_deduction_inventory (inventory_id),
            CONSTRAINT fk_oid_order_item FOREIGN KEY (order_item_id) REFERENCES order_items(id) ON DELETE CASCADE
        ) ENGINE=InnoDB;`);
        logger.info('Ensured order_inventory_deductions table exists');

        await conn.query(`CREATE TABLE IF NOT EXISTS push_subscriptions (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            user_id INT NOT NULL,
            user_role VARCHAR(20) NOT NULL,
            endpoint TEXT NOT NULL,
            endpoint_hash CHAR(64) NOT NULL,
            subscription_json LONGTEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY uq_push_subscriptions_endpoint_hash (endpoint_hash),
            INDEX idx_push_subscriptions_role_user (user_role, user_id)
        ) ENGINE=InnoDB;`);
        logger.info('Ensured push_subscriptions table exists');

        const [rows] = await conn.query('SELECT COUNT(*) as c FROM inventories');
        if (rows && rows[0] && Number(rows[0].c) === 0) {
            const insertSql = `INSERT INTO inventories (name, category_id, selling_price, initial_cost, price_type, retail_price_per_unit, grosir_price_per_unit, grosir_min_qty, stock_available, stock_unit, low_stock_threshold, warehouse_stock, real_stock, is_available) VALUES ?`;
            const values = [
                ['Beras Premium 5kg', null, 50000.00, 35000.00, 'retail', 50000.00, 45000.00, 0, 20.000, 'pcs', 2.000, 30.000, 20.000, 1],
                ['Gula Pasir 1kg', null, 12000.00, 8000.00, 'retail', 12000.00, 10000.00, 0, 50.000, 'pcs', 5.000, 50.000, 50.000, 1],
                ['Minyak Goreng 2L', null, 30000.00, 20000.00, 'retail', 30000.00, 28000.00, 0, 15.000, 'pcs', 3.000, 20.000, 15.000, 1],
                ['Cabe Merah (per 100g)', null, 8000.00, 5000.00, 'retail', 8000.00, 7000.00, 0, 200.000, 'gram', 50.000, 250.000, 200.000, 1],
                ['Telur Ayam (per lusin)', null, 30000.00, 20000.00, 'grosir', 30000.00, 25000.00, 10, 40.000, 'pcs', 5.000, 60.000, 40.000, 1],
                ['Tepung Terigu 1kg', null, 15000.00, 10000.00, 'retail', 15000.00, 14000.00, 0, 35.000, 'pcs', 4.000, 40.000, 35.000, 1]
            ];
            await conn.query(insertSql, [values]);
            logger.info('Inserted seed inventories');
        }
        const syncResult = await conn.query('UPDATE inventories SET is_available = 0 WHERE stock_available <= 0 AND is_available = 1');
        logger.info(`Synced existing inventory stock statuses: updated ${syncResult[0]?.affectedRows || 0} rows`);
    } catch (err) {
        logger.error(`Failed ensuring inventories table: ${err.message}`);
        throw err;
    } finally {
        if (conn) conn.release();
    }
}

export default { ensureInventoryTable };
