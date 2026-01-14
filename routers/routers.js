

const express = require('express');
const router = express.Router();


const controllers = require('../controllers/controllers');


router.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    message: 'Karar Destek Sistemi API çalışıyor',
    timestamp: new Date().toISOString()
  });
});


router.get('/db/test', async (req, res) => {
  try {
    const { testConnection, getDatabaseInfo } = require('../db/connection');
    const isConnected = await testConnection();
    
    if (isConnected) {
      const info = await getDatabaseInfo();
      res.json({
        success: true,
        message: 'Veritabanı bağlantısı başarılı',
        data: info
      });
    } else {
      res.status(500).json({
        success: false,
        message: 'Veritabanı bağlantısı başarısız'
      });
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Hata oluştu',
      error: error.message
    });
  }
});


router.get('/kur/canli', controllers.canliKurGetirController);


router.post('/kur/simulasyon', controllers.kurSimulasyonController);



module.exports = router;
