/**
 * Controller Fonksiyonları
 * 
 * Tüm iş mantığı ve API endpoint handler'ları burada olacak
 * 
 * NOT: Bu dosya şu an boş bir template. Modüller geliştirildikçe doldurulacak.
 */

const { pool } = require('../db/connection');
const { sendResponse, sendError } = require('../utils/helpers');
const { XMLParser } = require('fast-xml-parser');

/**
 * Kur Simülasyon Controller
 * @param {Request} req - Express request
 * @param {Response} res - Express response
 * 
 * Gelen parametreler:
 * - hedefKur: Gelecekteki kur tahmini (örn: 68.00)
 * - tahminiHacim_Ton: Tahmini üretim hacmi (ton cinsinden)
 */
async function kurSimulasyonController(req, res) {
  try {
    const { hedefKur, tahminiHacim_Ton } = req.body;
    
    // Validasyon
    if (!hedefKur || isNaN(parseFloat(hedefKur))) {
      return res.status(400).json({
        success: false,
        message: 'Geçerli bir kur değeri giriniz (örn: 68.00)'
      });
    }
    
    const hacim = tahminiHacim_Ton || 100; // Varsayılan 100 ton
    
    // Önce canlı kuru çek (API'den)
    let canliKur = await alternatifKurCek();
    
    // Alternatif API başarısız olursa TCMB'yi dene
    if (!canliKur || !canliKur.kur || canliKur.kur <= 0) {
      canliKur = await tcmbKurCek();
    }
    
    let mevcutKurDegeri;
    let mevcutKurTarih;
    
    // Canlı kur başarılıysa onu kullan
    if (canliKur && canliKur.kur > 0) {
      mevcutKurDegeri = canliKur.kur;
      mevcutKurTarih = canliKur.tarih;
    } else {
      // Canlı kur yoksa veritabanından al
      const [mevcutKur] = await pool.execute(
        'SELECT DolarKuru, Tarih FROM kur_tarihsel ORDER BY Tarih DESC LIMIT 1'
      );
      
      if (mevcutKur.length === 0) {
        return res.status(500).json({
          success: false,
          message: 'Mevcut kur bilgisi bulunamadı'
        });
      }
      
      mevcutKurDegeri = parseFloat(mevcutKur[0].DolarKuru);
      mevcutKurTarih = mevcutKur[0].Tarih;
    }
    const hedefKurDegeri = parseFloat(hedefKur);
    
    // sp_KurDuyarlilikAnalizi stored procedure'ını çağır
    let simulasyonKar = 0;
    let spVerileri = null;
    
    try {
      const [results] = await pool.execute(
        'CALL sp_KurDuyarlilikAnalizi(?, ?, @simulasyonKar)',
        [hedefKurDegeri, hacim]
      );
      spVerileri = results[0] ? results[0][0] : null;
      
      // OUT parametresini al
      const [karResult] = await pool.execute('SELECT @simulasyonKar as simulasyonKar');
      simulasyonKar = karResult[0]?.simulasyonKar || 0;
    } catch (spError) {
      console.log('SP hatası, manuel hesaplama yapılıyor:', spError.message);
    }
    
    // Mevcut maliyet bilgisini al
    let mevcutMaliyetUSD = 0;
    try {
      const [maliyetBilgisi] = await pool.execute(
        'SELECT SUM(ToplamMaliyet_USD) as toplamMaliyetUSD FROM V_MevcutMaliyetKurEtkisi'
      );
      mevcutMaliyetUSD = parseFloat(maliyetBilgisi[0]?.toplamMaliyetUSD || 0);
    } catch (viewError) {
      // View yoksa doğrudan tablolardan hesapla
      const [maliyetVerileri] = await pool.execute(
        'SELECT SUM(Maliyet_USD) as toplamMaliyet FROM uretim_alanlari'
      );
      mevcutMaliyetUSD = parseFloat(maliyetVerileri[0]?.toplamMaliyet || 10000);
    }
    
    if (mevcutMaliyetUSD === 0) mevcutMaliyetUSD = 10000;
    
    // Mevcut maliyeti CANLI kura göre hesapla
    const mevcutMaliyetTL = mevcutMaliyetUSD * mevcutKurDegeri;
    
    // Yeni kur ile maliyet hesapla
    const yeniMaliyetTL = mevcutMaliyetUSD * hedefKurDegeri;
    const maliyetFarki = yeniMaliyetTL - mevcutMaliyetTL;
    const maliyetFarkiYuzde = mevcutMaliyetTL > 0 ? ((maliyetFarki / mevcutMaliyetTL) * 100) : 0;
    
    // SP'den kar gelmezse manuel hesapla
    if (simulasyonKar === 0) {
      const birimFiyatUSD = 5;
      const toplamSatisUSD = hacim * 1000 * birimFiyatUSD;
      simulasyonKar = toplamSatisUSD - mevcutMaliyetUSD;
    }
    
    // Sonuçları döndür
    res.json({
      success: true,
      data: {
        mevcutKur: {
          deger: mevcutKurDegeri,
          tarih: mevcutKurTarih
        },
        hedefKur: {
          deger: hedefKurDegeri,
          fark: hedefKurDegeri - mevcutKurDegeri,
          farkYuzde: ((hedefKurDegeri - mevcutKurDegeri) / mevcutKurDegeri) * 100
        },
        maliyetAnalizi: {
          mevcutMaliyetTL: mevcutMaliyetTL,
          yeniMaliyetTL: yeniMaliyetTL,
          farkTL: maliyetFarki,
          farkYuzde: maliyetFarkiYuzde
        },
        karAnalizi: {
          simulasyonKarUSD: simulasyonKar,
          tahminiHacimTon: hacim
        },
        sonuc: {
          durum: maliyetFarki > 0 ? 'MALIYET_ARTISI' : 'MALIYET_AZALISI',
          mesaj: maliyetFarki > 0 
            ? `Kur artışı ${maliyetFarkiYuzde.toFixed(2)}% maliyet artışına neden olacak`
            : `Kur düşüşü ${Math.abs(maliyetFarkiYuzde).toFixed(2)}% maliyet azalışı sağlayacak`
        }
      }
    });
  } catch (error) {
    console.error('Kur simülasyon hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Kur simülasyonu sırasında hata oluştu',
      error: error.message
    });
  }
}

/**
 * Kur Riski - Dashboard Özet Verileri (Ana Sayfa için)
 */
async function kurRiskiDashboardController(req, res) {
  try {
    // Son 12 ayın aylık ortalamaları
    const [aylikKur] = await pool.execute(`
      SELECT 
        DATE_FORMAT(Tarih, '%Y-%m') as Ay,
        AVG(DolarKuru) as OrtalamaKur,
        MIN(DolarKuru) as MinKur,
        MAX(DolarKuru) as MaxKur
      FROM kur_tarihsel
      WHERE Tarih >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
      GROUP BY DATE_FORMAT(Tarih, '%Y-%m')
      ORDER BY Ay ASC
    `);

    // Son 30 günün günlük verileri
    const [gunlukKur] = await pool.execute(`
      SELECT DolarKuru, Tarih
      FROM kur_tarihsel
      WHERE Tarih >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
      ORDER BY Tarih ASC
    `);

    // İstatistikler
    const [stats] = await pool.execute(`
      SELECT 
        AVG(DolarKuru) as Ortalama,
        MIN(DolarKuru) as Minimum,
        MAX(DolarKuru) as Maksimum,
        STDDEV(DolarKuru) as StandartSapma
      FROM kur_tarihsel
      WHERE Tarih >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
    `);

    // Aylık değişim
    const [degisim] = await pool.execute(`
      SELECT 
        (SELECT AVG(DolarKuru) FROM kur_tarihsel 
         WHERE DATE_FORMAT(Tarih, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')) as BuAy,
        (SELECT AVG(DolarKuru) FROM kur_tarihsel 
         WHERE DATE_FORMAT(Tarih, '%Y-%m') = DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), '%Y-%m')) as GecenAy
    `);

    const buAy = parseFloat(degisim[0]?.BuAy) || 0;
    const gecenAy = parseFloat(degisim[0]?.GecenAy) || 0;
    const degisimYuzde = gecenAy > 0 ? ((buAy - gecenAy) / gecenAy) * 100 : 0;

    // Mevcut kur
    const [mevcutKur] = await pool.execute(`
      SELECT DolarKuru, Tarih
      FROM kur_tarihsel
      ORDER BY Tarih DESC
      LIMIT 1
    `);

    res.json({
      success: true,
      data: {
        aylik: aylikKur.map(v => ({
          ay: v.Ay,
          ortalama: parseFloat(v.OrtalamaKur).toFixed(2),
          min: parseFloat(v.MinKur).toFixed(2),
          max: parseFloat(v.MaxKur).toFixed(2)
        })),
        gunluk: gunlukKur.map(v => ({
          tarih: v.Tarih.toISOString().split('T')[0],
          kur: parseFloat(v.DolarKuru).toFixed(2)
        })),
        kpi: {
          ortalama: parseFloat(stats[0]?.Ortalama || 0).toFixed(2),
          min: parseFloat(stats[0]?.Minimum || 0).toFixed(2),
          max: parseFloat(stats[0]?.Maksimum || 0).toFixed(2),
          standartSapma: parseFloat(stats[0]?.StandartSapma || 0).toFixed(2)
        },
        degisim: {
          yuzde: parseFloat(degisimYuzde).toFixed(2),
          buAy: parseFloat(buAy).toFixed(2),
          gecenAy: parseFloat(gecenAy).toFixed(2)
        },
        mevcutKur: {
          deger: parseFloat(mevcutKur[0]?.DolarKuru || 0).toFixed(2),
          tarih: mevcutKur[0]?.Tarih
        }
      }
    });
  } catch (error) {
    console.error('Kur Riski Dashboard hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Veri alınamadı',
      error: error.message
    });
  }
}

/**
 * Alternatif API'den canlı dolar kurunu çek (exchangerate-api.com)
 * @returns {Promise<{kur: number, tarih: Date}|null>}
 */
async function alternatifKurCek() {
  try {
    // Ücretsiz API - USD/TRY kuru
    const response = await fetch('https://api.exchangerate-api.com/v4/latest/USD', {
      signal: AbortSignal.timeout(5000)
    });
    
    if (!response.ok) {
      throw new Error(`API hatası: ${response.status}`);
    }
    
    const data = await response.json();
    
    // TRY kuru
    const tryRate = data.rates?.TRY;
    
    if (!tryRate || isNaN(parseFloat(tryRate))) {
      throw new Error('TRY kuru bulunamadı');
    }
    
    return {
      kur: parseFloat(tryRate),
      tarih: new Date(),
      kaynak: 'exchangerate-api'
    };
  } catch (error) {
    console.error('Alternatif API hatası:', error.message);
    return null;
  }
}

/**
 * TCMB API'sinden canlı dolar kurunu çek
 * @returns {Promise<{kur: number, tarih: Date}|null>}
 */
async function tcmbKurCek() {
  try {
    // Timeout ile fetch (10 saniye)
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);
    
    const response = await fetch('https://www.tcmb.gov.tr/kurlar/today.xml', {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
    
    clearTimeout(timeoutId);
    
    if (!response.ok) {
      throw new Error(`TCMB API hatası: ${response.status} ${response.statusText}`);
    }
    
    const xmlText = await response.text();
    
    if (!xmlText || xmlText.trim().length === 0) {
      throw new Error('TCMB API boş yanıt döndü');
    }
    
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      parseAttributeValue: true,
      trimValues: true
    });
    
    const result = parser.parse(xmlText);
    
    // TCMB XML yapısı: Tarih_Date > Currency > ForexBuying
    // USD için Currency[@_Kod="USD"]
    const tarihDate = result.Tarih_Date;
    if (!tarihDate) {
      throw new Error('TCMB XML yapısı: Tarih_Date bulunamadı');
    }
    
    if (!tarihDate.Currency) {
      throw new Error('TCMB XML yapısı: Currency bulunamadı');
    }
    
    // Currency bir array olabilir veya tek obje
    const currencies = Array.isArray(tarihDate.Currency) 
      ? tarihDate.Currency 
      : [tarihDate.Currency];
    
    // USD'yi bul
    const usdCurrency = currencies.find(c => {
      const kod = c['@_Kod'] || c['@_CurrencyCode'] || c['Kod'];
      return kod === 'USD' || kod === 'US Dollar';
    });
    
    if (!usdCurrency) {
      throw new Error('USD kuru bulunamadı - Currency listesinde yok');
    }
    
    // ForexBuying veya BanknoteBuying kullan
    const kurDegeri = usdCurrency.ForexBuying || usdCurrency.BanknoteBuying || usdCurrency['ForexBuying'];
    
    if (!kurDegeri || isNaN(parseFloat(kurDegeri))) {
      throw new Error(`USD kuru geçersiz: ${kurDegeri}`);
    }
    
    const kur = parseFloat(kurDegeri);
    const tarihStr = tarihDate['@_Date'] || tarihDate['@_Tarih'] || new Date().toISOString().split('T')[0];
    const tarih = new Date(tarihStr);
    
    if (isNaN(kur) || kur <= 0) {
      throw new Error(`USD kuru geçersiz değer: ${kur}`);
    }
    
    return {
      kur: kur,
      tarih: tarih,
      kaynak: 'tcmb'
    };
  } catch (error) {
    if (error.name === 'AbortError') {
      console.error('TCMB API timeout hatası: 10 saniye içinde yanıt alınamadı');
    } else {
      console.error('TCMB API hatası:', error.message);
      console.error('Hata detayı:', error);
    }
    return null;
  }
}

/**
 * Canlı Dolar Kuru Getir
 * Önce TCMB API'sinden çeker, başarısız olursa veritabanından alır
 */
