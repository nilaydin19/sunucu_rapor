/**
 * MySQL Veritabanı Bağlantı Yönetimi
 * 
 * Connection pool kullanarak veritabanı bağlantılarını yönetir.
 */

require('dotenv').config();
const mysql = require('mysql2');

// Veritabanı bağlantı bilgileri
const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'kds_cilek_ihracat',
  waitForConnections: true,
  connectionLimit: 10, // Maksimum bağlantı sayısı
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0
};

// Connection pool oluştur
const pool = mysql.createPool(dbConfig);

// Promise tabanlı pool
const promisePool = pool.promise();

/**
 * Veritabanı bağlantısını test et
 * @returns {Promise<boolean>} Bağlantı başarılı ise true
 */
async function testConnection() {
  try {
    const [rows] = await promisePool.query('SELECT 1 as test');
    console.log('✅ Veritabanı bağlantısı başarılı!');
    return true;
  } catch (error) {
    console.error('❌ Veritabanı bağlantı hatası:', error.message);
    return false;
  }
}

/**
 * Veritabanı bilgilerini getir
 * @returns {Promise<Object>} Veritabanı bilgileri
 */
async function getDatabaseInfo() {
  try {
    const [tables] = await promisePool.query('SHOW TABLES');
    const [views] = await promisePool.query('SHOW FULL TABLES WHERE Table_type = "VIEW"');
    const [procedures] = await promisePool.query('SHOW PROCEDURE STATUS WHERE Db = ?', [dbConfig.database]);
    
    return {
      database: dbConfig.database,
      tables: tables.length,
      views: views.length,
      procedures: procedures.length,
      status: 'connected'
    };
  } catch (error) {
    console.error('Veritabanı bilgisi alınamadı:', error.message);
    return {
      database: dbConfig.database,
      status: 'error',
      error: error.message
    };
  }
}

// Uygulama kapanırken pool'u kapat
process.on('SIGINT', () => {
  pool.end((err) => {
    if (err) {
      console.error('Pool kapatılırken hata:', err);
    } else {
      console.log('✅ Veritabanı bağlantı pool\'u kapatıldı.');
    }
    process.exit(0);
  });
});

module.exports = {
  pool: promisePool,
  testConnection,
  getDatabaseInfo
};

