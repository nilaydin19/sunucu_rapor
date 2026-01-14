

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
router.get('/uretim-alanlari', controllers.uretimAlanlariListeleController);
router.get('/uretim-alanlari/:id', controllers.uretimAlaniGetirController);
router.post('/uretim-alanlari', controllers.uretimAlaniOlusturController);
router.put('/uretim-alanlari/:id', controllers.uretimAlaniGuncelleController);
router.delete('/uretim-alanlari/:id', controllers.uretimAlaniSilController);
router.get('/tedarikci-sozlesmeleri', controllers.tedarikciSozlesmeleriListeleController);
router.get('/tedarikci-sozlesmeleri/:id', controllers.tedarikciSozlesmeGetirController);
router.post('/tedarikci-sozlesmeleri', controllers.tedarikciSozlesmeOlusturController);
router.put('/tedarikci-sozlesmeleri/:id', controllers.tedarikciSozlesmeGuncelleController);
router.delete('/tedarikci-sozlesmeleri/:id', controllers.tedarikciSozlesmeSilController);
router.get('/kur/canli', controllers.canliKurGetirController);
router.post('/kur/simulasyon', controllers.kurSimulasyonController);
router.get('/kur-riski/dashboard', controllers.kurRiskiDashboardController);
router.get('/fiyat/talep-harita', controllers.talepYogunlukHaritasiController);
router.get('/fiyat/optimizasyon/:ilId', controllers.fiyatOptimizasyonController);
router.get('/vergi/tipleri', controllers.vergiTipleriController);
router.get('/vergi/mevcut-oranlar', controllers.mevcutVergiOranlariController);
router.post('/vergi/simulasyon', controllers.vergiSimulasyonController);
router.get('/pazar/onceliklendirme', controllers.pazarOnceliklendirmeController);
router.get('/pazar/detay/:ulkeId', controllers.pazarDetayController);
router.get('/sozlesme/liste', controllers.sozlesmeleriListeleController);
router.get('/sozlesme/finansman/:sozlesmeId', controllers.sozlesmeFinansmanController);
router.get('/sozlesme/mevsimsel/:sozlesmeId', controllers.sozlesmeMevsimselAnalizController);
router.get('/talep/artis-trendi', controllers.talepArtisTrendiController);
router.get('/talep/tahmin/:ay', controllers.talepTahminController);
router.get('/talep/uretim-artisi', controllers.uretimArtisiController);
router.post('/talep/yeni-ulke-senaryo', controllers.yeniUlkeSenaryoController);
router.get('/talep/mevsimsel-pattern', controllers.mevsimselPatternController);
router.get('/talep/kapasite-ozet', controllers.kapasiteOzetController);
router.get('/uretim/turkiye-talep-trendi', controllers.turkiyeTalepTrendiController);
router.get('/uretim/talep-tahmini', controllers.talepTahminiController);
router.get('/uretim/kapasite-analizi', controllers.kapasiteAnaliziController);
router.get('/uretim/kapasite-ihtiyaci', controllers.kapasiteIhtiyaciController);
router.get('/uretim/arsa-onerisi', controllers.arsaOnerisiController);
router.get('/uretim/senaryo-analizi', controllers.senaryoAnaliziController);
router.get('/uretim/ulke-talep-listesi', controllers.ulkeTalepListesiController);
router.post('/uretim/yeni-pazar-senaryo', controllers.yeniPazarSenaryoController);
router.get('/sertifika/liste', controllers.sertifikaListesiController);
router.get('/sertifika/roi', controllers.sertifikaROIController);
router.get('/sertifika/karsilastirma', controllers.sertifikaKarsilastirmaController);
router.get('/sertifika/roi-egrisi', controllers.sertifikaROIEgrisiController);
router.get('/urun-formu/veriler', controllers.urunFormuVerileriController);
router.get('/urun-formu/karsilastirma', controllers.urunFormuKarsilastirmaController);
router.get('/urun-formu/kar-egrisi', controllers.urunFormuKarEgrisiController);
router.get('/depolama/veriler', controllers.depolamaVerileriController);
router.get('/depolama/simulasyon', controllers.depolamaSimulasyonController);
router.get('/depolama/piyasaya-surme', controllers.piyasayaSurmeZamaniController);
router.get('/lojistik/ulkeler', controllers.lojistikUlkeListesiController);
router.get('/lojistik/sirketler', controllers.lojistikSirketListesiController);
router.get('/lojistik/kpi', controllers.lojistikKPIController);
router.get('/lojistik/analiz', controllers.lojistikAnalizController);
router.get('/lojistik/karsilastirma', controllers.lojistikKarsilastirmaController);
router.get('/sezon-takvimi/kpi', controllers.sezonTakvimiKPIController);
router.get('/sezon-takvimi/aylik', controllers.sezonTakvimiAylikController);
router.get('/sezon-takvimi/pazar-bazli', controllers.sezonTakvimiPazarBazliController);
router.get('/sezon-takvimi/optimizasyon', controllers.sezonTakvimiOptimizasyonController);

module.exports = router;