async function canliKurGetirController(req, res) {
  try {
    // Önce alternatif API'den çek (daha hızlı ve güvenilir)
    let canliKur = await alternatifKurCek();
    
    // Alternatif API başarısız olursa TCMB'yi dene
    if (!canliKur || !canliKur.kur || canliKur.kur <= 0) {
      console.log('Alternatif API başarısız, TCMB deneniyor...');
      canliKur = await tcmbKurCek();
    }
    
    if (canliKur && canliKur.kur > 0) {
      // Çekilen kuru veritabanına kaydet (günlük güncelleme için)
      try {
        const bugun = new Date();
        bugun.setHours(0, 0, 0, 0);
        
        // Bugünün kaydı var mı kontrol et
        const [mevcutKayit] = await pool.execute(
          'SELECT KurID FROM kur_tarihsel WHERE DATE(Tarih) = DATE(?)',
          [bugun]
        );
        
        if (mevcutKayit.length === 0) {
          // Bugünün kaydı yoksa ekle
          await pool.execute(
            'INSERT INTO kur_tarihsel (DolarKuru, Tarih) VALUES (?, ?)',
            [canliKur.kur, canliKur.tarih]
          );
        } else {
          // Bugünün kaydı varsa güncelle
          await pool.execute(
            'UPDATE kur_tarihsel SET DolarKuru = ? WHERE DATE(Tarih) = DATE(?)',
            [canliKur.kur, bugun]
          );
        }
      } catch (dbError) {
        console.error('Kur veritabanına kaydedilemedi:', dbError.message);
        // Hata olsa bile API'den gelen kuru döndür
      }
      
      return res.json({
        success: true,
        data: {
          kur: canliKur.kur,
          tarih: canliKur.tarih,
          kaynak: canliKur.kaynak === 'exchangerate-api' ? 'canli_api' : 'tcmb_canli'
        }
      });
    }
    
    // TCMB API başarısız olduysa veritabanından en son kuru al
    console.log('TCMB API başarısız, veritabanından kur çekiliyor...');
    const [kurBilgisi] = await pool.execute(
      'SELECT DolarKuru, Tarih FROM kur_tarihsel ORDER BY Tarih DESC LIMIT 1'
    );
    
    if (kurBilgisi.length > 0) {
      return res.json({
        success: true,
        data: {
          kur: parseFloat(kurBilgisi[0].DolarKuru),
          tarih: kurBilgisi[0].Tarih,
          kaynak: 'veritabani',
          uyari: 'TCMB API erişilemedi, veritabanındaki son kur gösteriliyor'
        }
      });
    }
    
    // Hiçbir kaynak yoksa varsayılan değer
    console.log('Veritabanında kur bulunamadı, varsayılan değer kullanılıyor');
    res.json({
      success: true,
      data: {
        kur: 42.71, // Güncel yaklaşık değer
        tarih: new Date(),
        kaynak: 'varsayilan',
        uyari: 'Canlı kur alınamadı, lütfen daha sonra tekrar deneyin'
      }
    });
  } catch (error) {
    console.error('Kur bilgisi alınamadı:', error);
    console.error('Hata stack:', error.stack);
    res.status(500).json({
      success: false,
      message: 'Kur bilgisi alınamadı',
      error: error.message,
      detay: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
}

/**
 * Tüm iller için talep yoğunluk haritası verilerini getir
 */
async function talepYogunlukHaritasiController(req, res) {
  try {
    // Mevsim ve ay parametrelerini al (opsiyonel)
    const { mevsim, ay } = req.query;
    
    let query = 'SELECT * FROM V_TalepYoğunlukHaritası';
    let params = [];
    
    // Eğer mevsim veya ay filtresi varsa, mevsimsel view kullan
    if (mevsim || ay) {
      query = 'SELECT * FROM V_MevsimselTalepYogunlukHaritasi WHERE 1=1';
      
      // Ay filtresi varsa, mevsim filtresini göz ardı et (ay daha spesifik)
      if (ay) {
        query += ' AND Ay = ?';
        params.push(parseInt(ay));
      } else if (mevsim) {
        // Sadece mevsim filtresi varsa
        query += ' AND Mevsim = ?';
        params.push(mevsim.toUpperCase());
      }
      
      query += ' ORDER BY IlID, Ay';
    } else {
      // Varsayılan: Tüm ayların ortalaması
      query += ' ORDER BY TalepSkoru DESC';
    }
    
    const [iller] = await pool.execute(query, params);
    
    // Filtre açıklaması oluştur
    let filtreAciklama = 'Tüm ayların ortalaması';
    if (ay) {
      const ayIsimleri = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 
                          'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
      filtreAciklama = `${ayIsimleri[parseInt(ay) - 1] || ay} ayı`;
    } else if (mevsim) {
      filtreAciklama = `${mevsim} mevsimi`;
    }
    
    res.json({
      success: true,
      data: iller,
      filtre: {
        mevsim: ay ? null : (mevsim || null), // Ay seçilmişse mevsim null
        ay: ay || null,
        aciklama: filtreAciklama
      }
    });
  } catch (error) {
    console.error('Talep yoğunluk haritası hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Talep yoğunluk haritası alınamadı',
      error: error.message
    });
  }
}

/**
 * İl bazlı optimal fiyat hesaplama
 * @param {Request} req - Express request
 * @param {Response} res - Express response
 */
async function fiyatOptimizasyonController(req, res) {
  try {
    console.log('fiyatOptimizasyonController çağrıldı:', { params: req.params, query: req.query, body: req.body });
    
    const { ilId } = req.params;
    const { urunTipID, mevsim, ay } = req.query || req.body;
    
    console.log('Parametreler:', { ilId, urunTipID, mevsim, ay });
    
    if (!ilId || isNaN(parseInt(ilId))) {
      return res.status(400).json({
        success: false,
        message: 'Geçerli bir il ID giriniz'
      });
    }
    
    const urunTip = urunTipID || 'TAZE';
    
    // Ay parametresini belirle (mevsim veya ay filtresinden)
    let ayParametresi = null;
    if (ay) {
      ayParametresi = parseInt(ay);
    } else if (mevsim) {
      // Mevsim seçilmişse, o mevsimin ortanca ayını kullan
      if (mevsim.toUpperCase() === 'KIŞ') {
        ayParametresi = 1; // Ocak
      } else if (mevsim.toUpperCase() === 'İLKBAHAR') {
        ayParametresi = 4; // Nisan
      } else if (mevsim.toUpperCase() === 'YAZ') {
        ayParametresi = 7; // Temmuz
      } else if (mevsim.toUpperCase() === 'SONBAHAR') {
        ayParametresi = 10; // Ekim
      }
    }
    
    // sp_OptimalFiyatHesapla stored procedure'ını çağır (mevsimsel versiyon)
    // OUT parametreleri için aynı connection kullanmak zorundayız
    let optimalFiyatMin = 0;
    let optimalFiyatMax = 0;
    let onerilenFiyat = 0;
    
    const connection = await pool.getConnection();
    try {
      // Stored procedure'ı çağır (aynı connection)
      // Promise pool'dan gelen connection'lar için query() kullanıyoruz
      await connection.query(
        'CALL sp_OptimalFiyatHesapla(?, ?, ?, @OptimalFiyatMin, @OptimalFiyatMax, @OnerilenFiyat)',
        [parseInt(ilId), urunTip, ayParametresi]
      );
      
      // OUT parametrelerini al (aynı connection üzerinden)
      const [outParams] = await connection.query(
        'SELECT @OptimalFiyatMin as OptimalFiyatMin, @OptimalFiyatMax as OptimalFiyatMax, @OnerilenFiyat as OnerilenFiyat'
      );
      
      if (!outParams || outParams.length === 0) {
        throw new Error('Stored procedure sonucu alınamadı');
      }
      
      optimalFiyatMin = parseFloat(outParams[0].OptimalFiyatMin || 0);
      optimalFiyatMax = parseFloat(outParams[0].OptimalFiyatMax || 0);
      onerilenFiyat = parseFloat(outParams[0].OnerilenFiyat || 0);
      
      console.log('Fiyat hesaplama sonucu:', { optimalFiyatMin, optimalFiyatMax, onerilenFiyat, ilId, ayParametresi });
    } catch (spError) {
      console.error('Stored procedure hatası:', spError);
      console.error('Hata detayları:', {
        message: spError.message,
        code: spError.code,
        sqlState: spError.sqlState,
        ilId,
        urunTip,
        ayParametresi
      });
      throw new Error(`Fiyat hesaplama hatası: ${spError.message}`);
    } finally {
      connection.release();
    }
    
    // Mevsimsel veri mi yoksa ortalama mı?
    let ilBilgisi;
    let talepVerileri = [];
    
    if (mevsim || ay) {
      // Mevsimsel view kullan
      let query = 'SELECT * FROM V_MevsimselTalepYogunlukHaritasi WHERE IlID = ?';
      const params = [ilId];
      
      if (mevsim) {
        query += ' AND Mevsim = ?';
        params.push(mevsim.toUpperCase());
      }
      
      if (ay) {
        query += ' AND Ay = ?';
        params.push(parseInt(ay));
      }
      
      query += ' ORDER BY Ay';
      
      const [mevsimselVeri] = await pool.execute(query, params);
      
      if (mevsimselVeri.length > 0) {
        // Mevsimsel verileri kullan
        const ortalamaTalep = mevsimselVeri.reduce((sum, v) => sum + parseFloat(v.Talep_Ton || 0), 0) / mevsimselVeri.length;
        const ortalamaFiyat = mevsimselVeri.reduce((sum, v) => sum + parseFloat(v.HalFiyat_TL || 0), 0) / mevsimselVeri.length;
        const ortalamaSkor = mevsimselVeri.reduce((sum, v) => sum + parseFloat(v.TalepSkoru || 0), 0) / mevsimselVeri.length;
        
        // En yüksek talep yoğunluğunu bul
        const enYuksekYogunluk = mevsimselVeri.reduce((max, v) => {
          const skor = parseFloat(v.TalepSkoru || 0);
          return skor > max.skor ? { yogunluk: v.TalepYogunlugu, skor: skor } : max;
        }, { yogunluk: 'DÜŞÜK', skor: 0 });
        
        ilBilgisi = [{
          IlID: mevsimselVeri[0].IlID,
          IlAdi: mevsimselVeri[0].IlAdi,
          Nufus: mevsimselVeri[0].Nufus,
          TalepYogunlugu: enYuksekYogunluk.yogunluk,
          TalepSkoru: ortalamaSkor,
          OrtalamaTalep_Ton: ortalamaTalep,
          OrtalamaHalFiyat_TL: ortalamaFiyat
        }];
        
        // Her zaman tüm ayları göster (grafik için - filtreleme frontend'de yapılacak)
        const [tumAylar] = await pool.execute(
          'SELECT Ay, Talep_Ton, HalFiyat_TL FROM V_MevsimselTalepYogunlukHaritasi WHERE IlID = ? ORDER BY Ay',
          [ilId]
        );
        talepVerileri = tumAylar;
      }
    }
    
    // Eğer mevsimsel veri yoksa, ortalama kullan
    if (!ilBilgisi || ilBilgisi.length === 0) {
      [ilBilgisi] = await pool.execute(
        'SELECT * FROM V_TalepYoğunlukHaritası WHERE IlID = ?',
        [ilId]
      );
      
      // Tüm ayların verilerini al (grafik için)
      const [tumAylar] = await pool.execute(
        'SELECT Ay, Talep_Ton, HalFiyat_TL FROM V_MevsimselTalepYogunlukHaritasi WHERE IlID = ? ORDER BY Ay',
        [ilId]
      );
      talepVerileri = tumAylar;
    }
    
    if (!ilBilgisi || ilBilgisi.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'İl bulunamadı'
      });
    }
    
    // Kar marjı hesapla
    const ortalamaHalFiyat = parseFloat(ilBilgisi[0].OrtalamaHalFiyat_TL || 0);
    const karMarjiYuzde = ortalamaHalFiyat > 0 
      ? ((onerilenFiyat - (optimalFiyatMin + optimalFiyatMax) / 2) / ortalamaHalFiyat) * 100
      : 0;
    
    res.json({
      success: true,
      data: {
        il: {
          id: ilBilgisi[0].IlID,
          adi: ilBilgisi[0].IlAdi,
          nufus: ilBilgisi[0].Nufus,
          talepYogunlugu: ilBilgisi[0].TalepYogunlugu,
          talepSkoru: ilBilgisi[0].TalepSkoru,
          ortalamaTalep: ilBilgisi[0].OrtalamaTalep_Ton,
          ortalamaHalFiyat: ortalamaHalFiyat
        },
        fiyatAnalizi: {
          optimalFiyatMin: optimalFiyatMin,
          optimalFiyatMax: optimalFiyatMax,
          onerilenFiyat: onerilenFiyat,
          karMarjiYuzde: karMarjiYuzde
        },
        talepTrendi: talepVerileri && talepVerileri.length > 0 ? talepVerileri.map(v => {
          // Veritabanından gelen format: Ay, Talep_Ton, HalFiyat_TL
          const ay = v.Ay !== undefined && v.Ay !== null ? parseInt(v.Ay) : null;
          const talep = parseFloat(v.Talep_Ton !== undefined && v.Talep_Ton !== null ? v.Talep_Ton : 0);
          const fiyat = parseFloat(v.HalFiyat_TL !== undefined && v.HalFiyat_TL !== null ? v.HalFiyat_TL : 0);
          return { ay, talep, fiyat };
        }).filter(v => v.ay !== null && v.ay > 0 && v.ay <= 12) : [],
        filtre: {
          mevsim: mevsim || null,
          ay: ay || null
        },
        urunTipi: urunTip
      }
    });
  } catch (error) {
    console.error('❌ Fiyat optimizasyon hatası:', error);
    console.error('❌ Hata stack:', error.stack);
    console.error('❌ Hata detayları:', {
      message: error.message,
      name: error.name,
      code: error.code,
      sqlState: error.sqlState
    });
    res.status(500).json({
      success: false,
      message: 'Fiyat optimizasyonu hesaplanamadı',
      error: error.message
    });
  }
}

// Diğer controller fonksiyonları buraya eklenecek...

/**
 * Vergi Optimizasyonu Modülü
 */

/**
 * Vergi tiplerini getir
 */
async function vergiTipleriController(req, res) {
  try {
    const [vergiTipleri] = await pool.execute(
      'SELECT * FROM vergi_tipi ORDER BY TipAdi'
    );
    
    res.json({
      success: true,
      data: vergiTipleri
    });
  } catch (error) {
    console.error('Vergi tipleri hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Vergi tipleri alınamadı',
      error: error.message
    });
  }
}

/**
 * Mevcut vergi oranlarını getir
 */
async function mevcutVergiOranlariController(req, res) {
  try {
    // Her vergi tipi için en güncel oranı al (her vergi tipi için sadece bir kayıt)
    const [oranlar] = await pool.execute(
      `SELECT 
        mv.VergiID,
        mv.VergiTipID,
        vt.TipAdi AS VergiTipi,
        mv.Oran,
        mv.Tarih,
        YEAR(mv.Tarih) AS Yil
      FROM vergi_tipi vt
      INNER JOIN maliyet_vergiler mv ON mv.VergiTipID = vt.VergiTipID
      INNER JOIN (
        SELECT VergiTipID, MAX(Tarih) AS MaxTarih
        FROM maliyet_vergiler
        GROUP BY VergiTipID
      ) latest ON mv.VergiTipID = latest.VergiTipID AND mv.Tarih = latest.MaxTarih
      ORDER BY vt.TipAdi`
    );
    
    res.json({
      success: true,
      data: oranlar
    });
  } catch (error) {
    console.error('Mevcut vergi oranları hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Mevcut vergi oranları alınamadı',
      error: error.message
    });
  }
}

/**
 * Vergi simülasyonu çalıştır
 */
async function vergiSimulasyonController(req, res) {
  try {
    const { vergiTipID, yeniOran } = req.body;
    
    if (!vergiTipID || isNaN(parseInt(vergiTipID))) {
      return res.status(400).json({
        success: false,
        message: 'Geçerli bir vergi tipi ID giriniz'
      });
    }
    
    if (yeniOran === undefined || yeniOran === null || isNaN(parseFloat(yeniOran))) {
      return res.status(400).json({
        success: false,
        message: 'Geçerli bir yeni oran giriniz (örn: 0.25 = %25)'
      });
    }
    
    const yeniOranDegeri = parseFloat(yeniOran);
    
    if (yeniOranDegeri < 0 || yeniOranDegeri > 1) {
      return res.status(400).json({
        success: false,
        message: 'Oran 0 ile 1 arasında olmalıdır (örn: 0.25 = %25)'
      });
    }
    
    // Stored procedure'ı çağır
    const connection = await pool.getConnection();
    let eskiToplamMaliyet = 0;
    let yeniToplamMaliyet = 0;
    let eskiNetKar = 0;
    let yeniNetKar = 0;
    let karMarjiDegisimi = 0;
    
    try {
      await connection.query(
        'CALL sp_VergiSimulasyonVerisi(?, ?, @EskiToplamMaliyet, @YeniToplamMaliyet, @EskiNetKar, @YeniNetKar, @KarMarjiDegisimi)',
        [parseInt(vergiTipID), yeniOranDegeri]
      );
      
      const [outParams] = await connection.query(
        'SELECT @EskiToplamMaliyet as EskiToplamMaliyet, @YeniToplamMaliyet as YeniToplamMaliyet, @EskiNetKar as EskiNetKar, @YeniNetKar as YeniNetKar, @KarMarjiDegisimi as KarMarjiDegisimi'
      );
      
      if (!outParams || outParams.length === 0) {
        throw new Error('Stored procedure sonucu alınamadı');
      }
      
      eskiToplamMaliyet = parseFloat(outParams[0].EskiToplamMaliyet || 0);
      yeniToplamMaliyet = parseFloat(outParams[0].YeniToplamMaliyet || 0);
      eskiNetKar = parseFloat(outParams[0].EskiNetKar || 0);
      yeniNetKar = parseFloat(outParams[0].YeniNetKar || 0);
      karMarjiDegisimi = parseFloat(outParams[0].KarMarjiDegisimi || 0);
      
      // Vergi tipi bilgisini al
      const [vergiTipi] = await pool.execute(
        'SELECT * FROM vergi_tipi WHERE VergiTipID = ?',
        [parseInt(vergiTipID)]
      );
      
      res.json({
        success: true,
        data: {
          vergiTipi: vergiTipi[0] || null,
          eskiDurum: {
            toplamMaliyet: eskiToplamMaliyet,
            netKar: eskiNetKar,
            karMarji: eskiToplamMaliyet > 0 ? ((eskiNetKar / (eskiNetKar + eskiToplamMaliyet)) * 100) : 0
          },
          yeniDurum: {
            toplamMaliyet: yeniToplamMaliyet,
            netKar: yeniNetKar,
            karMarji: yeniToplamMaliyet > 0 ? ((yeniNetKar / (yeniNetKar + yeniToplamMaliyet)) * 100) : 0
          },
          fark: {
            maliyetFarki: yeniToplamMaliyet - eskiToplamMaliyet,
            karFarki: yeniNetKar - eskiNetKar,
            karMarjiDegisimi: karMarjiDegisimi
          }
        }
      });
    } catch (spError) {
      console.error('Stored procedure hatası:', spError);
      throw new Error(`Vergi simülasyonu hatası: ${spError.message}`);
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error('Vergi simülasyon hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Vergi simülasyonu çalıştırılamadı',
      error: error.message
    });
  }
}

/**
 * Pazar Önceliklendirme Controller
 * Tüm ülkeler için pazar cazibesi skorunu hesaplar ve döner
 */
async function pazarOnceliklendirmeController(req, res) {
  try {
    // Tüm ülkeleri al
    const [ulkeler] = await pool.execute('SELECT * FROM ulkeler ORDER BY UlkeAdi');
    
    const pazarVerileri = [];
    
    // Her ülke için verileri topla
    for (const ulke of ulkeler) {
      // Talep verisi
      const [talepVerileri] = await pool.execute(
        'SELECT AVG(Talep_Ton) AS OrtalamaTalep, MAX(Talep_Ton) AS MaksimumTalep, MIN(Talep_Ton) AS MinimumTalep FROM pazar_talep_verileri WHERE UlkeAdi = ?',
        [ulke.UlkeAdi]
      );
      
      // Risk ve ekonomi verisi (en güncel)
      const [ekonomiVerileri] = await pool.execute(
        'SELECT RiskSkoru, IthalatHacmi_Ton, IhracatOrani_Yuzde FROM ulke_ekonomi_tarihsel WHERE UlkeID = ? ORDER BY Yil DESC LIMIT 1',
        [ulke.UlkeID]
      );
      
      // Lojistik maliyetleri (en düşük maliyet)
      const [lojistikVerileri] = await pool.execute(
        'SELECT MIN(BirimMaliyet_USD) AS MinMaliyet, AVG(BirimMaliyet_USD) AS OrtMaliyet, MIN(Sure_Gun) AS MinSure FROM lojistik_maliyetleri WHERE UlkeID = ?',
        [ulke.UlkeID]
      );
      
      const talep = talepVerileri[0]?.OrtalamaTalep || 0;
      const riskSkoru = ekonomiVerileri[0]?.RiskSkoru || 5.0;
      const ithalatHacmi = ekonomiVerileri[0]?.IthalatHacmi_Ton || 0;
      const lojistikMaliyet = lojistikVerileri[0]?.MinMaliyet || 500.0;
      
      // Pazar cazibesi skoru hesapla
      const pazarCazibesiSkoru = (talep / 100.0) * (10.0 - riskSkoru) / (lojistikMaliyet / 100.0);
      
      // Öncelik seviyesi belirle (skorlar genelde 1-30 arasında)
      let oncelikSeviyesi = 'DÜŞÜK';
      let oncelikRenk = '#e53e3e'; // Kırmızı
      if (pazarCazibesiSkoru >= 12) {
        oncelikSeviyesi = 'YÜKSEK';
        oncelikRenk = '#38a169'; // Yeşil
      } else if (pazarCazibesiSkoru >= 5) {
        oncelikSeviyesi = 'ORTA';
        oncelikRenk = '#f6ad55'; // Sarı
      }
      
      // Ülke koordinatları (basit bir mapping - gerçekte API'den alınabilir)
      const ulkeKoordinatlari = {
        'Türkiye': [39.0, 35.0],
        'Almanya': [51.0, 9.0],
        'Rusya': [60.0, 100.0],
        'İngiltere': [54.0, -2.0],
        'Fransa': [46.0, 2.0],
        'İtalya': [41.0, 12.0],
        'Hollanda': [52.0, 5.0],
        'ABD': [38.0, -97.0],
        'Çin': [35.0, 105.0],
        'BAE': [24.0, 54.0],
        'Birleşik Arap Emirlikleri': [24.0, 54.0],
        'Suudi Arabistan': [24.0, 45.0],
        'Irak': [33.0, 44.0],
        'Katar': [25.0, 51.0],
        'İspanya': [40.0, -3.0],
        'Yunanistan': [39.0, 22.0],
        'Mısır': [26.0, 30.0]
      };
      
      const koordinat = ulkeKoordinatlari[ulke.UlkeAdi] || [0, 0];
      
      pazarVerileri.push({
        ulkeID: ulke.UlkeID,
        ulkeAdi: ulke.UlkeAdi,
        talep: parseFloat(talep) || 0,
        riskSkoru: parseFloat(riskSkoru) || 5.0,
        lojistikMaliyet: parseFloat(lojistikMaliyet) || 500.0,
        ithalatHacmi: parseInt(ithalatHacmi) || 0,
        pazarCazibesiSkoru: parseFloat(pazarCazibesiSkoru.toFixed(2)) || 0,
        oncelikSeviyesi: oncelikSeviyesi,
        oncelikRenk: oncelikRenk,
        koordinat: {
          lat: koordinat[0],
          lon: koordinat[1]
        },
        lojistikDetay: {
          minMaliyet: parseFloat(lojistikVerileri[0]?.MinMaliyet) || 500.0,
          ortMaliyet: parseFloat(lojistikVerileri[0]?.OrtMaliyet) || 500.0,
          minSure: parseInt(lojistikVerileri[0]?.MinSure) || 0
        }
      });
    }
    
    // Skora göre sırala (yüksekten düşüğe)
    pazarVerileri.sort((a, b) => b.pazarCazibesiSkoru - a.pazarCazibesiSkoru);
    
    // Toplam istatistikler
    const toplamTalep = pazarVerileri.reduce((sum, p) => sum + p.talep, 0);
    const ortalamaRisk = pazarVerileri.reduce((sum, p) => sum + p.riskSkoru, 0) / pazarVerileri.length;
    const ortalamaLojistik = pazarVerileri.reduce((sum, p) => sum + p.lojistikMaliyet, 0) / pazarVerileri.length;
    const yuksekOncelikSayisi = pazarVerileri.filter(p => p.oncelikSeviyesi === 'YÜKSEK').length;
    
    res.json({
      success: true,
      data: pazarVerileri,
      istatistikler: {
        toplamTalep: parseFloat(toplamTalep.toFixed(2)),
        ortalamaRisk: parseFloat(ortalamaRisk.toFixed(2)),
        ortalamaLojistik: parseFloat(ortalamaLojistik.toFixed(2)),
        yuksekOncelikSayisi: yuksekOncelikSayisi,
        toplamUlkeSayisi: pazarVerileri.length
      }
    });
  } catch (error) {
    console.error('Pazar önceliklendirme hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Pazar önceliklendirme verileri alınamadı',
      error: error.message
    });
  }
}

