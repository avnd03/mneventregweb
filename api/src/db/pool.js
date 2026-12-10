const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const DB_CONFIG = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'bharathanatyam_event',
  connectTimeout: 4000,
};

let pool;
let initialized = false;
let initPromise = null;

function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      ...DB_CONFIG,
      allowPublicKeyRetrieval: true,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      timezone: 'Z',
    });
  }
  return pool;
}

async function ensureColumn(db, tableName, columnName, definition) {
  const [cols] = await db.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [DB_CONFIG.database, tableName, columnName]
  );
  if (cols.length === 0) {
    await db.query(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${definition}`);
  }
}

async function initDatabase() {
  if (initialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const adminConn = await mysql.createConnection({
      host: DB_CONFIG.host,
      port: DB_CONFIG.port,
      user: DB_CONFIG.user,
      password: DB_CONFIG.password,
      connectTimeout: DB_CONFIG.connectTimeout,
    });

    try {
      await adminConn.query(
        `CREATE DATABASE IF NOT EXISTS \`${DB_CONFIG.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
      );
    } finally {
      await adminConn.end();
    }

    const db = getPool();

    await db.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        email VARCHAR(160) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        role ENUM('admin', 'coordinator') NOT NULL DEFAULT 'coordinator',
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        last_login_at DATETIME NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);

    await db.query(`
      CREATE TABLE IF NOT EXISTS settings (
        id INT PRIMARY KEY DEFAULT 1,
        event_name VARCHAR(200) NOT NULL DEFAULT 'Natya Kala Utsav - Bharathanatyam Dance Event',
        recaptcha_enabled TINYINT(1) NOT NULL DEFAULT 0,
        recaptcha_site_key VARCHAR(255) NOT NULL DEFAULT '',
        recaptcha_secret_key VARCHAR(255) NOT NULL DEFAULT '',
        smtp_enabled TINYINT(1) NOT NULL DEFAULT 0,
        smtp_host VARCHAR(255) NOT NULL DEFAULT '',
        smtp_port INT NOT NULL DEFAULT 587,
        smtp_secure TINYINT(1) NOT NULL DEFAULT 0,
        smtp_user VARCHAR(255) NOT NULL DEFAULT '',
        smtp_pass VARCHAR(255) NOT NULL DEFAULT '',
        smtp_from_name VARCHAR(150) NOT NULL DEFAULT 'Natya Kala Utsav',
        smtp_from_email VARCHAR(200) NOT NULL DEFAULT '',
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);

    await db.query(`
      CREATE TABLE IF NOT EXISTS registrations (
        id INT AUTO_INCREMENT PRIMARY KEY,
        registration_code VARCHAR(32) NOT NULL UNIQUE,
        name VARCHAR(160) NOT NULL,
        guru_name VARCHAR(160) NOT NULL,
        institution_name VARCHAR(200) NOT NULL,
        performing_art ENUM('Bharathanatyam', 'Mohiniyattam', 'Kathak') NOT NULL,
        category ENUM('Solo', 'Duet', 'Group') NOT NULL,
        years_of_experience INT NOT NULL DEFAULT 0,
        photo_path VARCHAR(500) NULL,
        photo_original_name VARCHAR(255) NULL,
        is_self TINYINT(1) NOT NULL DEFAULT 1,
        address_line_1 VARCHAR(255) NOT NULL,
        address_line_2 VARCHAR(255) NULL,
        city VARCHAR(120) NOT NULL,
        state VARCHAR(120) NOT NULL,
        country VARCHAR(120) NOT NULL DEFAULT 'India',
        post_code VARCHAR(30) NOT NULL,
        email VARCHAR(160) NOT NULL,
        phone VARCHAR(40) NULL,
        mobile VARCHAR(40) NOT NULL,
        whatsapp VARCHAR(40) NULL,
        titles_awards TEXT NULL,
        notable_performances TEXT NULL,
        video_links TEXT NULL,
        accommodation_required ENUM('Yes', 'No') NOT NULL DEFAULT 'No',
        accommodation_from_date VARCHAR(20) NULL,
        accommodation_from_time VARCHAR(20) NULL,
        accommodation_to_date VARCHAR(20) NULL,
        accommodation_to_time VARCHAR(20) NULL,
        pickup_drop_required ENUM('Yes', 'No') NOT NULL DEFAULT 'No',
        message TEXT NULL,
        declaration_accepted TINYINT(1) NOT NULL DEFAULT 1,
        terms_accepted TINYINT(1) NOT NULL DEFAULT 1,
        status ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);

    // Ensure columns exist if table was created from an earlier version
    await ensureColumn(db, 'registrations', 'accommodation_from_date', 'VARCHAR(20) NULL');
    await ensureColumn(db, 'registrations', 'accommodation_from_time', 'VARCHAR(20) NULL');
    await ensureColumn(db, 'registrations', 'accommodation_to_date', 'VARCHAR(20) NULL');
    await ensureColumn(db, 'registrations', 'accommodation_to_time', 'VARCHAR(20) NULL');
    await ensureColumn(
      db,
      'registrations',
      'pickup_drop_required',
      "ENUM('Yes', 'No') NOT NULL DEFAULT 'No'"
    );
    await ensureColumn(db, 'registrations', 'terms_accepted', 'TINYINT(1) NOT NULL DEFAULT 1');

    await db.query(`
      CREATE TABLE IF NOT EXISTS participants (
        id INT AUTO_INCREMENT PRIMARY KEY,
        registration_id INT NOT NULL,
        serial_no INT NOT NULL,
        name VARCHAR(160) NOT NULL,
        age INT NOT NULL,
        gender ENUM('Male', 'Female') NOT NULL,
        CONSTRAINT fk_participants_registration
          FOREIGN KEY (registration_id) REFERENCES registrations(id)
          ON DELETE CASCADE
      )
    `);

    await db.query(`
      CREATE TABLE IF NOT EXISTS attachments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        registration_id INT NOT NULL,
        file_path VARCHAR(500) NOT NULL,
        original_name VARCHAR(255) NOT NULL,
        mime_type VARCHAR(120) NULL,
        file_size BIGINT NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_attachments_registration
          FOREIGN KEY (registration_id) REFERENCES registrations(id)
          ON DELETE CASCADE
      )
    `);

    await db.query(`
      INSERT IGNORE INTO settings (id, event_name)
      VALUES (1, 'Natya Kala Utsav - Bharathanatyam Dance Event')
    `);

    const [userCountRows] = await db.query('SELECT COUNT(*) AS count FROM users');
    if (userCountRows[0].count === 0) {
      const defaultEmail = process.env.ADMIN_DEFAULT_EMAIL || 'admin@natyaevent.org';
      const defaultPassword = process.env.ADMIN_DEFAULT_PASSWORD || 'Admin@123';
      const hash = await bcrypt.hash(defaultPassword, 10);
      await db.query(
        'INSERT INTO users (name, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, 1)',
        ['Event Administrator', defaultEmail, hash, 'admin']
      );
      console.log(`Seeded default admin user: ${defaultEmail}`);
    }

    initialized = true;
  })().catch((err) => {
    initPromise = null;
    throw err;
  });

  return initPromise;
}

function isDbInitialized() {
  return initialized;
}

module.exports = {
  getPool,
  initDatabase,
  isDbInitialized,
};
