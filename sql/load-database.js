/**
 * Veritabanı Yükleme Scripti
 * 
 * Bu script, SQL dosyalarını otomatik olarak MySQL veritabanına yükler.
 * 
 * Kullanım:
 * 1. .env dosyasını düzenleyin (DB bilgileri)
 * 2. node sql/load-database.js
 */

require('dotenv').config();
const mysql = require('mysql2/promise');
const fs = require('fs').promises;
const path = require('path');

// Veritabanı bağlantı bilgileri
const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  multipleStatements: true // Birden fazla SQL statement'ı çalıştırmak için
};

const dbName = process.env.DB_NAME || 'kds_cilek_ihracat';

// Not: schema.sql dosyası tüm tabloları, view'ları ve stored procedure'ları içerir

async function loadDatabase() {
  let connection;

  try {
    console.log('🔄 MySQL bağlantısı kuruluyor...');
    
    // Önce root bağlantısı ile bağlan (veritabanı yoksa oluşturmak için)
    connection = await mysql.createConnection(dbConfig);
    console.log('✅ MySQL bağlantısı başarılı!');

    // Veritabanını oluştur (yoksa)
    console.log(`🔄 Veritabanı kontrol ediliyor: ${dbName}...`);
    await connection.query(`CREATE DATABASE IF NOT EXISTS ${dbName} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    console.log(`✅ Veritabanı hazır: ${dbName}`);

    // Veritabanını seç
    await connection.query(`USE ${dbName}`);
    console.log(`✅ Veritabanı seçildi: ${dbName}`);

    // SQL dosyalarını yükle
    const sqlDir = path.join(__dirname);
    const sqlFiles = [
      'schema.sql', 
      'eksik_view_ve_sp.sql',
      'simulasyon_tablolari_ve_guncellemeler.sql',
      'fiyatlandirma_view.sql'
    ];
    
    for (const sqlFile of sqlFiles) {
      const filePath = path.join(sqlDir, sqlFile);
      
      try {
        // Dosyanın varlığını kontrol et
        await fs.access(filePath);
        
        console.log(`\n📄 ${sqlFile} dosyası yükleniyor...`);
        const sqlContent = await fs.readFile(filePath, 'utf8');
        
        // SQL içeriğini çalıştır
        await connection.query(sqlContent);
        console.log(`✅ ${sqlFile} başarıyla yüklendi!`);
        
      } catch (error) {
        if (error.code === 'ENOENT') {
          if (sqlFile === 'eksik_view_ve_sp.sql') {
            console.log(`⚠️  ${sqlFile} dosyası bulunamadı, atlanıyor (opsiyonel)...`);
          } else {
            console.log(`⚠️  ${sqlFile} dosyası bulunamadı!`);
            console.log(`💡 Lütfen SQL dosyasını ${filePath} konumuna koyun.`);
            throw error;
          }
        } else {
          console.error(`❌ SQL yükleme hatası (${sqlFile}):`, error.message);
          throw error;
        }
      }
    }

    console.log('\n🎉 Veritabanı yükleme işlemi tamamlandı!');
    
    // Tabloları listele (kontrol için)
    const [tables] = await connection.query('SHOW TABLES');
    console.log(`\n📊 Toplam ${tables.length} tablo bulundu:`);
    tables.forEach((table, index) => {
      const tableName = Object.values(table)[0];
      console.log(`   ${index + 1}. ${tableName}`);
    });

    // View'ları listele
    const [views] = await connection.query('SHOW FULL TABLES WHERE Table_type = "VIEW"');
    if (views.length > 0) {
      console.log(`\n👁️  Toplam ${views.length} view bulundu:`);
      views.forEach((view, index) => {
        const viewName = Object.values(view)[0];
        console.log(`   ${index + 1}. ${viewName}`);
      });
    }

    // Stored procedure'ları listele
    const [procedures] = await connection.query('SHOW PROCEDURE STATUS WHERE Db = ?', [dbName]);
    if (procedures.length > 0) {
      console.log(`\n⚙️  Toplam ${procedures.length} stored procedure bulundu:`);
      procedures.forEach((proc, index) => {
        console.log(`   ${index + 1}. ${proc.Name}`);
      });
    }

  } catch (error) {
    console.error('\n❌ Hata oluştu:');
    console.error(error.message);
    
    if (error.code === 'ER_ACCESS_DENIED_ERROR') {
      console.error('\n💡 Çözüm: .env dosyasındaki DB_USER ve DB_PASSWORD bilgilerini kontrol edin.');
    } else if (error.code === 'ECONNREFUSED') {
      console.error('\n💡 Çözüm: MySQL servisinin çalıştığından emin olun.');
    }
    
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
      console.log('\n🔌 Bağlantı kapatıldı.');
    }
  }
}

// Script'i çalıştır
if (require.main === module) {
  loadDatabase();
}

module.exports = loadDatabase;