/**
 * Pazar Detay Controller
 * Tek bir ülke için detaylı analiz döner (stored procedure kullanarak)
 */
async function pazarDetayController(req, res) {
  try {
    const { ulkeId } = req.params;
    
    if (!ulkeId || isNaN(parseInt(ulkeId))) {
      return res.status(400).json({
        success: false,
        message: 'Geçerli bir ülke ID giriniz'
      });
    }
    
    const connection = await pool.getConnection();
    try {
      // Stored procedure'ı çağır
      await connection.query(
        'CALL sp_UlkeGirisKarari(?, @p_GirisOnerisi, @p_GirisSkoru, @p_Gerekce)',
        [parseInt(ulkeId)]
      );
      
      // OUT parametrelerini al
      const [outParams] = await connection.query(
        'SELECT @p_GirisOnerisi as GirisOnerisi, @p_GirisSkoru as GirisSkoru, @p_Gerekce as Gerekce'
      );
      
      // Ülke bilgilerini al
      const [ulkeBilgisi] = await connection.execute(
        'SELECT * FROM ulkeler WHERE UlkeID = ?',
        [ulkeId]
      );
      
      if (!ulkeBilgisi || ulkeBilgisi.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Ülke bulunamadı'
        });
      }
      
      // Detaylı verileri al
      const [talepVerileri] = await connection.execute(
        'SELECT * FROM pazar_talep_verileri WHERE UlkeAdi = ? ORDER BY Yil DESC',
        [ulkeBilgisi[0].UlkeAdi]
      );
      
      const [ekonomiVerileri] = await connection.execute(
        'SELECT * FROM ulke_ekonomi_tarihsel WHERE UlkeID = ? ORDER BY Yil DESC',
        [ulkeId]
      );
      
      const [lojistikVerileri] = await connection.execute(
        'SELECT lm.*, ls.SirketAdi FROM lojistik_maliyetleri lm JOIN lojistik_sirketleri ls ON lm.SirketID = ls.SirketID WHERE lm.UlkeID = ? ORDER BY lm.BirimMaliyet_USD ASC',
        [ulkeId]
      );
      
      res.json({
        success: true,
        data: {
          ulke: ulkeBilgisi[0],
          karar: {
            girisOnerisi: outParams[0]?.GirisOnerisi || 'Bilinmiyor',
            girisSkoru: parseFloat(outParams[0]?.GirisSkoru) || 0,
            gerekce: outParams[0]?.Gerekce || ''
          },
          talepVerileri: talepVerileri,
          ekonomiVerileri: ekonomiVerileri,
          lojistikVerileri: lojistikVerileri
        }
      });
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error('Pazar detay hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Pazar detay verileri alınamadı',
      error: error.message
    });
  }
}

/**
 * Sözleşmeleri Listele Controller
 * Tüm erken sözleşmeleri getirir
 */
async function sozlesmeleriListeleController(req, res) {
  try {
    const [sozlesmeler] = await pool.execute(
      `SELECT 
        ts.SozlesmeID,
        ts.UretimAlaniID,
        ua.AlanAdi,
        ts.SozlesmeTarihi,
        ts.BirimFiyat_USD,
        ts.AvansMaliyeti_Faiz,
        ts.SozlesmeTuru,
        ua.MevcutKapasite_Ton,
        DATE_ADD(ts.SozlesmeTarihi, INTERVAL 6 MONTH) AS TahminiTeslimTarihi,
        MONTH(DATE_ADD(ts.SozlesmeTarihi, INTERVAL 6 MONTH)) AS TeslimAyi
      FROM tedarikci_sozlesmeleri ts
      JOIN uretim_alanlari ua ON ts.UretimAlaniID = ua.UretimAlaniID
      WHERE ts.SozlesmeTuru LIKE '%ERKEN%' 
         OR ts.SozlesmeTuru LIKE '%ESNEK%'
         OR ts.SozlesmeTuru LIKE '%SÖZLEŞME%'
      ORDER BY ts.SozlesmeTarihi DESC`
    );
    
    res.json({
      success: true,
      data: sozlesmeler
    });
  } catch (error) {
    console.error('Sözleşmeleri listeleme hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Sözleşmeler alınamadı',
      error: error.message
    });
  }
}

/**
 * Sözleşme Finansman Analizi Controller
 * Tek bir sözleşme için detaylı finansal analiz
 */
async function sozlesmeFinansmanController(req, res) {
  try {
    const { sozlesmeId } = req.params;
    
    if (!sozlesmeId || isNaN(parseInt(sozlesmeId))) {
      return res.status(400).json({
        success: false,
        message: 'Geçerli bir sözleşme ID giriniz'
      });
    }
    
    // Sözleşme bilgilerini al
    const [sozlesmeler] = await pool.execute(
      `SELECT 
        ts.*,
        ua.AlanAdi,
        ua.MevcutKapasite_Ton,
        DATE_ADD(ts.SozlesmeTarihi, INTERVAL 6 MONTH) AS TahminiTeslimTarihi,
        MONTH(DATE_ADD(ts.SozlesmeTarihi, INTERVAL 6 MONTH)) AS TeslimAyi
      FROM tedarikci_sozlesmeleri ts
      JOIN uretim_alanlari ua ON ts.UretimAlaniID = ua.UretimAlaniID
      WHERE ts.SozlesmeID = ?`,
      [parseInt(sozlesmeId)]
    );
    
    if (!sozlesmeler || sozlesmeler.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Sözleşme bulunamadı'
      });
    }
    
    const sozlesme = sozlesmeler[0];
    
    // Güncel kur
    const [kurVerileri] = await pool.execute(
      'SELECT DolarKuru FROM kur_tarihsel ORDER BY Tarih DESC LIMIT 1'
    );
    const guncelKur = kurVerileri[0]?.DolarKuru || 35.0;
    
    // Ortalama piyasa fiyatı (USD)
    const [piyasaFiyati] = await pool.execute(
      'SELECT AVG(TahminiSatisFiyat_USD) AS OrtalamaFiyat FROM isleme_ve_lojistik_maliyetleri WHERE UrunTuru = "TAZE"'
    );
    const ortalamaPiyasaFiyati = parseFloat(piyasaFiyati[0]?.OrtalamaFiyat) || 3.0;
    
    // Hesaplamalar
    const sabitlenenFiyat = parseFloat(sozlesme.BirimFiyat_USD) || 0;
    const kapasite = parseFloat(sozlesme.MevcutKapasite_Ton) || 0;
    const avansFaizOrani = parseFloat(sozlesme.AvansMaliyeti_Faiz) || 0;
    const hacim = kapasite * 1000; // Ton to KG
    
    const sabitlenenToplamGelir = sabitlenenFiyat * hacim;
    const piyasaToplamGelir = ortalamaPiyasaFiyati * hacim;
    const avansFaizMaliyeti = sabitlenenToplamGelir * avansFaizOrani;
    
    const netKarZarar = piyasaToplamGelir - sabitlenenToplamGelir - avansFaizMaliyeti;
    const roi = sabitlenenToplamGelir > 0 
      ? ((netKarZarar / sabitlenenToplamGelir) * 100) 
      : 0;
    
    // Break-even hesaplama (netKarZarar = 0 olan piyasa fiyatı)
    const breakEvenFiyat = sabitlenenFiyat + (sabitlenenFiyat * avansFaizOrani);
    
    // Risk senaryoları
    const riskSenaryolari = [-30, -20, -10, 0, 10, 20, 30].map(degisim => {
      const senaryoPiyasaFiyati = ortalamaPiyasaFiyati * (1 + degisim / 100);
      const senaryoGelir = senaryoPiyasaFiyati * hacim;
      const senaryoKarZarar = senaryoGelir - sabitlenenToplamGelir - avansFaizMaliyeti;
      const senaryoROI = sabitlenenToplamGelir > 0 
        ? ((senaryoKarZarar / sabitlenenToplamGelir) * 100) 
        : 0;
      
      return {
        piyasaFiyatDegisimi: degisim,
        piyasaFiyati: senaryoPiyasaFiyati,
        netKarZarar: senaryoKarZarar,
        roi: senaryoROI
      };
    });
    
    res.json({
      success: true,
      data: {
        sozlesme: {
          sozlesmeID: sozlesme.SozlesmeID,
          alanAdi: sozlesme.AlanAdi,
          sozlesmeTarihi: sozlesme.SozlesmeTarihi,
          tahminiTeslimTarihi: sozlesme.TahminiTeslimTarihi,
          teslimAyi: sozlesme.TeslimAyi,
          sozlesmeTuru: sozlesme.SozlesmeTuru
        },
        finansal: {
          sabitlenenFiyat: sabitlenenFiyat,
          ortalamaPiyasaFiyati: ortalamaPiyasaFiyati,
          kapasite: kapasite,
          hacim: hacim,
          sabitlenenToplamGelir: sabitlenenToplamGelir,
          piyasaToplamGelir: piyasaToplamGelir,
          avansFaizMaliyeti: avansFaizMaliyeti,
          netKarZarar: netKarZarar,
          roi: roi,
          breakEvenFiyat: breakEvenFiyat,
          guncelKur: guncelKur
        },
        riskSenaryolari: riskSenaryolari
      }
    });
  } catch (error) {
    console.error('Sözleşme finansman analizi hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Sözleşme finansman analizi hesaplanamadı',
      error: error.message
    });
  }
}

/**
 * Sözleşme Mevsimsel Analiz Controller
 * 12 aylık mevsimsel karlılık trendi
 */
async function sozlesmeMevsimselAnalizController(req, res) {
  try {
    const { sozlesmeId } = req.params;
    
    if (!sozlesmeId || isNaN(parseInt(sozlesmeId))) {
      return res.status(400).json({
        success: false,
        message: 'Geçerli bir sözleşme ID giriniz'
      });
    }
    
    // Sözleşme bilgilerini al
    const [sozlesmeler] = await pool.execute(
      `SELECT 
        ts.*,
        ua.MevcutKapasite_Ton
      FROM tedarikci_sozlesmeleri ts
      JOIN uretim_alanlari ua ON ts.UretimAlaniID = ua.UretimAlaniID
      WHERE ts.SozlesmeID = ?`,
      [parseInt(sozlesmeId)]
    );
    
    if (!sozlesmeler || sozlesmeler.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Sözleşme bulunamadı'
      });
    }
    
    const sozlesme = sozlesmeler[0];
    
    // Güncel kur
    const [kurVerileri] = await pool.execute(
      'SELECT DolarKuru FROM kur_tarihsel ORDER BY Tarih DESC LIMIT 1'
    );
    const guncelKur = kurVerileri[0]?.DolarKuru || 35.0;
    
    // Mevsimsel fiyat verilerini al (ortalama hal fiyatları - TL cinsinden)
    const [mevsimselFiyatlar] = await pool.execute(
      `SELECT 
        Ay,
        AVG(OrtalamaHalFiyat_TL) AS OrtalamaHalFiyat_TL
      FROM il_sezonsal_ek_veri
      GROUP BY Ay
      ORDER BY Ay`
    );
    
    // Sözleşme değerleri
    const sabitlenenFiyat = parseFloat(sozlesme.BirimFiyat_USD) || 0;
    const kapasite = parseFloat(sozlesme.MevcutKapasite_Ton) || 0;
    const avansFaizOrani = parseFloat(sozlesme.AvansMaliyeti_Faiz) || 0;
    const hacim = kapasite * 1000; // Ton to KG
    
    // 12 aylık analiz
    const aylikAnaliz = [];
    const ayIsimleri = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 
                        'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    
    for (let ay = 1; ay <= 12; ay++) {
      // Bu ayın ortalama hal fiyatını bul (TL)
      const mevsimselFiyat = mevsimselFiyatlar.find(f => f.Ay === ay);
      const halFiyatTL = parseFloat(mevsimselFiyat?.OrtalamaHalFiyat_TL) || 120.0;
      
      // TL'yi USD'ye çevir (ortalama satış fiyatı tahmini)
      // Hal fiyatı genelde düşük, satış fiyatı daha yüksek
      // Basit bir dönüşüm: Hal fiyatı / kur * 1.2 (marj)
      const tahminiPiyasaFiyati_USD = (halFiyatTL / guncelKur) * 1.2;
      
      // Hesaplamalar
      const sabitlenenGelir = sabitlenenFiyat * hacim;
      const piyasaGeliri = tahminiPiyasaFiyati_USD * hacim;
      const avansMaliyeti = sabitlenenGelir * avansFaizOrani;
      const netKarZarar = piyasaGeliri - sabitlenenGelir - avansMaliyeti;
      const karlilikYuzde = sabitlenenGelir > 0 
        ? ((netKarZarar / sabitlenenGelir) * 100) 
        : 0;
      
      // Mevsim belirleme
      let mevsim = 'NORMAL';
      if (ay === 12 || ay === 1 || ay === 2) mevsim = 'KIŞ';
      else if (ay >= 3 && ay <= 5) mevsim = 'İLKBAHAR';
      else if (ay >= 6 && ay <= 8) mevsim = 'YAZ';
      else if (ay >= 9 && ay <= 11) mevsim = 'SONBAHAR';
      
      aylikAnaliz.push({
        ay: ay,
        ayAdi: ayIsimleri[ay - 1],
        mevsim: mevsim,
        sabitlenenFiyat: sabitlenenFiyat,
        tahminiPiyasaFiyati: tahminiPiyasaFiyati_USD,
        halFiyatTL: halFiyatTL,
        sabitlenenGelir: sabitlenenGelir,
        piyasaGeliri: piyasaGeliri,
        avansMaliyeti: avansMaliyeti,
        netKarZarar: netKarZarar,
        karlilikYuzde: karlilikYuzde
      });
    }
    
    res.json({
      success: true,
      data: {
        sozlesme: {
          sozlesmeID: sozlesme.SozlesmeID,
          sabitlenenFiyat: sabitlenenFiyat,
          kapasite: kapasite,
          avansFaizOrani: avansFaizOrani
        },
        aylikAnaliz: aylikAnaliz,
        guncelKur: guncelKur
      }
    });
  } catch (error) {
    console.error('Mevsimsel analiz hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Mevsimsel analiz hesaplanamadı',
      error: error.message
    });
  }
}

/**
 * Talep Artış Trendi Controller
 * Geçmiş yıllık talep trendi ve artış oranlarını hesaplar
 */
async function talepArtisTrendiController(req, res) {
  try {
    // Yıllık toplam talep hesapla (2021-2025)
    const [yillikToplam] = await pool.execute(
      `SELECT 
        Yil,
        SUM(Talep_Ton) AS ToplamTalep
      FROM pazar_talep_verileri
      WHERE Yil BETWEEN 2021 AND 2025
      GROUP BY Yil
      ORDER BY Yil ASC`
    );
    
    // Artış oranlarını hesapla
    const trendVerileri = [];
    let oncekiTalep = null;
    
    yillikToplam.forEach((row, index) => {
      const yil = row.Yil;
      const toplamTalep = parseFloat(row.ToplamTalep) || 0;
      let artisOrani = 0;
      
      if (oncekiTalep !== null && oncekiTalep > 0) {
        artisOrani = ((toplamTalep - oncekiTalep) / oncekiTalep) * 100;
      }
      
      trendVerileri.push({
        yil: yil,
        toplamTalep: toplamTalep,
        artisOrani: parseFloat(artisOrani.toFixed(2))
      });
      
      oncekiTalep = toplamTalep;
    });
    
    // Ortalama artış oranı hesapla (2022-2025 arası)
    const artisOranlari = trendVerileri
      .filter(t => t.yil >= 2022 && t.artisOrani !== 0)
      .map(t => t.artisOrani);
    
    const ortalamaArtis = artisOranlari.length > 0
      ? artisOranlari.reduce((sum, val) => sum + val, 0) / artisOranlari.length
      : 0;
    
    // Son yıl artış oranı
    const sonYilArtis = trendVerileri[trendVerileri.length - 1]?.artisOrani || 0;
    
    res.json({
      success: true,
      data: {
        trendVerileri: trendVerileri,
        ortalamaArtisOrani: parseFloat(ortalamaArtis.toFixed(2)),
        sonYilArtisOrani: parseFloat(sonYilArtis.toFixed(2)),
        mevcutToplamTalep: trendVerileri[trendVerileri.length - 1]?.toplamTalep || 0
      }
    });
  } catch (error) {
    console.error('Talep artış trendi hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Talep artış trendi hesaplanamadı',
      error: error.message
    });
  }
}

/**
 * Talep Tahmin Controller
 * X ay sonra tahmini talep hesaplar (trend bazlı)
 */
async function talepTahminController(req, res) {
  try {
    const { ay } = req.params;
    const tahminSuresi = parseInt(ay) || 6;
    
    // Geçmiş trend verilerini al
    const [yillikToplam] = await pool.execute(
      `SELECT 
        Yil,
        SUM(Talep_Ton) AS ToplamTalep
      FROM pazar_talep_verileri
      WHERE Yil BETWEEN 2021 AND 2025
      GROUP BY Yil
      ORDER BY Yil ASC`
    );
    
    // Artış oranlarını hesapla
    const artisOranlari = [];
    let oncekiTalep = null;
    
    yillikToplam.forEach((row) => {
      const toplamTalep = parseFloat(row.ToplamTalep) || 0;
      if (oncekiTalep !== null && oncekiTalep > 0) {
        const artis = ((toplamTalep - oncekiTalep) / oncekiTalep) * 100;
        artisOranlari.push(artis);
      }
      oncekiTalep = toplamTalep;
    });
    
    // Ortalama artış oranı
    const ortalamaArtis = artisOranlari.length > 0
      ? artisOranlari.reduce((sum, val) => sum + val, 0) / artisOranlari.length
      : 0;
    
    // Mevcut toplam talep (2025)
    const mevcutTalep = parseFloat(yillikToplam[yillikToplam.length - 1]?.ToplamTalep) || 0;
    
    // Tahmin hesapla (linear projection)
    const tahminiTalep = mevcutTalep * (1 + (ortalamaArtis / 100) * (tahminSuresi / 12));
    
    // Gelecek aylar için detaylı tahmin (6 ay için)
    const gelecekAylar = [];
    const ayIsimleri = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 
                       'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    
    for (let i = 1; i <= Math.min(tahminSuresi, 12); i++) {
      const ayTahmini = mevcutTalep * (1 + (ortalamaArtis / 100) * (i / 12));
      const ayIndex = (new Date().getMonth() + i) % 12;
      gelecekAylar.push({
        ay: i,
        ayAdi: ayIsimleri[ayIndex],
        tahminiTalep: parseFloat(ayTahmini.toFixed(2))
      });
    }
    
    res.json({
      success: true,
      data: {
        tahminSuresi: tahminSuresi,
        mevcutTalep: mevcutTalep,
        ortalamaArtisOrani: parseFloat(ortalamaArtis.toFixed(2)),
        tahminiTalep: parseFloat(tahminiTalep.toFixed(2)),
        gelecekAylar: gelecekAylar
      }
    });
  } catch (error) {
    console.error('Talep tahmin hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Talep tahmini hesaplanamadı',
      error: error.message
    });
  }
}

/**
 * Üretim Artışı Controller
 * Gerekli üretim artışını hesaplar
 */
