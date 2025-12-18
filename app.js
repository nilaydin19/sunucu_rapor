/**
 * Karar Destek Sistemi - Ana Uygulama Dosyası
 * 
 * Express.js tabanlı web sunucusu
 */

require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');

// Route'ları import et
const routes = require('./routers/routers');

// Express uygulamasını oluştur
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware'ler
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Statik dosyalar (CSS, JS, images) - ÖNCE views, SONRA public
// views klasöründeki CSS ve JS dosyaları için
app.use('/css', express.static(path.join(__dirname, 'views', 'css'), {
  setHeaders: (res, filePath) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Content-Type', 'text/css; charset=utf-8');
  }
}));

app.use('/js', express.static(path.join(__dirname, 'views', 'js'), {
  setHeaders: (res, filePath) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  }
}));

app.use('/images', express.static(path.join(__dirname, 'views', 'images')));

// Public klasörü
app.use(express.static(path.join(__dirname, 'public')));

// Cache kontrolü middleware - HTML dosyaları için
app.use((req, res, next) => {
  if (req.path.endsWith('.html')) {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }
  next();
});

// Ana route
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'index.html'));
});

// Kur Riski Yönetimi sayfası
app.get('/kur-riski', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'kur-riski.html'));
});

// Fiyatlandırma Stratejisi sayfası
app.get('/fiyatlandirma', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'fiyatlandirma.html'));
});

// Vergi Optimizasyonu sayfası
app.get('/vergi-optimizasyon', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'vergi-optimizasyon.html'));
});

// Pazar Önceliklendirme sayfası
app.get('/pazar-onceliklendirme', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'pazar-onceliklendirme.html'));
});

// Erken Sözleşme Finansmanı sayfası
app.get('/sozlesme-finansman', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'sozlesme-finansman.html'));
});

// Üretim Kapasitesi Planlama sayfası
app.get('/uretim-kapasite', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'uretim-kapasite.html'));
});

// Sertifikasyon ve Kalite Yatırımı sayfası
app.get('/sertifikasyon', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'sertifikasyon.html'));
});

// Ürün Formu Seçimi sayfası (Taze vs Dondurulmuş)
app.get('/urun-formu', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'urun-formu.html'));
});

// Depolama ve Piyasaya Sürme Zamanı sayfası
app.get('/depolama', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'depolama.html'));
});

// Lojistik Yöntem Seçimi sayfası
app.get('/lojistik', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'lojistik.html'));
});

// 11. İhracat Sezon Takvimi
app.get('/sezon-takvimi', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'sezon-takvimi.html'));
});

// Eski talep-tahmin linkini yeni sayfaya yönlendir
app.get('/talep-tahmin', (req, res) => {
  res.redirect('/uretim-kapasite');
});

// Unified Dashboard (Tüm Modüller)
app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'dashboard.html'));
});

// API route'ları
app.use('/api', routes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ 
    error: 'Sayfa bulunamadı',
    path: req.path 
  });
});

// Hata yönetimi middleware
const { errorHandler } = require('./utils/error');
app.use(errorHandler);

// Sunucuyu başlat
app.listen(PORT, () => {
  console.log('═══════════════════════════════════════');
  console.log('   KARAR DESTEK SİSTEMİ');
  console.log('═══════════════════════════════════════');
  console.log(`✅ Sunucu çalışıyor: http://localhost:${PORT}`);
  console.log(`📊 Ortam: ${process.env.NODE_ENV || 'development'}`);
  console.log('═══════════════════════════════════════\n');
});

module.exports = app;

