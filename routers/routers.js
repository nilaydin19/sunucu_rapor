/**
 * Route Tanımlamaları
 * 
 * Tüm API endpoint'lerini burada tanımla
 */

const express = require('express');
const router = express.Router();

// Controller'ları import et
const controllers = require('../controllers/controllers');

// Health check endpoint
router.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    message: 'Karar Destek Sistemi API çalışıyor',
    timestamp: new Date().toISOString()
  });
});

// Veritabanı bağlantı test endpoint'i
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

// ============================================
// KUR RİSKİ YÖNETİMİ MODÜLÜ
// ============================================
// Canlı dolar kuru getir
router.get('/kur/canli', controllers.canliKurGetirController);

// Kur simülasyonu çalıştır
router.post('/kur/simulasyon', controllers.kurSimulasyonController);

// Canlı dolar kuru getir
router.get('/kur/canli', controllers.canliKurGetirController);

// Kur Riski Dashboard (Ana Sayfa için)
router.get('/kur-riski/dashboard', controllers.kurRiskiDashboardController);

// ============================================
// FİYATLANDIRMA STRATEJİSİ MODÜLÜ
// ============================================
// Tüm iller için talep yoğunluk haritası
router.get('/fiyat/talep-harita', controllers.talepYogunlukHaritasiController);

// İl bazlı optimal fiyat hesaplama
router.get('/fiyat/optimizasyon/:ilId', controllers.fiyatOptimizasyonController);

// ============================================
// VERGİ OPTİMİZASYONU MODÜLÜ
// ============================================
// Vergi tiplerini getir
router.get('/vergi/tipleri', controllers.vergiTipleriController);

// Mevcut vergi oranlarını getir
router.get('/vergi/mevcut-oranlar', controllers.mevcutVergiOranlariController);

// Vergi simülasyonu çalıştır
router.post('/vergi/simulasyon', controllers.vergiSimulasyonController);

// ============================================
// PAZAR ÖNCELİKLENDİRME MODÜLÜ
// ============================================
// Tüm ülkeler için pazar önceliklendirme verileri
router.get('/pazar/onceliklendirme', controllers.pazarOnceliklendirmeController);

// Tek ülke için detaylı analiz
router.get('/pazar/detay/:ulkeId', controllers.pazarDetayController);

// ============================================
// ERKEN SÖZLEŞME FİNANSMANI MODÜLÜ
// ============================================
// Tüm sözleşmeleri listele
router.get('/sozlesme/liste', controllers.sozlesmeleriListeleController);

// Sözleşme finansman analizi
router.get('/sozlesme/finansman/:sozlesmeId', controllers.sozlesmeFinansmanController);

// Sözleşme mevsimsel analiz (12 aylık trend)
router.get('/sozlesme/mevsimsel/:sozlesmeId', controllers.sozlesmeMevsimselAnalizController);

// ============================================
// TALEP TAHMİNİ VE ÜRETİM PLANLAMA MODÜLÜ
// ============================================
// Geçmiş talep artış trendi
router.get('/talep/artis-trendi', controllers.talepArtisTrendiController);

// Talep tahmini (X ay sonra)
router.get('/talep/tahmin/:ay', controllers.talepTahminController);

// Üretim artışı hesaplama
router.get('/talep/uretim-artisi', controllers.uretimArtisiController);

// Yeni ülke senaryosu analizi
router.post('/talep/yeni-ulke-senaryo', controllers.yeniUlkeSenaryoController);

// Mevsimsel pattern (12 aylık)
router.get('/talep/mevsimsel-pattern', controllers.mevsimselPatternController);

// Kapasite özeti
router.get('/talep/kapasite-ozet', controllers.kapasiteOzetController);

// ============================================
// ÜRETİM KAPASİTESİ PLANLAMA MODÜLÜ
// ============================================
// Türkiye talep trendi
router.get('/uretim/turkiye-talep-trendi', controllers.turkiyeTalepTrendiController);

// Talep tahmini (6 ay veya 1 yıl)
router.get('/uretim/talep-tahmini', controllers.talepTahminiController);

// Kapasite analizi
router.get('/uretim/kapasite-analizi', controllers.kapasiteAnaliziController);

// Kapasite ihtiyacı
router.get('/uretim/kapasite-ihtiyaci', controllers.kapasiteIhtiyaciController);

// Arsa önerisi
router.get('/uretim/arsa-onerisi', controllers.arsaOnerisiController);