async function uretimArtisiController(req, res) {
  try {
    const { tahminSuresi } = req.query;
    const ay = parseInt(tahminSuresi) || 6;
    
    // Mevcut kapasite toplamı
    const [kapasiteVerileri] = await pool.execute(
      'SELECT SUM(MevcutKapasite_Ton) AS ToplamKapasite FROM uretim_alanlari'
    );
    const mevcutKapasite = parseFloat(kapasiteVerileri[0]?.ToplamKapasite) || 0;
    
    // Talep tahmini al
    const [yillikToplam] = await pool.execute(
      `SELECT 
        Yil,
        SUM(Talep_Ton) AS ToplamTalep
      FROM pazar_talep_verileri
      WHERE Yil BETWEEN 2021 AND 2025
      GROUP BY Yil
      ORDER BY Yil ASC`
    );
    
    // Artış oranı hesapla
    const artisOranlari = [];
    let oncekiTalep = null;
    
    yillikToplam.forEach((row) => {
      const toplamTalep = parseFloat(row.ToplamTalep) || 0;
      if (oncekiTalep !== null && oncekiTalep > 0) {
        const artis = ((toplamTalep - oncekiTalep) / oncekiTalep) * 100;
        artisOranlari.push(artis);
      }
      oncekiTalep = toplamTalep;
    });
    
    const ortalamaArtis = artisOranlari.length > 0
      ? artisOranlari.reduce((sum, val) => sum + val, 0) / artisOranlari.length
      : 0;
    
    const mevcutTalep = parseFloat(yillikToplam[yillikToplam.length - 1]?.ToplamTalep) || 0;
    const tahminiTalep = mevcutTalep * (1 + (ortalamaArtis / 100) * (ay / 12));
    
    // Gerekli artış
    const gerekliArtis = Math.max(0, tahminiTalep - mevcutKapasite);
    const kapasiteYeterlilik = mevcutKapasite > 0 
      ? (tahminiTalep / mevcutKapasite) * 100 
      : 0;
    
    res.json({
      success: true,
      data: {
        mevcutKapasite: mevcutKapasite,
        mevcutTalep: mevcutTalep,
        tahminiTalep: parseFloat(tahminiTalep.toFixed(2)),
        gerekliArtis: parseFloat(gerekliArtis.toFixed(2)),
        kapasiteYeterlilik: parseFloat(kapasiteYeterlilik.toFixed(2)),
        ortalamaArtisOrani: parseFloat(ortalamaArtis.toFixed(2))
      }
    });
  } catch (error) {
    console.error('Üretim artışı hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Üretim artışı hesaplanamadı',
      error: error.message
    });
  }
}

/**
 * Yeni Ülke Senaryosu Controller
 * Seçilen ülke(ler) için ek kapasite ihtiyacını hesaplar
 */
async function yeniUlkeSenaryoController(req, res) {
  try {
    const { ulkeIds, tahminSuresi } = req.body;
    const ay = parseInt(tahminSuresi) || 6;
    
    if (!ulkeIds || !Array.isArray(ulkeIds) || ulkeIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'En az bir ülke seçmelisiniz'
      });
    }
    
    // Ülke isimlerini al
    const placeholders = ulkeIds.map(() => '?').join(',');
    const [ulkeler] = await pool.execute(
      `SELECT UlkeID, UlkeAdi FROM ulkeler WHERE UlkeID IN (${placeholders})`,
      ulkeIds
    );
    
    // Her ülke için talep verilerini al
    const ulkeTalepleri = [];
    let toplamYeniTalep = 0;
    
    for (const ulke of ulkeler) {
      const [talepVerileri] = await pool.execute(
        'SELECT Talep_Ton FROM pazar_talep_verileri WHERE UlkeAdi = ? AND Yil = 2025 ORDER BY TalepID DESC LIMIT 1',
        [ulke.UlkeAdi]
      );
      
      const mevcutTalep = parseFloat(talepVerileri[0]?.Talep_Ton) || 0;
      
      // Ortalama artış oranını al
      const [yillikToplam] = await pool.execute(
        `SELECT 
          Yil,
          SUM(Talep_Ton) AS ToplamTalep
        FROM pazar_talep_verileri
        WHERE Yil BETWEEN 2021 AND 2025
        GROUP BY Yil
        ORDER BY Yil ASC`
      );
      
      const artisOranlari = [];
      let oncekiTalep = null;
      yillikToplam.forEach((row) => {
        const toplamTalep = parseFloat(row.ToplamTalep) || 0;
        if (oncekiTalep !== null && oncekiTalep > 0) {
          const artis = ((toplamTalep - oncekiTalep) / oncekiTalep) * 100;
          artisOranlari.push(artis);
        }
        oncekiTalep = toplamTalep;
      });
      
      const ortalamaArtis = artisOranlari.length > 0
        ? artisOranlari.reduce((sum, val) => sum + val, 0) / artisOranlari.length
        : 0;
      
      // Tahmin hesapla
      const tahminiTalep = mevcutTalep * (1 + (ortalamaArtis / 100) * (ay / 12));
      
      ulkeTalepleri.push({
        ulkeID: ulke.UlkeID,
        ulkeAdi: ulke.UlkeAdi,
        mevcutTalep: mevcutTalep,
        tahminiTalep: parseFloat(tahminiTalep.toFixed(2))
      });
      
      toplamYeniTalep += tahminiTalep;
    }
    
    // Trend bazlı artış ihtiyacını al
    const [kapasiteVerileri] = await pool.execute(
      'SELECT SUM(MevcutKapasite_Ton) AS ToplamKapasite FROM uretim_alanlari'
    );
    const mevcutKapasite = parseFloat(kapasiteVerileri[0]?.ToplamKapasite) || 0;
    
    const [yillikToplam] = await pool.execute(
      `SELECT 
        Yil,
        SUM(Talep_Ton) AS ToplamTalep
      FROM pazar_talep_verileri
      WHERE Yil BETWEEN 2021 AND 2025
      GROUP BY Yil
      ORDER BY Yil ASC`
    );
    
    const mevcutToplamTalep = parseFloat(yillikToplam[yillikToplam.length - 1]?.ToplamTalep) || 0;
    const artisOranlari = [];
    let oncekiTalep = null;
    yillikToplam.forEach((row) => {
      const toplamTalep = parseFloat(row.ToplamTalep) || 0;
      if (oncekiTalep !== null && oncekiTalep > 0) {
        const artis = ((toplamTalep - oncekiTalep) / oncekiTalep) * 100;
        artisOranlari.push(artis);
      }
      oncekiTalep = toplamTalep;
    });
    
    const ortalamaArtis = artisOranlari.length > 0
      ? artisOranlari.reduce((sum, val) => sum + val, 0) / artisOranlari.length
      : 0;
    
    const trendTahminiTalep = mevcutToplamTalep * (1 + (ortalamaArtis / 100) * (ay / 12));
    const trendArtis = Math.max(0, trendTahminiTalep - mevcutKapasite);
    
    // Senaryolar
    const senaryolar = [
      {
        senaryoAdi: 'Sadece Trend Artışı',
        gerekliKapasite: parseFloat((mevcutKapasite + trendArtis).toFixed(2)),
        ekKapasite: parseFloat(trendArtis.toFixed(2))
      },
      {
        senaryoAdi: `Trend + ${ulkeler.map(u => u.UlkeAdi).join(', ')}`,
        gerekliKapasite: parseFloat((mevcutKapasite + trendArtis + toplamYeniTalep).toFixed(2)),
        ekKapasite: parseFloat((trendArtis + toplamYeniTalep).toFixed(2))
      }
    ];
    
    res.json({
      success: true,
      data: {
        mevcutKapasite: mevcutKapasite,
        trendArtis: parseFloat(trendArtis.toFixed(2)),
        yeniUlkeTalepleri: ulkeTalepleri,
        toplamYeniTalep: parseFloat(toplamYeniTalep.toFixed(2)),
        toplamGerekliArtis: parseFloat((trendArtis + toplamYeniTalep).toFixed(2)),
        senaryolar: senaryolar
      }
    });
  } catch (error) {
    console.error('Yeni ülke senaryosu hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Yeni ülke senaryosu hesaplanamadı',
      error: error.message
    });
  }
}

/**
 * Mevsimsel Pattern Controller
 * 12 aylık mevsimsel talep pattern'ini hesaplar
 */
async function mevsimselPatternController(req, res) {
  try {
    // İl bazlı sezonsal verilerden ortalama al
    const [mevsimselVeriler] = await pool.execute(
      `SELECT 
        Ay,
        AVG(TahminiTalep_Ton) AS OrtalamaTalep
      FROM il_sezonsal_ek_veri
      GROUP BY Ay
      ORDER BY Ay ASC`
    );
    
    const pattern = mevsimselVeriler.map(row => ({
      ay: row.Ay,
      ayAdi: ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
              'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'][row.Ay - 1],
      ortalamaTalep: parseFloat(row.OrtalamaTalep) || 0
    }));
    
    res.json({
      success: true,
      data: pattern
    });
  } catch (error) {
    console.error('Mevsimsel pattern hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Mevsimsel pattern hesaplanamadı',
      error: error.message
    });
  }
}

/**
 * Kapasite Özet Controller
 * Mevcut kapasite özetini döner
 */
async function kapasiteOzetController(req, res) {
  try {
    const [kapasiteVerileri] = await pool.execute(
      `SELECT 
        SUM(MevcutKapasite_Ton) AS ToplamKapasite,
        COUNT(*) AS UretimAlaniSayisi,
        AVG(KaliteSkoru) AS OrtalamaKalite,
        AVG(RiskSkoru) AS OrtalamaRisk
      FROM uretim_alanlari`
    );
    
    const [detayliKapasite] = await pool.execute(
      'SELECT UretimAlaniID, AlanAdi, MevcutKapasite_Ton, KaliteSkoru, RiskSkoru FROM uretim_alanlari'
    );
    
    res.json({
      success: true,
      data: {
        toplamKapasite: parseFloat(kapasiteVerileri[0]?.ToplamKapasite) || 0,
        uretimAlaniSayisi: parseInt(kapasiteVerileri[0]?.UretimAlaniSayisi) || 0,
        ortalamaKalite: parseFloat(kapasiteVerileri[0]?.OrtalamaKalite) || 0,
        ortalamaRisk: parseFloat(kapasiteVerileri[0]?.OrtalamaRisk) || 0,
        detayliKapasite: detayliKapasite.map(row => ({
          uretimAlaniID: row.UretimAlaniID,
          alanAdi: row.AlanAdi,
          kapasite: parseFloat(row.MevcutKapasite_Ton) || 0,
          kaliteSkoru: parseFloat(row.KaliteSkoru) || 0,
          riskSkoru: parseFloat(row.RiskSkoru) || 0
        }))
      }
    });
  } catch (error) {
    console.error('Kapasite özet hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Kapasite özeti alınamadı',
      error: error.message
    });
  }
}

/**
 * Türkiye Talep Trendi Controller
 * Türkiye'nin geçmiş 5 yıllık talep trendini analiz eder
 */
async function turkiyeTalepTrendiController(req, res) {
  try {
    const [trendVerileri] = await pool.execute(
      `SELECT 
        Yil,
        Talep_Ton
      FROM pazar_talep_verileri
      WHERE UlkeAdi = 'Türkiye'
        AND Yil BETWEEN 2021 AND 2025
      ORDER BY Yil ASC`
    );
    
    const trend = trendVerileri.map((row, index) => {
      const mevcutTalep = parseFloat(row.Talep_Ton) || 0;
      const oncekiYilTalep = index > 0 ? parseFloat(trendVerileri[index - 1].Talep_Ton) : null;
      const artisOrani = oncekiYilTalep && oncekiYilTalep > 0 
        ? ((mevcutTalep - oncekiYilTalep) / oncekiYilTalep) * 100 
        : 0;
      
      return {
        yil: row.Yil,
        talep: mevcutTalep,
        artisOrani: parseFloat(artisOrani.toFixed(2))
      };
    });
    
    // Ortalama artış oranı hesapla
    const artisOranlari = trend
      .filter(t => t.artisOrani > 0)
      .map(t => t.artisOrani);
    const ortalamaArtis = artisOranlari.length > 0
      ? artisOranlari.reduce((sum, val) => sum + val, 0) / artisOranlari.length
      : 0;
    
    res.json({
      success: true,
      data: {
        trend: trend,
        ortalamaArtisOrani: parseFloat(ortalamaArtis.toFixed(2)),
        sonYilTalep: trend[trend.length - 1]?.talep || 0
      }
    });
  } catch (error) {
    console.error('Türkiye talep trendi hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Türkiye talep trendi alınamadı',
      error: error.message
    });
  }
}

/**
 * Talep Tahmini Controller
 * Gelecek dönem için talep tahmini yapar (6 ay veya 1 yıl)
 */
async function talepTahminiController(req, res) {
  try {
    const { donem } = req.query; // '6ay' veya '1yil'
    const aySayisi = donem === '1yil' ? 12 : 6;
    
    // Geçmiş 5 yıl verilerini al
    const [gecmisVeriler] = await pool.execute(
      `SELECT Yil, Talep_Ton
       FROM pazar_talep_verileri
       WHERE UlkeAdi = 'Türkiye'
         AND Yil BETWEEN 2021 AND 2025
       ORDER BY Yil ASC`
    );
    
    if (gecmisVeriler.length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Yeterli geçmiş veri bulunamadı'
      });
    }
    
    // Son yılın değeri (2025)
    const sonYilTalep = parseFloat(gecmisVeriler[gecmisVeriler.length - 1].Talep_Ton);
    
    // Yıllık artış oranlarını hesapla
    const artisOranlari = [];
    for (let i = 1; i < gecmisVeriler.length; i++) {
      const oncekiTalep = parseFloat(gecmisVeriler[i - 1].Talep_Ton);
      const mevcutTalep = parseFloat(gecmisVeriler[i].Talep_Ton);
      if (oncekiTalep > 0) {
        const artisOrani = ((mevcutTalep - oncekiTalep) / oncekiTalep) * 100;
        artisOranlari.push(artisOrani);
      }
    }
    
    // Ortalama yıllık artış oranı
    const ortalamaArtisOrani = artisOranlari.length > 0
      ? artisOranlari.reduce((sum, val) => sum + val, 0) / artisOranlari.length
      : 0;
    
    // Mevsimsel dağılımı al (12 aylık ortalama)
    const [mevsimselVeriler] = await pool.execute(
      `SELECT 
        Ay,
        AVG(TahminiTalep_Ton) AS OrtalamaTalep
      FROM il_sezonsal_ek_veri
      GROUP BY Ay
      ORDER BY Ay ASC`
    );
    
    // Yıllık toplam mevsimsel talep (normalizasyon için)
    const toplamMevsimselTalep = mevsimselVeriler.reduce((sum, row) => {
      return sum + (parseFloat(row.OrtalamaTalep) || 0);
    }, 0);
    
    // Şu anki ay (örnek: Aralık 2025 = 12. ay)
    const simdikiAy = new Date().getMonth() + 1; // 1-12 arası
    const gelecekAylar = [];
    
    // Gelecek ayları hesapla
    for (let i = 1; i <= aySayisi; i++) {
      let gelecekAy = (simdikiAy + i - 1) % 12;
      if (gelecekAy === 0) gelecekAy = 12;
      gelecekAylar.push(gelecekAy);
    }
    
    // Gelecek ayların mevsimsel toplam talebini hesapla
    let gelecekAylarToplamTalep = 0;
    gelecekAylar.forEach(ay => {
      const mevsimselVeri = mevsimselVeriler.find(v => v.Ay === ay);
      if (mevsimselVeri) {
        gelecekAylarToplamTalep += parseFloat(mevsimselVeri.OrtalamaTalep) || 0;
      }
    });
    
    // Mevsimsel oran (gelecek ayların yıllık toplam içindeki payı)
    const mevsimselOran = toplamMevsimselTalep > 0 
      ? gelecekAylarToplamTalep / toplamMevsimselTalep 
      : (aySayisi / 12); // Eğer mevsimsel veri yoksa eşit dağılım
    
    // Trend bazlı yıllık tahmin
    const yillikTahmin = sonYilTalep * (1 + (ortalamaArtisOrani / 100));
    
    // Mevsimsel bazlı tahmin: yıllık tahmin × mevsimsel oran
    const tahminiTalep = yillikTahmin * mevsimselOran;
    
    res.json({
      success: true,
      data: {
        donem: donem,
        mevcutTalep: parseFloat(sonYilTalep.toFixed(2)),
        tahminiTalep: parseFloat(Math.max(0, tahminiTalep).toFixed(2)),
        ortalamaArtisOrani: parseFloat(ortalamaArtisOrani.toFixed(2)),
        mevsimselOran: parseFloat((mevsimselOran * 100).toFixed(2)),
        yillikTahmin: parseFloat(yillikTahmin.toFixed(2)),
        gelecekAylar: gelecekAylar
      }
    });
  } catch (error) {
    console.error('Talep tahmini hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Talep tahmini hesaplanamadı',
      error: error.message
    });
  }
}

/**
 * Kapasite Analizi Controller
 * Mevcut üretim kapasitesini analiz eder
 */
async function kapasiteAnaliziController(req, res) {
  try {
    // Toplam kapasite
    const [toplamKapasite] = await pool.execute(
      `SELECT 
        SUM(MevcutKapasite_Ton) AS ToplamKapasite,
        SUM(UretimAlani_m2) AS ToplamAlan,
        AVG(Maliyet_USD) AS OrtalamaMaliyet,
        COUNT(*) AS AlanSayisi
      FROM uretim_alanlari`
    );
    
    // Detaylı alan bilgileri
    const [alanDetaylari] = await pool.execute(
      `SELECT 
        UretimAlaniID,
        AlanAdi,
        MevcutKapasite_Ton,
        UretimAlani_m2,
        Maliyet_USD,
        KaliteSkoru,
        RiskSkoru
      FROM uretim_alanlari
      ORDER BY MevcutKapasite_Ton DESC`
    );
    
    res.json({
      success: true,
      data: {
        toplamKapasite: parseFloat(toplamKapasite[0]?.ToplamKapasite) || 0,
        toplamAlan: parseFloat(toplamKapasite[0]?.ToplamAlan) || 0,
        ortalamaMaliyet: parseFloat(toplamKapasite[0]?.OrtalamaMaliyet) || 0,
        alanSayisi: parseInt(toplamKapasite[0]?.AlanSayisi) || 0,
        alanDetaylari: alanDetaylari.map(alan => ({
          alanID: alan.UretimAlaniID,
          alanAdi: alan.AlanAdi,
          kapasite: parseFloat(alan.MevcutKapasite_Ton) || 0,
          alan: parseFloat(alan.UretimAlani_m2) || 0,
          maliyet: parseFloat(alan.Maliyet_USD) || 0,
          kaliteSkoru: parseFloat(alan.KaliteSkoru) || 0,
          riskSkoru: parseFloat(alan.RiskSkoru) || 0
        }))
      }
    });
  } catch (error) {
    console.error('Kapasite analizi hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Kapasite analizi alınamadı',
      error: error.message
    });
  }
}

/**
 * Kapasite İhtiyacı Controller
 * Tahmini talep için gerekli kapasite ihtiyacını hesaplar
 */
