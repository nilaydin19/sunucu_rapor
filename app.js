

require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');

const { testConnection } = require('./db/connection');
const routes = require('./routers/routers');
const app = express();
const PORT = process.env.PORT || 3000;

testConnection();
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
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
app.use(express.static(path.join(__dirname, 'public')));
app.use((req, res, next) => {
  if (req.path.endsWith('.html')) {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }
  next();
});
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'index.html'));
});
app.get('/kur-riski', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'kur-riski.html'));
});
app.get('/fiyatlandirma', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'fiyatlandirma.html'));
});
app.get('/vergi-optimizasyon', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'vergi-optimizasyon.html'));
});
app.get('/pazar-onceliklendirme', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'pazar-onceliklendirme.html'));
});
app.get('/sozlesme-finansman', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'sozlesme-finansman.html'));
});
app.get('/uretim-kapasite', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'uretim-kapasite.html'));
});
app.get('/sertifikasyon', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'sertifikasyon.html'));
});
app.get('/urun-formu', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'urun-formu.html'));
});
app.get('/depolama', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'depolama.html'));
});
app.get('/lojistik', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'lojistik.html'));
});
app.get('/sezon-takvimi', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'sezon-takvimi.html'));
});
app.get('/talep-tahmin', (req, res) => {
  res.redirect('/uretim-kapasite');
});
app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'dashboard.html'));
});
app.use('/api', routes);
app.use((req, res) => {
  res.status(404).json({ 
    error: 'Sayfa bulunamadı',
    path: req.path 
  });
});
const { errorHandler } = require('./utils/error');
app.use(errorHandler);
app.listen(PORT, () => {
  console.log('═══════════════════════════════════════');
  console.log('   KARAR DESTEK SİSTEMİ');
  console.log('═══════════════════════════════════════');
  console.log(`✅ Sunucu çalışıyor: http://localhost:${PORT}`);
  console.log(`📊 Ortam: ${process.env.NODE_ENV || 'development'}`);
  console.log('═══════════════════════════════════════\n');
});

module.exports = app;