// Senaryo analizi
router.get('/uretim/senaryo-analizi', controllers.senaryoAnaliziController);

// Ülke talep listesi (Türkiye hariç)
router.get('/uretim/ulke-talep-listesi', controllers.ulkeTalepListesiController);

// Yeni pazar senaryosu (POST - seçili ülkelerle)
router.post('/uretim/yeni-pazar-senaryo', controllers.yeniPazarSenaryoController);

// ============================================
// SERTİFİKASYON VE KALİTE YATIRIMI MODÜLÜ
// ============================================
// Sertifika listesi
router.get('/sertifika/liste', controllers.sertifikaListesiController);

// Sertifika ROI hesaplama
router.get('/sertifika/roi', controllers.sertifikaROIController);

// Tüm sertifikaları karşılaştır
router.get('/sertifika/karsilastirma', controllers.sertifikaKarsilastirmaController);

// ROI eğrisi verisi (grafik için)
router.get('/sertifika/roi-egrisi', controllers.sertifikaROIEgrisiController);

// ============================================
// ÜRÜN FORMU SEÇİMİ MODÜLÜ (TAZE VS DONDURULMUŞ)
// ============================================
// Ürün formu verilerini getir
router.get('/urun-formu/veriler', controllers.urunFormuVerileriController);

// Ürün formu karşılaştırma
router.get('/urun-formu/karsilastirma', controllers.urunFormuKarsilastirmaController);

// Kar eğrisi verisi
router.get('/urun-formu/kar-egrisi', controllers.urunFormuKarEgrisiController);

// ============================================
// DEPOLAMA VE PİYASAYA SÜRME ZAMANI MODÜLÜ
// ============================================
// Depolama temel verileri
router.get('/depolama/veriler', controllers.depolamaVerileriController);

// Depolama simülasyonu (optimal süre)
router.get('/depolama/simulasyon', controllers.depolamaSimulasyonController);

// Piyasaya sürme zamanı analizi
router.get('/depolama/piyasaya-surme', controllers.piyasayaSurmeZamaniController);

// ============================================
// LOJİSTİK YÖNTEM SEÇİMİ MODÜLÜ
// ============================================
// Lojistik verisi olan ülke listesi
router.get('/lojistik/ulkeler', controllers.lojistikUlkeListesiController);

// Lojistik şirket listesi
router.get('/lojistik/sirketler', controllers.lojistikSirketListesiController);

// Lojistik KPI verileri
router.get('/lojistik/kpi', controllers.lojistikKPIController);

// Ülke bazlı lojistik analizi
router.get('/lojistik/analiz', controllers.lojistikAnalizController);

// Tüm ülkeler için karşılaştırma özeti
router.get('/lojistik/karsilastirma', controllers.lojistikKarsilastirmaController);

// ============================================
// İHRACAT SEZON TAKVİMİ MODÜLÜ
// ============================================
// Sezon takvimi KPI verileri
router.get('/sezon-takvimi/kpi', controllers.sezonTakvimiKPIController);

// Aylık dağılım (12 ay için pazar dağılımı)
router.get('/sezon-takvimi/aylik', controllers.sezonTakvimiAylikController);

// Pazar bazlı takvim (her pazar için optimal aylar)
router.get('/sezon-takvimi/pazar-bazli', controllers.sezonTakvimiPazarBazliController);

// Belirli ay için optimizasyon önerisi
router.get('/sezon-takvimi/optimizasyon', controllers.sezonTakvimiOptimizasyonController);

// API Route'ları (henüz implement edilmedi)
// router.get('/pazar-risk/:ulkeId', controllers.pazarRiskController);
// router.get('/sozlesme-finansman/:sozlesmeId', controllers.sozlesmeFinansmanController);
// router.get('/kapasite-ihtiyac/:tarih', controllers.kapasiteIhtiyacController);
// router.get('/sertifika-roi/:sertifikaId', controllers.sertifikaROIController);
// router.post('/urun-formu-optimizasyon', controllers.urunFormuOptimizasyonController);
// router.get('/depolama-optimizasyon/:urunTipId', controllers.depolamaOptimizasyonController);
// router.post('/lojistik-kiyaslama', controllers.lojistikKiyaslamaController);
// router.get('/mekansal-talep', controllers.mekansalTalepController);
// router.get('/ulke-giris-karari/:ulkeId', controllers.ulkeGirisKarariController);

module.exports = router;