async function kapasiteIhtiyaciController(req, res) {
  try {
    const { tahminiTalep } = req.query;
    const tahmin = parseFloat(tahminiTalep) || 0;
    
    if (tahmin <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Geçerli bir tahmini talep değeri giriniz'
      });
    }
    
    // Mevcut kapasite
    const [kapasiteVerileri] = await pool.execute(
      'SELECT SUM(MevcutKapasite_Ton) AS ToplamKapasite FROM uretim_alanlari'
    );
    const mevcutKapasite = parseFloat(kapasiteVerileri[0]?.ToplamKapasite) || 0;
    
    // Kapasite ihtiyacı (güvenlik marjı %10)
    const gerekliKapasite = tahmin * 1.1;
    const kapasiteAcigi = Math.max(0, gerekliKapasite - mevcutKapasite);
    const kapasiteFazlasi = Math.max(0, mevcutKapasite - gerekliKapasite);
    const kapasiteYeterlilik = mevcutKapasite > 0 
      ? (tahmin / mevcutKapasite) * 100 
      : 0;
    
    res.json({
      success: true,
      data: {
        mevcutKapasite: parseFloat(mevcutKapasite.toFixed(2)),
        tahminiTalep: parseFloat(tahmin.toFixed(2)),
        gerekliKapasite: parseFloat(gerekliKapasite.toFixed(2)),
        kapasiteAcigi: parseFloat(kapasiteAcigi.toFixed(2)),
        kapasiteFazlasi: parseFloat(kapasiteFazlasi.toFixed(2)),
        kapasiteYeterlilik: parseFloat(kapasiteYeterlilik.toFixed(2))
      }
    });
  } catch (error) {
    console.error('Kapasite ihtiyacı hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Kapasite ihtiyacı hesaplanamadı',
      error: error.message
    });
  }
}

/**
 * Arsa Önerisi Controller
 * Gerekli kapasite için arsa genişletme önerisi yapar
 */
async function arsaOnerisiController(req, res) {
  try {
    const { gerekliKapasite } = req.query;
    const gerekliKap = parseFloat(gerekliKapasite) || 0;
    
    if (gerekliKap <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Geçerli bir gerekli kapasite değeri giriniz'
      });
    }
    
    // Mevcut alan/kapasite oranını hesapla
    const [oranVerileri] = await pool.execute(
      `SELECT 
        SUM(UretimAlani_m2) AS ToplamAlan,
        SUM(MevcutKapasite_Ton) AS ToplamKapasite
      FROM uretim_alanlari`
    );
    
    const toplamAlan = parseFloat(oranVerileri[0]?.ToplamAlan) || 0;
    const toplamKapasite = parseFloat(oranVerileri[0]?.ToplamKapasite) || 0;
    const m2PerTon = toplamKapasite > 0 ? toplamAlan / toplamKapasite : 0;
    
    // Gerekli yeni alan
    const gerekliYeniAlan = gerekliKap * m2PerTon;
    
    // Ortalama maliyet (ton başına)
    const [maliyetVerileri] = await pool.execute(
      `SELECT AVG(Maliyet_USD) AS OrtalamaMaliyet
       FROM uretim_alanlari`
    );
    const ortalamaMaliyet = parseFloat(maliyetVerileri[0]?.OrtalamaMaliyet) || 0;
    const tahminiMaliyet = gerekliKap * ortalamaMaliyet;
    
    res.json({
      success: true,
      data: {
        gerekliKapasite: parseFloat(gerekliKap.toFixed(2)),
        gerekliYeniAlan: parseFloat(gerekliYeniAlan.toFixed(2)),
        m2PerTon: parseFloat(m2PerTon.toFixed(2)),
        tahminiMaliyet: parseFloat(tahminiMaliyet.toFixed(2)),
        ortalamaMaliyetPerTon: parseFloat(ortalamaMaliyet.toFixed(2))
      }
    });
  } catch (error) {
    console.error('Arsa önerisi hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Arsa önerisi hesaplanamadı',
      error: error.message
    });
  }
}

/**
 * Senaryo Analizi Controller
 * Farklı kapasite artış senaryolarını analiz eder
 */
async function senaryoAnaliziController(req, res) {
  try {
    const { artisYuzdesi } = req.query;
    const artis = parseFloat(artisYuzdesi) || 0;
    
    // Mevcut kapasite
    const [kapasiteVerileri] = await pool.execute(
      'SELECT SUM(MevcutKapasite_Ton) AS ToplamKapasite FROM uretim_alanlari'
    );
    const mevcutKapasite = parseFloat(kapasiteVerileri[0]?.ToplamKapasite) || 0;
    
    // Senaryo kapasitesi
    const senaryoKapasitesi = mevcutKapasite * (1 + artis / 100);
    const ekKapasite = senaryoKapasitesi - mevcutKapasite;
    
    // Ortalama maliyet
    const [maliyetVerileri] = await pool.execute(
      'SELECT AVG(Maliyet_USD) AS OrtalamaMaliyet FROM uretim_alanlari'
    );
    const ortalamaMaliyet = parseFloat(maliyetVerileri[0]?.OrtalamaMaliyet) || 0;
    const ekMaliyet = ekKapasite * ortalamaMaliyet;
    
    // Alan ihtiyacı
    const [alanVerileri] = await pool.execute(
      `SELECT 
        SUM(UretimAlani_m2) AS ToplamAlan,
        SUM(MevcutKapasite_Ton) AS ToplamKapasite
      FROM uretim_alanlari`
    );
    const toplamAlan = parseFloat(alanVerileri[0]?.ToplamAlan) || 0;
    const toplamKapasite = parseFloat(alanVerileri[0]?.ToplamKapasite) || 0;
    const m2PerTon = toplamKapasite > 0 ? toplamAlan / toplamKapasite : 0;
    const gerekliYeniAlan = ekKapasite * m2PerTon;
    
    res.json({
      success: true,
      data: {
        senaryoAdi: `%${artis} Kapasite Artışı`,
        mevcutKapasite: parseFloat(mevcutKapasite.toFixed(2)),
        senaryoKapasitesi: parseFloat(senaryoKapasitesi.toFixed(2)),
        ekKapasite: parseFloat(ekKapasite.toFixed(2)),
        ekMaliyet: parseFloat(ekMaliyet.toFixed(2)),
        gerekliYeniAlan: parseFloat(gerekliYeniAlan.toFixed(2)),
        m2PerTon: parseFloat(m2PerTon.toFixed(2))
      }
    });
  } catch (error) {
    console.error('Senaryo analizi hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Senaryo analizi hesaplanamadı',
      error: error.message
    });
  }
}

/**
 * Ülke Talep Listesi Controller
 * Tüm ülkelerin talep verilerini listeler
 */
async function ulkeTalepListesiController(req, res) {
  try {
    const [ulkeler] = await pool.execute(
      `SELECT 
        u.UlkeID,
        u.UlkeAdi,
        COALESCE(p2025.Talep_Ton, 0) AS Talep2025,
        COALESCE(p2024.Talep_Ton, 0) AS Talep2024,
        CASE 
          WHEN p2024.Talep_Ton > 0 
          THEN ROUND(((p2025.Talep_Ton - p2024.Talep_Ton) / p2024.Talep_Ton) * 100, 2)
          ELSE 0
        END AS ArtisOrani
      FROM ulkeler u
      LEFT JOIN pazar_talep_verileri p2025 ON p2025.UlkeID = u.UlkeID AND p2025.Yil = 2025
      LEFT JOIN pazar_talep_verileri p2024 ON p2024.UlkeID = u.UlkeID AND p2024.Yil = 2024
      WHERE u.UlkeAdi != 'Türkiye'
      ORDER BY Talep2025 DESC`
    );
    
    res.json({
      success: true,
      data: ulkeler.map(u => ({
        ulkeId: u.UlkeID,
        ulkeAdi: u.UlkeAdi,
        talep2025: parseFloat(u.Talep2025) || 0,
        talep2024: parseFloat(u.Talep2024) || 0,
        artisOrani: parseFloat(u.ArtisOrani) || 0
      }))
    });
  } catch (error) {
    console.error('Ülke talep listesi hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Ülke talep listesi alınamadı',
      error: error.message
    });
  }
}

/**
 * Yeni Pazar Senaryo Controller
 * Seçilen ülkeler için toplam talep ve kapasite analizi
 */
async function yeniPazarSenaryoController(req, res) {
  try {
    const { ulkeIdler } = req.body; // Array: [1, 2, 3]
    
    if (!ulkeIdler || ulkeIdler.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'En az bir ülke seçilmelidir'
      });
    }
    
    // Türkiye mevcut talebi
    const [turkiyeTalep] = await pool.execute(
      `SELECT Talep_Ton FROM pazar_talep_verileri 
       WHERE UlkeAdi = 'Türkiye' AND Yil = 2025`
    );
    const turkiyeTalep2025 = parseFloat(turkiyeTalep[0]?.Talep_Ton) || 0;
    
    // Seçili ülkelerin toplam talebi
    const placeholders = ulkeIdler.map(() => '?').join(',');
    const [ulkeTalepleri] = await pool.execute(
      `SELECT 
        u.UlkeAdi,
        COALESCE(p.Talep_Ton, 0) AS Talep_Ton
      FROM ulkeler u
      LEFT JOIN pazar_talep_verileri p ON p.UlkeID = u.UlkeID AND p.Yil = 2025
      WHERE u.UlkeID IN (${placeholders})`,
      ulkeIdler
    );
    
    const yeniPazarToplam = ulkeTalepleri.reduce((sum, u) => sum + (parseFloat(u.Talep_Ton) || 0), 0);
    const toplamTalep = turkiyeTalep2025 + yeniPazarToplam;
    
    // Mevcut kapasite
    const [kapasite] = await pool.execute(
      `SELECT 
        SUM(MevcutKapasite_Ton) AS ToplamKapasite,
        SUM(UretimAlani_m2) AS ToplamAlan
      FROM uretim_alanlari`
    );
    const mevcutKapasite = parseFloat(kapasite[0]?.ToplamKapasite) || 0;
    const toplamAlan = parseFloat(kapasite[0]?.ToplamAlan) || 0;
    
    // Verimlilik: m² per ton
    const verimlilik = mevcutKapasite > 0 ? toplamAlan / mevcutKapasite : 261; // 575000/2200 ≈ 261
    
    // Kapasite açığı
    const kapasiteAcigi = toplamTalep - mevcutKapasite;
    const gerekliEkAlan = kapasiteAcigi > 0 ? Math.round(kapasiteAcigi * verimlilik) : 0;
    
    res.json({
      success: true,
      data: {
        turkiyeTalep: turkiyeTalep2025,
        yeniPazarlar: ulkeTalepleri.map(u => ({
          ulkeAdi: u.UlkeAdi,
          talep: parseFloat(u.Talep_Ton) || 0
        })),
        yeniPazarToplam: yeniPazarToplam,
        toplamTalep: toplamTalep,
        mevcutKapasite: mevcutKapasite,
        kapasiteAcigi: kapasiteAcigi,
        kapasiteDurumu: kapasiteAcigi <= 0 ? 'Yeterli' : 'Yetersiz',
        gerekliEkAlan: gerekliEkAlan,
        verimlilik: Math.round(verimlilik)
      }
    });
  } catch (error) {
    console.error('Yeni pazar senaryo hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Senaryo hesaplanamadı',
      error: error.message
    });
  }
}

// ==================== SERTİFİKASYON VE KALİTE YATIRIMI ====================

/**
 * Sertifika listesini getir
 */
async function sertifikaListesiController(req, res) {
  try {
    const [sertifikalar] = await pool.execute(
      `SELECT SertifikaID, StandartAdi, Maliyet_USD, TahminiFiyatPrimi 
       FROM sertifikasyon 
       ORDER BY Maliyet_USD ASC`
    );
    
    res.json({
      success: true,
      data: sertifikalar
    });
  } catch (error) {
    console.error('Sertifika listesi hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Sertifika listesi alınamadı',
      error: error.message
    });
  }
}

/**
 * Sertifika ROI hesapla
 */
async function sertifikaROIController(req, res) {
  try {
    const { sertifikaId, yillikSatisTon, birimFiyatUSD } = req.query;
    
    if (!sertifikaId || !yillikSatisTon || !birimFiyatUSD) {
      return res.status(400).json({
        success: false,
        message: 'sertifikaId, yillikSatisTon ve birimFiyatUSD parametreleri gerekli'
      });
    }
    
    // Sertifika bilgilerini al
    const [sertifika] = await pool.execute(
      'SELECT * FROM sertifikasyon WHERE SertifikaID = ?',
      [parseInt(sertifikaId)]
    );
    
    if (sertifika.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Sertifika bulunamadı'
      });
    }
    
    const sert = sertifika[0];
    const satisTon = parseFloat(yillikSatisTon);
    const birimFiyat = parseFloat(birimFiyatUSD);
    const fiyatPrimi = parseFloat(sert.TahminiFiyatPrimi);
    const sertifikaMaliyeti = parseFloat(sert.Maliyet_USD);
    
    // Hesaplamalar
    const duzCilekGelir = satisTon * birimFiyat;
    const sertifikaliGelir = satisTon * birimFiyat * (1 + fiyatPrimi);
    const ekGelir = sertifikaliGelir - duzCilekGelir;
    const netKar = ekGelir - sertifikaMaliyeti;
    
    // Başa baş noktası (ton)
    const ekGelirPerTon = birimFiyat * fiyatPrimi;
    const basaBasTon = ekGelirPerTon > 0 ? sertifikaMaliyeti / ekGelirPerTon : 0;
    
    // ROI yüzdesi
    const roi = sertifikaMaliyeti > 0 ? ((netKar / sertifikaMaliyeti) * 100) : 0;
    
    // Amorti süresi (ay) - yıllık satışa göre
    const aylikSatis = satisTon / 12;
    const aylikEkGelir = aylikSatis * ekGelirPerTon;
    const amortiSuresiAy = aylikEkGelir > 0 ? sertifikaMaliyeti / aylikEkGelir : 999;
    
    res.json({
      success: true,
      data: {
        sertifika: {
          id: sert.SertifikaID,
          adi: sert.StandartAdi,
          maliyet: sertifikaMaliyeti,
          fiyatPrimi: fiyatPrimi * 100 // yüzde olarak
        },
        girisVerileri: {
          yillikSatisTon: satisTon,
          birimFiyatUSD: birimFiyat
        },
        hesaplamalar: {
          duzCilekGelir: parseFloat(duzCilekGelir.toFixed(2)),
          sertifikaliGelir: parseFloat(sertifikaliGelir.toFixed(2)),
          ekGelir: parseFloat(ekGelir.toFixed(2)),
          sertifikaMaliyeti: sertifikaMaliyeti,
          netKar: parseFloat(netKar.toFixed(2)),
          basaBasTon: parseFloat(basaBasTon.toFixed(2)),
          roiYuzde: parseFloat(roi.toFixed(2)),
          amortiSuresiAy: parseFloat(amortiSuresiAy.toFixed(1)),
          karliMi: netKar > 0
        }
      }
    });
  } catch (error) {
    console.error('Sertifika ROI hatası:', error);
    res.status(500).json({
      success: false,
      message: 'ROI hesaplanamadı',
      error: error.message
    });
  }
}

/**
 * Tüm sertifikaları karşılaştır
 */
async function sertifikaKarsilastirmaController(req, res) {
  try {
    const { yillikSatisTon, birimFiyatUSD } = req.query;
    
    const satisTon = parseFloat(yillikSatisTon) || 500; // default 500 ton
    const birimFiyat = parseFloat(birimFiyatUSD) || 2000; // default 2000 USD/ton
    
    // Tüm sertifikaları al
    const [sertifikalar] = await pool.execute(
      'SELECT * FROM sertifikasyon ORDER BY Maliyet_USD ASC'
    );
    
    const karsilastirma = sertifikalar.map(sert => {
      const fiyatPrimi = parseFloat(sert.TahminiFiyatPrimi);
      const sertifikaMaliyeti = parseFloat(sert.Maliyet_USD);
      
      const ekGelirPerTon = birimFiyat * fiyatPrimi;
      const toplamEkGelir = satisTon * ekGelirPerTon;
      const netKar = toplamEkGelir - sertifikaMaliyeti;
      const basaBasTon = ekGelirPerTon > 0 ? sertifikaMaliyeti / ekGelirPerTon : 0;
      const roi = sertifikaMaliyeti > 0 ? ((netKar / sertifikaMaliyeti) * 100) : 0;
      
      return {
        sertifikaId: sert.SertifikaID,
        sertifikaAdi: sert.StandartAdi,
        maliyet: sertifikaMaliyeti,
        fiyatPrimi: fiyatPrimi * 100,
        ekGelirPerTon: parseFloat(ekGelirPerTon.toFixed(2)),
        toplamEkGelir: parseFloat(toplamEkGelir.toFixed(2)),
        netKar: parseFloat(netKar.toFixed(2)),
        basaBasTon: parseFloat(basaBasTon.toFixed(2)),
        roi: parseFloat(roi.toFixed(2)),
        karliMi: netKar > 0,
        oneriSeviyesi: netKar > 5000 ? 'YÜKSEK' : netKar > 0 ? 'ORTA' : 'DÜŞÜK'
      };
    });
    
    // En karlı sertifikayı bul
    const enKarli = karsilastirma.reduce((max, s) => s.netKar > max.netKar ? s : max, karsilastirma[0]);
    
    // Düz çilek satışı (sertifikasız)
    const duzCilekGelir = satisTon * birimFiyat;
    
    res.json({
      success: true,
      data: {
        girisVerileri: {
          yillikSatisTon: satisTon,
          birimFiyatUSD: birimFiyat,
          duzCilekGelir: parseFloat(duzCilekGelir.toFixed(2))
        },
        karsilastirma: karsilastirma,
        enKarliSertifika: enKarli,
        ozet: {
          toplamSertifika: karsilastirma.length,
          karliSertifikaSayisi: karsilastirma.filter(s => s.karliMi).length
        }
      }
    });
  } catch (error) {
    console.error('Sertifika karşılaştırma hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Karşılaştırma yapılamadı',
      error: error.message
    });
  }
}

/**
 * ROI eğrisi verisi (farklı ton değerleri için)
 */
async function sertifikaROIEgrisiController(req, res) {
  try {
    const { sertifikaId, birimFiyatUSD } = req.query;
    
    if (!sertifikaId) {
      return res.status(400).json({
        success: false,
        message: 'sertifikaId parametresi gerekli'
      });
    }
    
    const birimFiyat = parseFloat(birimFiyatUSD) || 2000; // default 2000 USD/ton
    
    // Sertifika bilgilerini al
    const [sertifika] = await pool.execute(
      'SELECT * FROM sertifikasyon WHERE SertifikaID = ?',
      [parseInt(sertifikaId)]
    );
    
    if (sertifika.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Sertifika bulunamadı'
      });
    }
    
    const sert = sertifika[0];
    const fiyatPrimi = parseFloat(sert.TahminiFiyatPrimi);
    const sertifikaMaliyeti = parseFloat(sert.Maliyet_USD);
    const ekGelirPerTon = birimFiyat * fiyatPrimi;
    const basaBasTon = ekGelirPerTon > 0 ? sertifikaMaliyeti / ekGelirPerTon : 0;
    
    // Farklı ton değerleri için eğri verisi
    const tonDegerleri = [0, 50, 100, 150, 200, 300, 400, 500, 750, 1000, 1500, 2000];
    const egriVerisi = tonDegerleri.map(ton => {
      const ekGelir = ton * ekGelirPerTon;
      const netKar = ekGelir - sertifikaMaliyeti;
      return {
        ton: ton,
        ekGelir: parseFloat(ekGelir.toFixed(2)),
        netKar: parseFloat(netKar.toFixed(2)),
        karliMi: netKar > 0
      };
    });
    
    res.json({
      success: true,
      data: {
        sertifika: {
          id: sert.SertifikaID,
          adi: sert.StandartAdi,
          maliyet: sertifikaMaliyeti,
          fiyatPrimi: fiyatPrimi * 100
        },
        birimFiyat: birimFiyat,
        basaBasTon: parseFloat(basaBasTon.toFixed(2)),
        egriVerisi: egriVerisi
      }
    });
  } catch (error) {
    console.error('ROI eğrisi hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Eğri verisi oluşturulamadı',
      error: error.message
    });
  }
}

// ==================== ÜRÜN FORMU SEÇİMİ (TAZE VS DONDURULMUŞ) ====================

/**
 * Ürün formu verilerini getir
 */
async function urunFormuVerileriController(req, res) {
  try {
    const [veriler] = await pool.execute(
      `SELECT UrunTuru, TahminiSatisFiyat_USD, TransferFireOrani, IslemeVeDepolamaMaliyet_USD 
       FROM isleme_ve_lojistik_maliyetleri`
    );
    
    res.json({
      success: true,
      data: veriler
    });
  } catch (error) {
    console.error('Ürün formu verileri hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Veriler alınamadı',
      error: error.message
    });
  }
}

/**
 * Ürün formu karşılaştırma hesapla
 */
async function urunFormuKarsilastirmaController(req, res) {
  try {
    const { miktarKg } = req.query;
    const miktar = parseFloat(miktarKg) || 1000;
    
    // Verileri al
    const [veriler] = await pool.execute(
      `SELECT UrunTuru, TahminiSatisFiyat_USD, TransferFireOrani, IslemeVeDepolamaMaliyet_USD 
       FROM isleme_ve_lojistik_maliyetleri`
    );
    
    if (!veriler || veriler.length === 0) {
      console.error('isleme_ve_lojistik_maliyetleri tablosu boş');
      return res.status(404).json({
        success: false,
        message: 'Veritabanında ürün formu verileri bulunamadı. Lütfen veritabanını kontrol edin.'
      });
    }
    
    const taze = veriler.find(v => v.UrunTuru === 'TAZE' || v.UrunTuru === 'Taze');
    const dondurulmus = veriler.find(v => v.UrunTuru === 'DONDURULMUS' || v.UrunTuru === 'DONDURULMUŞ' || v.UrunTuru === 'Dondurulmus');
    
    if (!taze || !dondurulmus) {
      console.error('Ürün formu verileri bulunamadı. Mevcut veriler:', veriler.map(v => v.UrunTuru));
      return res.status(404).json({
        success: false,
        message: `Ürün formu verileri bulunamadı. Taze: ${taze ? 'Var' : 'Yok'}, Dondurulmuş: ${dondurulmus ? 'Var' : 'Yok'}`,
        availableData: veriler.map(v => v.UrunTuru)
      });
    }
    
    // Taze hesaplamaları
    const tazeFiyat = parseFloat(taze.TahminiSatisFiyat_USD);
    const tazeFireOrani = parseFloat(taze.TransferFireOrani);
    const tazeIslemeMaliyet = parseFloat(taze.IslemeVeDepolamaMaliyet_USD);
    
    const tazeFireKaybi = miktar * tazeFireOrani;
    const tazeNetMiktar = miktar * (1 - tazeFireOrani);
    const tazeBrutGelir = tazeNetMiktar * tazeFiyat;
    const tazeMaliyet = miktar * tazeIslemeMaliyet;
    const tazeNetKar = tazeBrutGelir - tazeMaliyet;
    const tazeFireDegerKaybi = tazeFireKaybi * tazeFiyat;
    
    // Dondurulmuş hesaplamaları
    const dondurulmusFiyat = parseFloat(dondurulmus.TahminiSatisFiyat_USD);
    const dondurulmusFireOrani = parseFloat(dondurulmus.TransferFireOrani);
    const dondurulmusIslemeMaliyet = parseFloat(dondurulmus.IslemeVeDepolamaMaliyet_USD);
    
    const dondurulmusFireKaybi = miktar * dondurulmusFireOrani;
    const dondurulmusNetMiktar = miktar * (1 - dondurulmusFireOrani);
    const dondurulmusBrutGelir = dondurulmusNetMiktar * dondurulmusFiyat;
    const dondurulmusMaliyet = miktar * dondurulmusIslemeMaliyet;
    const dondurulmusNetKar = dondurulmusBrutGelir - dondurulmusMaliyet;
    const dondurulmusFireDegerKaybi = dondurulmusFireKaybi * dondurulmusFiyat;
    
    // Farklar
    const karFarki = dondurulmusNetKar - tazeNetKar;
    const fireFarki = tazeFireKaybi - dondurulmusFireKaybi;
    const maliyetFarki = dondurulmusMaliyet - tazeMaliyet;
    
    // Öneri
    let oneri = '';
    let oneriSeviyesi = '';
    if (karFarki > 0) {
      oneri = 'DONDURULMUŞ';
      oneriSeviyesi = karFarki > 500 ? 'GÜÇLÜ' : 'HAFİF';
    } else {
      oneri = 'TAZE';
      oneriSeviyesi = Math.abs(karFarki) > 500 ? 'GÜÇLÜ' : 'HAFİF';
    }
    
    res.json({
      success: true,
      data: {
        miktar: miktar,
        taze: {
          fiyat: tazeFiyat,
          fireOrani: tazeFireOrani * 100,
          islemeMaliyet: tazeIslemeMaliyet,
          fireKaybi: parseFloat(tazeFireKaybi.toFixed(2)),
          fireDegerKaybi: parseFloat(tazeFireDegerKaybi.toFixed(2)),
          netMiktar: parseFloat(tazeNetMiktar.toFixed(2)),
          brutGelir: parseFloat(tazeBrutGelir.toFixed(2)),
          toplamMaliyet: parseFloat(tazeMaliyet.toFixed(2)),
          netKar: parseFloat(tazeNetKar.toFixed(2))
        },
        dondurulmus: {
          fiyat: dondurulmusFiyat,
          fireOrani: dondurulmusFireOrani * 100,
          islemeMaliyet: dondurulmusIslemeMaliyet,
          fireKaybi: parseFloat(dondurulmusFireKaybi.toFixed(2)),
          fireDegerKaybi: parseFloat(dondurulmusFireDegerKaybi.toFixed(2)),
          netMiktar: parseFloat(dondurulmusNetMiktar.toFixed(2)),
          brutGelir: parseFloat(dondurulmusBrutGelir.toFixed(2)),
          toplamMaliyet: parseFloat(dondurulmusMaliyet.toFixed(2)),
          netKar: parseFloat(dondurulmusNetKar.toFixed(2))
        },
        karsilastirma: {
          karFarki: parseFloat(karFarki.toFixed(2)),
          fireFarki: parseFloat(fireFarki.toFixed(2)),
          maliyetFarki: parseFloat(maliyetFarki.toFixed(2)),
          oneri: oneri,
          oneriSeviyesi: oneriSeviyesi
        }
      }
    });
  } catch (error) {
    console.error('Ürün formu karşılaştırma hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Karşılaştırma yapılamadı',
      error: error.message
    });
  }
}

/**
 * Miktar bazlı kar eğrisi
 */
async function urunFormuKarEgrisiController(req, res) {
  try {
    // Verileri al
    const [veriler] = await pool.execute(
      `SELECT UrunTuru, TahminiSatisFiyat_USD, TransferFireOrani, IslemeVeDepolamaMaliyet_USD 
       FROM isleme_ve_lojistik_maliyetleri`
    );
    
    const taze = veriler.find(v => v.UrunTuru === 'TAZE');
    const dondurulmus = veriler.find(v => v.UrunTuru === 'DONDURULMUS');
    
    if (!taze || !dondurulmus) {
      return res.status(404).json({
        success: false,
        message: 'Ürün formu verileri bulunamadı'
      });
    }
    
    const tazeFiyat = parseFloat(taze.TahminiSatisFiyat_USD);
    const tazeFireOrani = parseFloat(taze.TransferFireOrani);
    const tazeIslemeMaliyet = parseFloat(taze.IslemeVeDepolamaMaliyet_USD);
    
    const dondurulmusFiyat = parseFloat(dondurulmus.TahminiSatisFiyat_USD);
    const dondurulmusFireOrani = parseFloat(dondurulmus.TransferFireOrani);
    const dondurulmusIslemeMaliyet = parseFloat(dondurulmus.IslemeVeDepolamaMaliyet_USD);
    
    // Farklı miktarlar için eğri verisi
    const miktarlar = [0, 100, 250, 500, 750, 1000, 1500, 2000, 3000, 5000];
    const egriVerisi = miktarlar.map(miktar => {
      const tazeNetKar = (miktar * (1 - tazeFireOrani) * tazeFiyat) - (miktar * tazeIslemeMaliyet);
      const dondurulmusNetKar = (miktar * (1 - dondurulmusFireOrani) * dondurulmusFiyat) - (miktar * dondurulmusIslemeMaliyet);
      
      return {
        miktar: miktar,
        tazeKar: parseFloat(tazeNetKar.toFixed(2)),
        dondurulmusKar: parseFloat(dondurulmusNetKar.toFixed(2)),
        fark: parseFloat((dondurulmusNetKar - tazeNetKar).toFixed(2))
      };
    });
    
    res.json({
      success: true,
      data: {
        egriVerisi: egriVerisi
      }
    });
  } catch (error) {
    console.error('Kar eğrisi hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Eğri verisi oluşturulamadı',
      error: error.message
    });
  }
}

// ==================== DEPOLAMA VE PİYASAYA SÜRME ZAMANI ====================

/**
 * Depolama temel verilerini getir
 */
async function depolamaVerileriController(req, res) {
  try {
    // Depolama fire verilerini al
    const [depolamaVerileri] = await pool.execute(
      `SELECT UrunTipi, GunlukMaliyet_USD, AylikFireOrani 
       FROM depolama_fire`
    );
    
    // Mevsimsel fiyat verilerini al (il_sezonsal_ek_veri'den ortalama)
    const [mevsimselFiyatlar] = await pool.execute(
      `SELECT 
        Ay,
        AVG(OrtalamaHalFiyat_TL) AS OrtalamaFiyat_TL,
        AVG(TahminiTalep_Ton) AS OrtalamaTalep
       FROM il_sezonsal_ek_veri
       GROUP BY Ay
       ORDER BY Ay`
    );
    
    // Güncel kuru al
    const [kur] = await pool.execute(
      'SELECT DolarKuru FROM kur_tarihsel ORDER BY Tarih DESC LIMIT 1'
    );
    const guncelKur = parseFloat(kur[0]?.DolarKuru) || 35.0;
    
    // Mevsimsel fiyatları USD'ye çevir
    const ayIsimleri = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
                        'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    
    const mevsimselVeriler = mevsimselFiyatlar.map(row => {
      const fiyatTL = parseFloat(row.OrtalamaFiyat_TL) || 100;
      const fiyatUSD = fiyatTL / guncelKur;
      
      // Talep seviyesi belirleme
      const talep = parseFloat(row.OrtalamaTalep) || 0;
      let talepSeviyesi = 'ORTA';
      if (row.Ay === 12 || row.Ay === 1 || row.Ay === 2) talepSeviyesi = 'YÜKSEK';
      else if (row.Ay >= 5 && row.Ay <= 7) talepSeviyesi = 'DÜŞÜK';
      
      return {
        ay: row.Ay,
        ayAdi: ayIsimleri[row.Ay - 1],
        fiyatTL: parseFloat(fiyatTL.toFixed(2)),
        fiyatUSD: parseFloat(fiyatUSD.toFixed(2)),
        talep: parseFloat(talep.toFixed(2)),
        talepSeviyesi: talepSeviyesi
      };
    });
    
    res.json({
      success: true,
      data: {
        depolamaVerileri: depolamaVerileri,
        mevsimselFiyatlar: mevsimselVeriler,
        guncelKur: guncelKur
      }
    });
  } catch (error) {
    console.error('Depolama verileri hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Depolama verileri alınamadı',
      error: error.message
    });
  }
}

/**
 * Depolama simülasyonu - optimal süre hesapla
 */
async function depolamaSimulasyonController(req, res) {
  try {
    const { urunTipi, miktarTon, baslangicAyi } = req.query;
    
    const tip = urunTipi || 'DONDURULMUS';
    const miktar = parseFloat(miktarTon) || 100;
    const basAy = parseInt(baslangicAyi) || new Date().getMonth() + 1;
    
    // Depolama verisini al
    const [depoVeri] = await pool.execute(
      'SELECT GunlukMaliyet_USD, AylikFireOrani FROM depolama_fire WHERE UrunTipi = ?',
      [tip]
    );
    
    if (depoVeri.length === 0) {
      return res.status(404).json({
        success: false,
        message: `${tip} için depolama verisi bulunamadı`
      });
    }
    
    const gunlukMaliyet = parseFloat(depoVeri[0].GunlukMaliyet_USD);
    const aylikFireOrani = parseFloat(depoVeri[0].AylikFireOrani);
    
    // Mevsimsel fiyatları al
    const [mevsimselFiyatlar] = await pool.execute(
      `SELECT Ay, AVG(OrtalamaHalFiyat_TL) AS OrtalamaFiyat_TL
       FROM il_sezonsal_ek_veri
       GROUP BY Ay
       ORDER BY Ay`
    );
    
    // Güncel kur
    const [kur] = await pool.execute(
      'SELECT DolarKuru FROM kur_tarihsel ORDER BY Tarih DESC LIMIT 1'
    );
    const guncelKur = parseFloat(kur[0]?.DolarKuru) || 35.0;
    
    // Fiyatları USD'ye çevir ve bir map oluştur
    const fiyatMap = {};
    mevsimselFiyatlar.forEach(row => {
      fiyatMap[row.Ay] = parseFloat(row.OrtalamaFiyat_TL) / guncelKur;
    });
    
    // 12 aya kadar simülasyon yap
    const ayIsimleri = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
                        'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    
    const simResults = [];
    let enYuksekKar = -Infinity;
    let optimalAy = 0;
    
    // Başlangıç fiyatı (hemen satsak)
    const baslangicFiyat = fiyatMap[basAy] || 3.0;
    const hemenSatisGelir = miktar * 1000 * baslangicFiyat; // Ton -> KG
    
    for (let beklemeSuresi = 0; beklemeSuresi <= 12; beklemeSuresi++) {
      // Satış ayı hesapla (1-12 arası)
      let satisAyi = ((basAy - 1 + beklemeSuresi) % 12) + 1;
      
      // Fire hesapla (bileşik)
      const kalanOran = Math.pow(1 - aylikFireOrani, beklemeSuresi);
      const kalanMiktar = miktar * kalanOran;
      const fireKaybi = miktar - kalanMiktar;
      
      // Depolama maliyeti
      const depolamaSuresiGun = beklemeSuresi * 30;
      const depolamaMaliyeti = miktar * gunlukMaliyet * depolamaSuresiGun;
      
      // Satış geliri
      const satisFiyat = fiyatMap[satisAyi] || baslangicFiyat;
      const satisGeliri = kalanMiktar * 1000 * satisFiyat; // Ton -> KG
      
      // Net kar
      const netKar = satisGeliri - depolamaMaliyeti;
      
      // Fire değer kaybı
      const fireDegiKaybi = fireKaybi * 1000 * satisFiyat;
      
      // Hemen satışa göre kar/zarar
      const karZarar = netKar - hemenSatisGelir;
      
      simResults.push({
        beklemeSuresiAy: beklemeSuresi,
        satisAyi: satisAyi,
        satisAyiAdi: ayIsimleri[satisAyi - 1],
        satisFiyatUSD: parseFloat(satisFiyat.toFixed(2)),
        kalanMiktarTon: parseFloat(kalanMiktar.toFixed(2)),
        fireKaybiTon: parseFloat(fireKaybi.toFixed(2)),
        fireKaybiYuzde: parseFloat(((1 - kalanOran) * 100).toFixed(1)),
        depolamaMaliyetiUSD: parseFloat(depolamaMaliyeti.toFixed(2)),
        satisGeliriUSD: parseFloat(satisGeliri.toFixed(2)),
        netKarUSD: parseFloat(netKar.toFixed(2)),
        hemenSatisaGoreKarZarar: parseFloat(karZarar.toFixed(2))
      });
      
      if (netKar > enYuksekKar) {
        enYuksekKar = netKar;
        optimalAy = beklemeSuresi;
      }
    }
    
    // Optimal sonuç
    const optimalSonuc = simResults[optimalAy];
    
    res.json({
      success: true,
      data: {
        girisParametreleri: {
          urunTipi: tip,
          miktarTon: miktar,
          baslangicAyi: basAy,
          baslangicAyiAdi: ayIsimleri[basAy - 1]
        },
        depolamaParametreleri: {
          gunlukMaliyetUSD: gunlukMaliyet,
          aylikFireOraniYuzde: aylikFireOrani * 100
        },
        hemenSatis: {
          gelirUSD: parseFloat(hemenSatisGelir.toFixed(2)),
          fiyatUSD: parseFloat(baslangicFiyat.toFixed(2))
        },
        optimalSonuc: {
          beklemeSuresiAy: optimalAy,
          satisAyiAdi: optimalSonuc.satisAyiAdi,
          netKarUSD: optimalSonuc.netKarUSD,
          hemenSatisaGoreKazanc: optimalSonuc.hemenSatisaGoreKarZarar,
          kazancYuzdesi: parseFloat(((optimalSonuc.hemenSatisaGoreKarZarar / hemenSatisGelir) * 100).toFixed(2))
        },
        aylikSimulasyon: simResults
      }
    });
  } catch (error) {
    console.error('Depolama simülasyon hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Depolama simülasyonu hesaplanamadı',
      error: error.message
    });
  }
}

/**
 * En iyi piyasaya sürme zamanı analizi
 */
async function piyasayaSurmeZamaniController(req, res) {
  try {
    const { urunTipi, miktarTon } = req.query;
    
    const tip = urunTipi || 'DONDURULMUS';
    const miktar = parseFloat(miktarTon) || 100;
    
    // Depolama verisini al
    const [depoVeri] = await pool.execute(
      'SELECT GunlukMaliyet_USD, AylikFireOrani FROM depolama_fire WHERE UrunTipi = ?',
      [tip]
    );
    
    if (depoVeri.length === 0) {
      return res.status(404).json({
        success: false,
        message: `${tip} için depolama verisi bulunamadı`
      });
    }
    
    const gunlukMaliyet = parseFloat(depoVeri[0].GunlukMaliyet_USD);
    const aylikFireOrani = parseFloat(depoVeri[0].AylikFireOrani);
    
    // Mevsimsel fiyatları al
    const [mevsimselFiyatlar] = await pool.execute(
      `SELECT Ay, AVG(OrtalamaHalFiyat_TL) AS OrtalamaFiyat_TL
       FROM il_sezonsal_ek_veri
       GROUP BY Ay
       ORDER BY Ay`
    );
    
    // Güncel kur
    const [kur] = await pool.execute(
      'SELECT DolarKuru FROM kur_tarihsel ORDER BY Tarih DESC LIMIT 1'
    );
    const guncelKur = parseFloat(kur[0]?.DolarKuru) || 35.0;
    
    const ayIsimleri = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
                        'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    
    // Her ay için net kar hesapla (o ayda piyasaya sürersek)
    const aylikAnaliz = mevsimselFiyatlar.map(row => {
      const ay = row.Ay;
      const fiyatTL = parseFloat(row.OrtalamaFiyat_TL) || 100;
      const fiyatUSD = fiyatTL / guncelKur;
      
      // Mevcut aydan bu aya kadar bekleme süresi
      const simdikiAy = new Date().getMonth() + 1;
      let beklemeSuresi = ay - simdikiAy;
      if (beklemeSuresi < 0) beklemeSuresi += 12;
      
      // Fire hesapla
      const kalanOran = Math.pow(1 - aylikFireOrani, beklemeSuresi);
      const kalanMiktar = miktar * kalanOran;
      
      // Depolama maliyeti
      const depolamaMaliyeti = miktar * gunlukMaliyet * beklemeSuresi * 30;
      
      // Net kar
      const brutGelir = kalanMiktar * 1000 * fiyatUSD;
      const netKar = brutGelir - depolamaMaliyeti;
      
      return {
        ay: ay,
        ayAdi: ayIsimleri[ay - 1],
        fiyatUSD: parseFloat(fiyatUSD.toFixed(2)),
        beklemeSuresiAy: beklemeSuresi,
        kalanMiktarTon: parseFloat(kalanMiktar.toFixed(2)),
        depolamaMaliyetiUSD: parseFloat(depolamaMaliyeti.toFixed(2)),
        brutGelirUSD: parseFloat(brutGelir.toFixed(2)),
        netKarUSD: parseFloat(netKar.toFixed(2))
      };
    });
    
    // En karlı ayı bul
    const enKarliAy = aylikAnaliz.reduce((max, item) => item.netKarUSD > max.netKarUSD ? item : max, aylikAnaliz[0]);
    
    // En düşük karlı ay
    const enDusukKarliAy = aylikAnaliz.reduce((min, item) => item.netKarUSD < min.netKarUSD ? item : min, aylikAnaliz[0]);
    
    // Fark
    const karFarki = enKarliAy.netKarUSD - enDusukKarliAy.netKarUSD;
    
    res.json({
      success: true,
      data: {
        girisParametreleri: {
          urunTipi: tip,
          miktarTon: miktar
        },
        enKarliAy: {
          ay: enKarliAy.ay,
          ayAdi: enKarliAy.ayAdi,
          netKarUSD: enKarliAy.netKarUSD,
          fiyatUSD: enKarliAy.fiyatUSD,
          beklemeSuresiAy: enKarliAy.beklemeSuresiAy
        },
        enDusukKarliAy: {
          ay: enDusukKarliAy.ay,
          ayAdi: enDusukKarliAy.ayAdi,
          netKarUSD: enDusukKarliAy.netKarUSD,
          fiyatUSD: enDusukKarliAy.fiyatUSD
        },
        karFarkiUSD: parseFloat(karFarki.toFixed(2)),
        aylikAnaliz: aylikAnaliz
      }
    });
  } catch (error) {
    console.error('Piyasaya sürme zamanı hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Piyasaya sürme zamanı analizi yapılamadı',
      error: error.message
    });
  }
}

/**
 * ==========================================
 * 10. LOJİSTİK YÖNTEM SEÇİMİ CONTROLLER'LARI
 * ==========================================
 */

/**
 * Lojistik Ülke Listesi Controller
 * Lojistik verisi olan ülkeleri getirir
 */
async function lojistikUlkeListesiController(req, res) {
  try {
    // Türkiye dahil tüm lojistik verisi olan ülkeler
    // Türkiye = Aktif Pazar, Diğerleri = Potansiyel Pazarlar
    const [ulkeler] = await pool.execute(`
      SELECT DISTINCT u.UlkeID, u.UlkeAdi
      FROM ulkeler u
      INNER JOIN lojistik_maliyetleri lm ON u.UlkeID = lm.UlkeID
      ORDER BY 
        CASE WHEN u.UlkeAdi = 'Türkiye' THEN 0 ELSE 1 END,
        u.UlkeAdi
    `);
    
    res.json({
      success: true,
      data: ulkeler
    });
  } catch (error) {
    console.error('Lojistik ülke listesi hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Ülke listesi alınamadı',
      error: error.message
    });
  }
}

/**
 * Lojistik Şirket Listesi Controller
 */
async function lojistikSirketListesiController(req, res) {
  try {
    const [sirketler] = await pool.execute(`
      SELECT SirketID, SirketAdi
      FROM lojistik_sirketleri
      ORDER BY SirketAdi
    `);
    
    res.json({
      success: true,
      data: sirketler
    });
  } catch (error) {
    console.error('Lojistik şirket listesi hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Şirket listesi alınamadı',
      error: error.message
    });
  }
}

/**
 * Lojistik Analiz Controller
 * Seçilen ülke için tüm lojistik seçeneklerini karşılaştırır
 */
async function lojistikAnalizController(req, res) {
  try {
    const { ulkeId, miktar } = req.query;
    
    if (!ulkeId) {
      return res.status(400).json({
        success: false,
        message: 'Ülke ID gerekli'
      });
    }
    
    const miktarKg = (parseFloat(miktar) || 10) * 1000; // Ton -> KG
    
    // Ülke bilgisi
    const [ulkeBilgisi] = await pool.execute(
      'SELECT UlkeAdi FROM ulkeler WHERE UlkeID = ?',
      [ulkeId]
    );
    
    if (ulkeBilgisi.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Ülke bulunamadı'
      });
    }
    
    // Sabit maliyetler ve fire oranları
    const sabitMaliyetler = {
      'DENIZ': 1800,
      'HAVA': 400,
      'KARA': 900
    };
    
    const fireOranlari = {
      'DENIZ': 0.035,
      'HAVA': 0.005,
      'KARA': 0.015
    };
    
    // Lojistik seçeneklerini getir
    const [lojistikVerileri] = await pool.execute(`
      SELECT 
        lm.LojistikID,
        lm.TasimaTuru,
        lm.BirimMaliyet_USD,
        lm.Sure_Gun,
        ls.SirketID,
        ls.SirketAdi
      FROM lojistik_maliyetleri lm
      JOIN lojistik_sirketleri ls ON lm.SirketID = ls.SirketID
      WHERE lm.UlkeID = ?
      ORDER BY lm.TasimaTuru, lm.BirimMaliyet_USD
    `, [ulkeId]);
    
    if (lojistikVerileri.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Bu ülke için lojistik verisi bulunamadı'
      });
    }
    
    // Her seçenek için maliyet hesapla
    const secenekler = lojistikVerileri.map(item => {
      const tasimaTuru = item.TasimaTuru || 'DENIZ';
      const sabitMaliyet = sabitMaliyetler[tasimaTuru] || 1800;
      const fireOrani = fireOranlari[tasimaTuru] || 0.035;
      
      const birimMaliyet = parseFloat(item.BirimMaliyet_USD) || 0;
      const degiskenMaliyet = birimMaliyet * miktarKg;
      const toplamMaliyet = sabitMaliyet + degiskenMaliyet;
      
      // Net miktar (fire sonrası)
      const netMiktarKg = miktarKg * (1 - fireOrani);
      const birimNetMaliyet = toplamMaliyet / netMiktarKg;
      
      // Verimlilik skoru (düşük maliyet + kısa süre = yüksek skor)
      const verimlilikSkoru = 100 / ((birimNetMaliyet * 10) + (item.Sure_Gun || 1));
      
      return {
        lojistikId: item.LojistikID,
        sirketId: item.SirketID,
        sirketAdi: item.SirketAdi,
        tasimaTuru: tasimaTuru,
        sureGun: item.Sure_Gun || 0,
        birimMaliyetUSD: birimMaliyet,
        sabitMaliyetUSD: sabitMaliyet,
        fireOrani: fireOrani * 100,
        toplamMaliyetUSD: parseFloat(toplamMaliyet.toFixed(2)),
        netMiktarKg: parseFloat(netMiktarKg.toFixed(2)),
        birimNetMaliyetUSD: parseFloat(birimNetMaliyet.toFixed(4)),
        verimlilikSkoru: parseFloat(verimlilikSkoru.toFixed(2))
      };
    });
    
    // En iyi seçeneği bul (en düşük birim net maliyet)
    const enIyiSecenek = secenekler.reduce((prev, curr) => 
      prev.birimNetMaliyetUSD < curr.birimNetMaliyetUSD ? prev : curr
    );
    
    // En hızlı seçeneği bul
    const enHizliSecenek = secenekler.reduce((prev, curr) => 
      prev.sureGun < curr.sureGun ? prev : curr
    );
    
    // Taşıma türüne göre grupla
    const tasimaGruplari = {};
    secenekler.forEach(s => {
      if (!tasimaGruplari[s.tasimaTuru]) {
        tasimaGruplari[s.tasimaTuru] = [];
      }
      tasimaGruplari[s.tasimaTuru].push(s);
    });
    
    // Her grup için en iyi şirketi bul
    const enIyiSirketler = {};
    Object.keys(tasimaGruplari).forEach(tur => {
      enIyiSirketler[tur] = tasimaGruplari[tur].reduce((prev, curr) => 
        prev.birimNetMaliyetUSD < curr.birimNetMaliyetUSD ? prev : curr
      );
    });
    
    res.json({
      success: true,
      data: {
        ulke: {
          id: parseInt(ulkeId),
          adi: ulkeBilgisi[0].UlkeAdi
        },
        sevkiyatMiktariTon: parseFloat(miktar) || 10,
        sevkiyatMiktariKg: miktarKg,
        tumSecenekler: secenekler,
        enIyiSecenek: enIyiSecenek,
        enHizliSecenek: enHizliSecenek,
        tasimaGruplari: tasimaGruplari,
        enIyiSirketler: enIyiSirketler
      }
    });
  } catch (error) {
    console.error('Lojistik analiz hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Lojistik analizi yapılamadı',
      error: error.message
    });
  }
}

/**
 * Lojistik Karşılaştırma Controller
 * Tek ülke veya tüm ülkeler için karşılaştırma
 */
async function lojistikKarsilastirmaController(req, res) {
  try {
    const { ulkeId, miktar } = req.query;
    const miktarKg = (parseFloat(miktar) || 10) * 1000;
    
    const sabitMaliyetler = { 'DENIZ': 1800, 'HAVA': 400, 'KARA': 900 };
    const fireOranlari = { 'DENIZ': 0.035, 'HAVA': 0.005, 'KARA': 0.015 };
    
    // Eğer ulkeId varsa, sadece o ülke için
    let whereClause = '';
    if (ulkeId) {
      whereClause = 'WHERE u.UlkeID = ?';
    }
    
    // Her ülke için en iyi seçeneği bul (Türkiye dahil)
    // Türkiye = Aktif Pazar, Diğerleri = Potansiyel
    const query = `
      SELECT 
        u.UlkeID,
        u.UlkeAdi,
        lm.TasimaTuru,
        lm.BirimMaliyet_USD,
        lm.Sure_Gun,
        ls.SirketAdi,
        COALESCE(uet.RiskSkoru, 
          (SELECT RiskSkoru FROM ulke_ekonomi_tarihsel WHERE UlkeID = u.UlkeID ORDER BY Yil DESC LIMIT 1),
          5.0) as RiskSkoru
      FROM ulkeler u
      INNER JOIN lojistik_maliyetleri lm ON u.UlkeID = lm.UlkeID
      INNER JOIN lojistik_sirketleri ls ON lm.SirketID = ls.SirketID
      LEFT JOIN ulke_ekonomi_tarihsel uet ON u.UlkeID = uet.UlkeID AND uet.Yil = 2025
      ${whereClause}
      ORDER BY 
        CASE WHEN u.UlkeAdi = 'Türkiye' THEN 0 ELSE 1 END,
        u.UlkeAdi, 
        lm.BirimMaliyet_USD
    `;
    
    const params = ulkeId ? [ulkeId] : [];
    const [veriler] = await pool.execute(query, params);
    
    if (veriler.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Lojistik verisi bulunamadı'
      });
    }
    
    // Ülke bazında grupla ve en iyi seçeneği bul
    const ulkeGruplari = {};
    veriler.forEach(item => {
      const ulkeId = item.UlkeID;
      const tasimaTuru = item.TasimaTuru || 'DENIZ';
      const sabitMaliyet = sabitMaliyetler[tasimaTuru] || 1800;
      const fireOrani = fireOranlari[tasimaTuru] || 0.035;
      
      const birimMaliyet = parseFloat(item.BirimMaliyet_USD) || 0;
      const degiskenMaliyet = birimMaliyet * miktarKg;
      const toplamMaliyet = sabitMaliyet + degiskenMaliyet;
      const netMiktarKg = miktarKg * (1 - fireOrani);
      const birimNetMaliyet = toplamMaliyet / netMiktarKg;
      
      const secenek = {
        ulkeId: ulkeId,
        ulkeAdi: item.UlkeAdi,
        tasimaTuru: tasimaTuru,
        sirketAdi: item.SirketAdi,
        sureGun: item.Sure_Gun || 0,
        toplamMaliyetUSD: parseFloat(toplamMaliyet.toFixed(2)),
        birimNetMaliyetUSD: parseFloat(birimNetMaliyet.toFixed(4)),
        riskSkoru: parseFloat(item.RiskSkoru) || 5.0
      };
      
      if (!ulkeGruplari[ulkeId] || ulkeGruplari[ulkeId].birimNetMaliyetUSD > secenek.birimNetMaliyetUSD) {
        ulkeGruplari[ulkeId] = secenek;
      }
    });
    
    // Eğer tek ülke isteniyorsa, enIyiSecenek döndür
    if (ulkeId) {
      const enIyi = ulkeGruplari[parseInt(ulkeId)];
      if (!enIyi) {
        return res.status(404).json({
          success: false,
          message: 'Bu ülke için lojistik verisi bulunamadı'
        });
      }
      
      return res.json({
        success: true,
        data: {
          enIyiSecenek: {
            ulkeId: enIyi.ulkeId,
            ulkeAdi: enIyi.ulkeAdi,
            tasimaTuru: enIyi.tasimaTuru,
            sirketAdi: enIyi.sirketAdi,
            sureGun: enIyi.sureGun,
            toplamMaliyetUSD: enIyi.toplamMaliyetUSD,
            riskSkoru: enIyi.riskSkoru
          },
          sevkiyatMiktariTon: parseFloat(miktar) || 10
        }
      });
    }
    
    // Tüm ülkeler için özet
    const ozet = Object.values(ulkeGruplari).sort((a, b) => 
      a.ulkeAdi === 'Türkiye' ? -1 : (b.ulkeAdi === 'Türkiye' ? 1 : a.birimNetMaliyetUSD - b.birimNetMaliyetUSD)
    );
    
    res.json({
      success: true,
      data: {
        sevkiyatMiktariTon: parseFloat(miktar) || 10,
        ulkeOzeti: ozet
      }
    });
  } catch (error) {
    console.error('Lojistik karşılaştırma hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Karşılaştırma yapılamadı',
      error: error.message
    });
  }
}

/**
 * Lojistik KPI Controller
 * Genel lojistik istatistikleri
 */
async function lojistikKPIController(req, res) {
  try {
    // 1. Türkiye (Aktif Pazar) Min. Maliyet
    const [turkiyeMin] = await pool.execute(`
      SELECT MIN(lm.BirimMaliyet_USD) as minMaliyet, ls.SirketAdi, lm.TasimaTuru
      FROM lojistik_maliyetleri lm
      JOIN ulkeler u ON lm.UlkeID = u.UlkeID
      JOIN lojistik_sirketleri ls ON lm.SirketID = ls.SirketID
      WHERE u.UlkeAdi = 'Türkiye'
      GROUP BY lm.LojistikID
      ORDER BY lm.BirimMaliyet_USD ASC
      LIMIT 1
    `);
    
    // 2. Potansiyel Pazar Sayısı (Türkiye hariç)
    const [potansiyelSayisi] = await pool.execute(`
      SELECT COUNT(DISTINCT u.UlkeID) as potansiyelPazar
      FROM lojistik_maliyetleri lm
      JOIN ulkeler u ON lm.UlkeID = u.UlkeID
      WHERE u.UlkeAdi != 'Türkiye'
    `);
    
    // 3. En Ucuz Potansiyel Pazar
    const [enUcuzPotansiyel] = await pool.execute(`
      SELECT u.UlkeAdi, MIN(lm.BirimMaliyet_USD) as minMaliyet, ls.SirketAdi, lm.TasimaTuru
      FROM lojistik_maliyetleri lm
      JOIN ulkeler u ON lm.UlkeID = u.UlkeID
      JOIN lojistik_sirketleri ls ON lm.SirketID = ls.SirketID
      WHERE u.UlkeAdi != 'Türkiye'
      GROUP BY u.UlkeID
      ORDER BY minMaliyet ASC
      LIMIT 1
    `);
    
    // 4. Potansiyel Pazarların Ortalama Min. Maliyeti (TR Avantajı hesabı için)
    const [potansiyelOrtalama] = await pool.execute(`
      SELECT AVG(minMaliyet) as ortMaliyet FROM (
        SELECT MIN(lm.BirimMaliyet_USD) as minMaliyet
        FROM lojistik_maliyetleri lm
        JOIN ulkeler u ON lm.UlkeID = u.UlkeID
        WHERE u.UlkeAdi != 'Türkiye'
        GROUP BY u.UlkeID
      ) as ulkeMinler
    `);
    
    // Toplam şirket sayısı
    const [sirketSayisi] = await pool.execute(`
      SELECT COUNT(*) as toplamSirket FROM lojistik_sirketleri
    `);
    
    // TR Avantajı hesapla
    const trMin = turkiyeMin[0]?.minMaliyet || 0;
    const potansiyelOrt = potansiyelOrtalama[0]?.ortMaliyet || 0;
    const trAvantaji = potansiyelOrt > 0 ? Math.round(((potansiyelOrt - trMin) / potansiyelOrt) * 100) : 0;
    
    // Karar önerisi
    let kararOnerisi = '';
    if (trAvantaji > 50) {
      kararOnerisi = 'Türkiye\'ye odaklanın';
    } else if (trAvantaji >= 20) {
      kararOnerisi = 'Seçici genişleme';
    } else {
      kararOnerisi = 'Yeni pazarları değerlendirin';
    }
    
    res.json({
      success: true,
      data: {
        // Türkiye (Aktif Pazar)
        turkiyeMinMaliyet: trMin,
        turkiyeSirket: turkiyeMin[0]?.SirketAdi || '-',
        turkiyeTasima: turkiyeMin[0]?.TasimaTuru || '-',
        
        // Potansiyel Pazarlar
        potansiyelPazarSayisi: potansiyelSayisi[0]?.potansiyelPazar || 0,
        
        // En Ucuz Potansiyel
        enUcuzPotansiyel: enUcuzPotansiyel[0] ? {
          ulke: enUcuzPotansiyel[0].UlkeAdi,
          maliyet: enUcuzPotansiyel[0].minMaliyet,
          sirket: enUcuzPotansiyel[0].SirketAdi,
          tasima: enUcuzPotansiyel[0].TasimaTuru
        } : null,
        
        // TR Avantajı
        trAvantajiYuzde: trAvantaji,
        potansiyelOrtalama: parseFloat(potansiyelOrt).toFixed(2),
        kararOnerisi: kararOnerisi,
        
        // Ek bilgiler
        toplamSirket: sirketSayisi[0]?.toplamSirket || 0
      }
    });
  } catch (error) {
    console.error('Lojistik KPI hatası:', error);
    res.status(500).json({
      success: false,
      message: 'KPI verileri alınamadı',
      error: error.message
    });
  }
}

/**
 * ==========================================
 * 11. İHRACAT SEZON TAKVİMİ CONTROLLER'LARI
 * ==========================================
 */

/**
 * Sezon Takvimi KPI Controller
 * Genel özet bilgiler
 */
async function sezonTakvimiKPIController(req, res) {
  try {
    // Toplam kapasite
    const [kapasite] = await pool.execute(`
      SELECT SUM(MevcutKapasite_Ton) as toplamKapasite
      FROM uretim_alanlari
    `);
    
    // Türkiye yıllık talebi
    const [turkiyeTalep] = await pool.execute(`
      SELECT Talep_Ton as turkiyeTalep
      FROM pazar_talep_verileri
      WHERE UlkeAdi = 'Türkiye' AND Yil = 2025
    `);
    
    // Türkiye lojistik maliyeti
    const [turkiyeLojistik] = await pool.execute(`
      SELECT MIN(BirimMaliyet_USD) as minMaliyet
      FROM lojistik_maliyetleri lm
      JOIN ulkeler u ON lm.UlkeID = u.UlkeID
      WHERE u.UlkeAdi = 'Türkiye'
    `);
    
    // Şu anki ay ve sezon
    const simdikiAy = new Date().getMonth() + 1;
    let sezon = '';
    if (simdikiAy >= 3 && simdikiAy <= 5) sezon = 'İlkbahar';
    else if (simdikiAy >= 6 && simdikiAy <= 8) sezon = 'Yaz (Pik)';
    else if (simdikiAy >= 9 && simdikiAy <= 11) sezon = 'Sonbahar';
    else sezon = 'Kış';
    
    res.json({
      success: true,
      data: {
        toplamKapasite: parseFloat(kapasite[0]?.toplamKapasite) || 2200,
        turkiyeTalep: parseFloat(turkiyeTalep[0]?.turkiyeTalep) || 240,
        turkiyeLojistik: parseFloat(turkiyeLojistik[0]?.minMaliyet) || 45,
        simdikiSezon: sezon
      }
    });
  } catch (error) {
    console.error('Sezon takvimi KPI hatası:', error);
    res.status(500).json({
      success: false,
      message: 'KPI verileri alınamadı',
      error: error.message
    });
  }
}

/**
 * Sezon Takvimi Aylık Dağılım Controller
 * Her ay için önerilen pazar dağılımı
 */
async function sezonTakvimiAylikController(req, res) {
  try {
    const ayIsimleri = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
                        'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    
    // Mevsimsel talep pattern'i al
    const [mevsimselPattern] = await pool.execute(`
      SELECT 
        Ay,
        AVG(TahminiTalep_Ton) as OrtalamaTalep
      FROM il_sezonsal_ek_veri
      GROUP BY Ay
      ORDER BY Ay
    `);
    
    // Toplam yıllık talep
    const toplamYillikTalep = mevsimselPattern.reduce((sum, m) => sum + parseFloat(m.OrtalamaTalep || 0), 0);
    
    // Ülke bazlı talep ve lojistik verilerini al
    const [ulkeTalepleri] = await pool.execute(`
      SELECT 
        u.UlkeID,
        u.UlkeAdi,
        COALESCE(p.Talep_Ton, 0) as YillikTalep,
        COALESCE(MIN(l.BirimMaliyet_USD), 100) as MinLojistikMaliyet
      FROM ulkeler u
      LEFT JOIN pazar_talep_verileri p ON u.UlkeID = p.UlkeID AND p.Yil = 2025
      INNER JOIN lojistik_maliyetleri l ON u.UlkeID = l.UlkeID
      GROUP BY u.UlkeID, u.UlkeAdi, p.Talep_Ton
      ORDER BY YillikTalep DESC
      LIMIT 6
    `);
    
    // Toplam kapasite
    const [kapasiteData] = await pool.execute(`
      SELECT SUM(MevcutKapasite_Ton) as toplamKapasite FROM uretim_alanlari
    `);
    const aylikKapasite = (parseFloat(kapasiteData[0]?.toplamKapasite) || 100) / 12;
    
    // Aylık dağılım hesapla
    const aylikDagilim = [];
    
    for (let ay = 1; ay <= 12; ay++) {
      const mevsimselData = mevsimselPattern.find(m => m.Ay === ay);
      const aylikTalepOrani = mevsimselData ? parseFloat(mevsimselData.OrtalamaTalep) / toplamYillikTalep : 1/12;
      
      // Sezon bazlı ülke önceliği
      let sezon = '';
      let ulkeDagilimi = [];
      
      if (ay >= 3 && ay <= 5) {
        // İlkbahar - Türkiye ve yakın pazarlar
        sezon = 'İlkbahar (Hasat Başlangıcı)';
        ulkeDagilimi = hesaplaUlkeDagilimi(ulkeTalepleri, 'ilkbahar', aylikKapasite * aylikTalepOrani * 12);
      } else if (ay >= 6 && ay <= 8) {
        // Yaz - Tüm pazarlara dağıtım
        sezon = 'Yaz (Pik Sezon)';
        ulkeDagilimi = hesaplaUlkeDagilimi(ulkeTalepleri, 'yaz', aylikKapasite * aylikTalepOrani * 12);
      } else if (ay >= 9 && ay <= 11) {
        // Sonbahar - Depolama ve seçici ihracat
        sezon = 'Sonbahar (Depolama Sezonu)';
        ulkeDagilimi = hesaplaUlkeDagilimi(ulkeTalepleri, 'sonbahar', aylikKapasite * aylikTalepOrani * 12);
      } else {
        // Kış - Dondurulmuş ürün ağırlıklı
        sezon = 'Kış (Düşük Sezon)';
        ulkeDagilimi = hesaplaUlkeDagilimi(ulkeTalepleri, 'kis', aylikKapasite * aylikTalepOrani * 12);
      }
      
      aylikDagilim.push({
        ay: ay,
        ayAdi: ayIsimleri[ay - 1],
        sezon: sezon,
        tahminiTalep: Math.round(toplamYillikTalep * aylikTalepOrani),
        talepOrani: (aylikTalepOrani * 100).toFixed(1),
        ulkeDagilimi: ulkeDagilimi
      });
    }
    
    res.json({
      success: true,
      data: {
        aylikDagilim: aylikDagilim,
        toplamYillikTalep: Math.round(toplamYillikTalep),
        aylikOrtalama: Math.round(toplamYillikTalep / 12)
      }
    });
  } catch (error) {
    console.error('Aylık dağılım hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Aylık dağılım hesaplanamadı',
      error: error.message
    });
  }
}

/**
 * Ülke dağılımı hesaplama yardımcı fonksiyonu
 */
function hesaplaUlkeDagilimi(ulkeler, sezon, toplamMiktar) {
  // Sezona göre ağırlık faktörleri
  const sezonFaktorleri = {
    'ilkbahar': { 'Türkiye': 0.50, 'diger': 0.50 },
    'yaz': { 'Türkiye': 0.35, 'diger': 0.65 },
    'sonbahar': { 'Türkiye': 0.40, 'diger': 0.60 },
    'kis': { 'Türkiye': 0.45, 'diger': 0.55 }
  };
  
  const faktor = sezonFaktorleri[sezon] || { 'Türkiye': 0.40, 'diger': 0.60 };
  const dagilim = [];
  
  // Türkiye'yi bul
  const turkiye = ulkeler.find(u => u.UlkeAdi === 'Türkiye');
  const digerUlkeler = ulkeler.filter(u => u.UlkeAdi !== 'Türkiye');
  
  if (turkiye) {
    dagilim.push({
      ulkeId: turkiye.UlkeID,
      ulkeAdi: turkiye.UlkeAdi,
      miktar: Math.round(toplamMiktar * faktor['Türkiye']),
      yuzde: (faktor['Türkiye'] * 100).toFixed(0),
      durum: 'aktif'
    });
  }
  
  // Diğer ülkeleri talep ve lojistik maliyetine göre dağıt
  const digerToplam = toplamMiktar * faktor['diger'];
  const digerToplamTalep = digerUlkeler.reduce((sum, u) => sum + parseFloat(u.YillikTalep || 0), 0);
  
  digerUlkeler.slice(0, 4).forEach(ulke => {
    const talepOrani = digerToplamTalep > 0 ? parseFloat(ulke.YillikTalep || 0) / digerToplamTalep : 0.25;
    const maliyet = parseFloat(ulke.MinLojistikMaliyet) || 100;
    // Düşük maliyet = yüksek öncelik
    const maliyetFaktoru = 1 - (maliyet / 500);
    const sonOran = (talepOrani * 0.7 + maliyetFaktoru * 0.3);
    
    dagilim.push({
      ulkeId: ulke.UlkeID,
      ulkeAdi: ulke.UlkeAdi,
      miktar: Math.round(digerToplam * sonOran),
      yuzde: (sonOran * faktor['diger'] * 100).toFixed(0),
      durum: 'potansiyel'
    });
  });
  
  return dagilim;
}

/**
 * Sezon Takvimi Pazar Bazlı Controller
 * Her pazar için optimal aylar
 */
async function sezonTakvimiPazarBazliController(req, res) {
  try {
    const ayIsimleri = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz',
                        'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
    
    // Ülke listesi ve lojistik verileri
    const [ulkeler] = await pool.execute(`
      SELECT 
        u.UlkeID,
        u.UlkeAdi,
        COALESCE(p.Talep_Ton, 0) as YillikTalep,
        COALESCE(MIN(l.BirimMaliyet_USD), 100) as MinMaliyet,
        COALESCE(MIN(l.Sure_Gun), 5) as MinSure
      FROM ulkeler u
      INNER JOIN lojistik_maliyetleri l ON u.UlkeID = l.UlkeID
      LEFT JOIN pazar_talep_verileri p ON u.UlkeID = p.UlkeID AND p.Yil = 2025
      GROUP BY u.UlkeID, u.UlkeAdi, p.Talep_Ton
      ORDER BY 
        CASE WHEN u.UlkeAdi = 'Türkiye' THEN 0 ELSE 1 END,
        YillikTalep DESC
    `);
    
    const pazarTakvimi = ulkeler.map(ulke => {
      const isTurkiye = ulke.UlkeAdi === 'Türkiye';
      const maliyet = parseFloat(ulke.MinMaliyet) || 100;
      const sure = parseInt(ulke.MinSure) || 5;
      
      // Optimal ayları belirle
      let optimalAylar = [];
      let yogunluklar = [];
      
      if (isTurkiye) {
        // Türkiye - tüm yıl ama özellikle hasat sezonu
        optimalAylar = [3, 4, 5, 6, 7, 8]; // Mart-Ağustos
        yogunluklar = [1,2,3,4,5,6,7,8,9,10,11,12].map(ay => ({
          ay: ay,
          ayAdi: ayIsimleri[ay-1],
          yogunluk: ay >= 3 && ay <= 8 ? 'yuksek' : 'orta'
        }));
      } else if (maliyet < 100) {
        // Yakın pazarlar - yaz ve sonbahar
        optimalAylar = [5, 6, 7, 8, 9];
        yogunluklar = [1,2,3,4,5,6,7,8,9,10,11,12].map(ay => ({
          ay: ay,
          ayAdi: ayIsimleri[ay-1],
          yogunluk: ay >= 5 && ay <= 9 ? 'yuksek' : (ay >= 3 && ay <= 11 ? 'orta' : 'dusuk')
        }));
      } else if (maliyet < 200) {
        // Orta mesafe - pik sezon
        optimalAylar = [6, 7, 8];
        yogunluklar = [1,2,3,4,5,6,7,8,9,10,11,12].map(ay => ({
          ay: ay,
          ayAdi: ayIsimleri[ay-1],
          yogunluk: ay >= 6 && ay <= 8 ? 'yuksek' : (ay >= 4 && ay <= 10 ? 'orta' : 'dusuk')
        }));
      } else {
        // Uzak pazarlar - sadece pik
        optimalAylar = [6, 7];
        yogunluklar = [1,2,3,4,5,6,7,8,9,10,11,12].map(ay => ({
          ay: ay,
          ayAdi: ayIsimleri[ay-1],
          yogunluk: ay >= 6 && ay <= 7 ? 'yuksek' : (ay >= 5 && ay <= 8 ? 'orta' : 'dusuk')
        }));
      }
      
      return {
        ulkeId: ulke.UlkeID,
        ulkeAdi: ulke.UlkeAdi,
        durum: isTurkiye ? 'aktif' : 'potansiyel',
        yillikTalep: parseFloat(ulke.YillikTalep) || 0,
        minMaliyet: maliyet,
        minSure: sure,
        optimalAylar: optimalAylar.map(a => ayIsimleri[a-1]),
        aylikYogunluk: yogunluklar
      };
    });
    
    res.json({
      success: true,
      data: pazarTakvimi
    });
  } catch (error) {
    console.error('Pazar bazlı takvim hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Pazar takvimi hesaplanamadı',
      error: error.message
    });
  }
}

/**
 * Sezon Takvimi Optimizasyon Controller
 * Belirli ay için detaylı öneri
 */
async function sezonTakvimiOptimizasyonController(req, res) {
  try {
    const { ay } = req.query;
    const secilenAy = parseInt(ay) || new Date().getMonth() + 1;
    
    const ayIsimleri = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
                        'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    
    // Bu ay için mevsimsel veri
    const [mevsimsel] = await pool.execute(`
      SELECT AVG(TahminiTalep_Ton) as Talep, AVG(OrtalamaHalFiyat_TL) as Fiyat
      FROM il_sezonsal_ek_veri WHERE Ay = ?
    `, [secilenAy]);
    
    // Kapasite
    const [kapasite] = await pool.execute(`
      SELECT SUM(MevcutKapasite_Ton) as Kapasite FROM uretim_alanlari
    `);
    const aylikKapasite = (parseFloat(kapasite[0]?.Kapasite) || 100) / 12;
    
    // Sezon belirleme (önce sezon belirle, sonra ülke filtrele)
    let sezon = '';
    let oneri = '';
    let maliyetEsigi = 500; // Varsayılan: tüm pazarlar
    
    if (secilenAy >= 3 && secilenAy <= 5) {
      sezon = 'İlkbahar';
      oneri = 'Hasat sezonu başlangıcı. Taze ürün ihracatına odaklanın. Türkiye ve yakın pazarlara öncelik verin.';
      maliyetEsigi = 200; // Yakın + orta mesafe pazarlar
    } else if (secilenAy >= 6 && secilenAy <= 8) {
      sezon = 'Yaz';
      oneri = 'Pik sezon! Tüm pazarlara maksimum sevkiyat yapın. Lojistik kapasitesini artırın.';
      maliyetEsigi = 600; // Tüm pazarlar dahil
    } else if (secilenAy >= 9 && secilenAy <= 11) {
      sezon = 'Sonbahar';
      oneri = 'Hasat sonu. Depolama kapasitesini değerlendirin. Dondurulmuş ürün oranını artırın.';
      maliyetEsigi = 350; // Orta mesafe pazarlar
    } else {
      sezon = 'Kış';
      oneri = 'Düşük sezon. Stoktan satış yapın. Yakın pazarlara dondurulmuş ürün gönderin.';
      maliyetEsigi = 200; // Sadece yakın pazarlar (düşük lojistik)
    }
    
    // Ülkeler ve lojistik - sezona göre filtreleme
    const [ulkeler] = await pool.execute(`
      SELECT 
        u.UlkeID, u.UlkeAdi,
        COALESCE(p.Talep_Ton, 0) as Talep,
        MIN(l.BirimMaliyet_USD) as Maliyet,
        MIN(l.Sure_Gun) as Sure
      FROM ulkeler u
      INNER JOIN lojistik_maliyetleri l ON u.UlkeID = l.UlkeID
      LEFT JOIN pazar_talep_verileri p ON u.UlkeID = p.UlkeID AND p.Yil = 2025
      GROUP BY u.UlkeID, u.UlkeAdi, p.Talep_Ton
      HAVING u.UlkeAdi = 'Türkiye' OR MIN(l.BirimMaliyet_USD) <= ?
      ORDER BY 
        CASE WHEN u.UlkeAdi = 'Türkiye' THEN 0 ELSE 1 END,
        MIN(l.BirimMaliyet_USD) ASC,
        Talep DESC
    `, [maliyetEsigi]);
    
    // Önerilen dağılım
    const dagilim = ulkeler.slice(0, 5).map((u, idx) => {
      const isTurkiye = u.UlkeAdi === 'Türkiye';
      let oran = 0;
      
      if (isTurkiye) {
        oran = secilenAy >= 3 && secilenAy <= 8 ? 45 : 55;
      } else {
        const kalanOran = isTurkiye ? 0 : (100 - 45) / 4;
        oran = Math.round(kalanOran * (1 - idx * 0.15));
      }
      
      return {
        ulkeAdi: u.UlkeAdi,
        durum: isTurkiye ? 'aktif' : 'potansiyel',
        onerilenOran: oran,
        onerilenMiktar: Math.round(aylikKapasite * oran / 100),
        lojistikMaliyet: parseFloat(u.Maliyet) || 100,
        teslimSuresi: parseInt(u.Sure) || 5
      };
    });
    
    res.json({
      success: true,
      data: {
        ay: secilenAy,
        ayAdi: ayIsimleri[secilenAy - 1],
        sezon: sezon,
        tahminiTalep: Math.round(parseFloat(mevsimsel[0]?.Talep) || 0),
        tahminiKapasite: Math.round(aylikKapasite),
        oneri: oneri,
        pazarDagilimi: dagilim,
        kararOzeti: {
          baslik: `${ayIsimleri[secilenAy - 1]} Ayı İhracat Stratejisi`,
          aciklama: oneri,
          oncelikliPazar: dagilim[0]?.ulkeAdi || 'Türkiye',
          toplamSevkiyat: Math.round(aylikKapasite)
        }
      }
    });
  } catch (error) {
    console.error('Optimizasyon hatası:', error);
    res.status(500).json({
      success: false,
      message: 'Optimizasyon hesaplanamadı',
      error: error.message
    });
  }
}

module.exports = {
  kurSimulasyonController,
  canliKurGetirController,
  kurRiskiDashboardController,
  fiyatOptimizasyonController,
  talepYogunlukHaritasiController,
  vergiTipleriController,
  mevcutVergiOranlariController,
  vergiSimulasyonController,
  pazarOnceliklendirmeController,
  pazarDetayController,
  sozlesmeleriListeleController,
  sozlesmeFinansmanController,
  sozlesmeMevsimselAnalizController,
  talepArtisTrendiController,
  talepTahminController,
  uretimArtisiController,
  yeniUlkeSenaryoController,
  mevsimselPatternController,
  kapasiteOzetController,
  turkiyeTalepTrendiController,
  talepTahminiController,
  kapasiteAnaliziController,
  kapasiteIhtiyaciController,
  arsaOnerisiController,
  senaryoAnaliziController,
  ulkeTalepListesiController,
  yeniPazarSenaryoController,
  sertifikaListesiController,
  sertifikaROIController,
  sertifikaKarsilastirmaController,
  sertifikaROIEgrisiController,
  urunFormuVerileriController,
  urunFormuKarsilastirmaController,
  urunFormuKarEgrisiController,
  depolamaVerileriController,
  depolamaSimulasyonController,
  piyasayaSurmeZamaniController,
  // 10. Lojistik Yöntem Seçimi
  lojistikUlkeListesiController,
  lojistikSirketListesiController,
  lojistikAnalizController,
  lojistikKarsilastirmaController,
  lojistikKPIController,
  // 11. İhracat Sezon Takvimi
  sezonTakvimiKPIController,
  sezonTakvimiAylikController,
  sezonTakvimiPazarBazliController,
  sezonTakvimiOptimizasyonController,
  // Dashboard Endpoints (Ana Sayfa için)
  kurRiskiDashboardController
};

