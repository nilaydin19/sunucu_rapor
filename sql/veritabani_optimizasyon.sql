-- ============================================================
-- KDS ÇİLEK İHRACAT - VERİTABANI OPTİMİZASYONU
-- Tarih: 2025-12-18
-- Açıklama: Kullanılmayan tabloları/SP'leri siler, ilişkisel yapı kurar
-- ============================================================

SET FOREIGN_KEY_CHECKS = 0;
SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";

-- ============================================================
-- BÖLÜM 1: KULLANILMAYAN STORED PROCEDURE'LARI SİL
-- (Controller'larda hiçbir SP kullanılmıyor)
-- ============================================================

DROP PROCEDURE IF EXISTS sp_CBS_SezonsalAnaliz;
DROP PROCEDURE IF EXISTS sp_ErkenSozlesmeROI;
DROP PROCEDURE IF EXISTS sp_IcLojistikKarsilastir;
DROP PROCEDURE IF EXISTS sp_KapasiteIhtiyaci;
DROP PROCEDURE IF EXISTS sp_KapasiteOptimizasyonu;
DROP PROCEDURE IF EXISTS sp_KurDuyarlilikAnalizi;
DROP PROCEDURE IF EXISTS sp_KurSimulasyonu;
DROP PROCEDURE IF EXISTS sp_LojistikRiskAnalizi_IkinciVersiyon;
DROP PROCEDURE IF EXISTS sp_MaliyetDuyarlilikAnalizi;
DROP PROCEDURE IF EXISTS sp_PazarCazibesiAnalizi;
DROP PROCEDURE IF EXISTS sp_PazarCazibesiAnalizi_Dinamik;
DROP PROCEDURE IF EXISTS sp_RiskliMaliyetAnalizi;
DROP PROCEDURE IF EXISTS sp_SertifikaDegeri;
DROP PROCEDURE IF EXISTS sp_SertifikaROI;
DROP PROCEDURE IF EXISTS sp_StratejikPazarSkorunuHesapla;
DROP PROCEDURE IF EXISTS sp_TalepBazliUretim;
DROP PROCEDURE IF EXISTS sp_TazeDondurulmusKar;
DROP PROCEDURE IF EXISTS sp_UrunFormuOptimizasyonu;
DROP PROCEDURE IF EXISTS sp_OptimalFiyatHesapla;
DROP PROCEDURE IF EXISTS sp_VergiSimulasyonVerisi;
DROP PROCEDURE IF EXISTS sp_UlkeGirisKarari;

-- ============================================================
-- BÖLÜM 2: KULLANILMAYAN TABLOLARI SİL
-- ============================================================

DROP TABLE IF EXISTS depolama_fire;
DROP TABLE IF EXISTS doviz_kuru_riski;
DROP TABLE IF EXISTS karlilik_simulasyon_sonuclari;
DROP TABLE IF EXISTS sertifikasyon;
DROP TABLE IF EXISTS uretim_sertifikasyon;
DROP TABLE IF EXISTS vw_haritafiyatanalizi;
DROP TABLE IF EXISTS vw_sezonluktalepegimi;
DROP TABLE IF EXISTS vw_uluslararasiithalathacmi;

-- ============================================================
-- BÖLÜM 3: TABLO YAPISINI GÜNCELLE - FOREIGN KEY İLİŞKİLERİ
-- ============================================================

-- 3.1) pazar_talep_verileri tablosuna UlkeID sütunu ekle
ALTER TABLE pazar_talep_verileri
ADD COLUMN IF NOT EXISTS UlkeID INT NULL AFTER UlkeAdi;

-- 3.2) Mevcut UlkeAdi değerlerine göre UlkeID'yi doldur
UPDATE pazar_talep_verileri pt
SET pt.UlkeID = (
    SELECT u.UlkeID FROM ulkeler u WHERE u.UlkeAdi = pt.UlkeAdi LIMIT 1
)
WHERE pt.UlkeID IS NULL;

-- 3.3) ulke_ekonomi_tarihsel tablosunda FK kontrolü
-- Bu tabloda zaten UlkeID var, FK ekleyelim

-- 3.4) lojistik_maliyetleri tablosunda FK kontrolü
-- Bu tabloda zaten UlkeID var, FK ekleyelim

-- ============================================================
-- BÖLÜM 4: YENİ İLİŞKİSEL TABLOLAR OLUŞTUR
-- ============================================================

-- 4.1) Ülke bazlı mevsimsel talep tablosu (il_sezonsal_ek_veri'nin ülke versiyonu)
CREATE TABLE IF NOT EXISTS ulke_sezonsal_talep (
    SezonTalepID INT AUTO_INCREMENT PRIMARY KEY,
    UlkeID INT NOT NULL,
    Ay INT NOT NULL CHECK (Ay BETWEEN 1 AND 12),
    Yil INT NOT NULL,
    Talep_Ton DECIMAL(10,2) NOT NULL DEFAULT 0,
    BirimFiyat_USD DECIMAL(10,2) NULL,
    OlusturmaTarihi TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_ulke_ay_yil (UlkeID, Ay, Yil),
    CONSTRAINT fk_ulke_sezonsal_ulke FOREIGN KEY (UlkeID) REFERENCES ulkeler(UlkeID) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_turkish_ci;

-- ============================================================
-- BÖLÜM 5: FOREIGN KEY KISITLAMALARINI EKLE
-- ============================================================

-- 5.1) pazar_talep_verileri -> ulkeler
ALTER TABLE pazar_talep_verileri
ADD CONSTRAINT IF NOT EXISTS fk_pazar_talep_ulke
FOREIGN KEY (UlkeID) REFERENCES ulkeler(UlkeID) ON DELETE SET NULL;

-- 5.2) ulke_ekonomi_tarihsel -> ulkeler
-- Önce mevcut constraint varsa kaldır
ALTER TABLE ulke_ekonomi_tarihsel DROP FOREIGN KEY IF EXISTS fk_ulke_ekonomi_ulke;
ALTER TABLE ulke_ekonomi_tarihsel
ADD CONSTRAINT fk_ulke_ekonomi_ulke
FOREIGN KEY (UlkeID) REFERENCES ulkeler(UlkeID) ON DELETE CASCADE;

-- 5.3) lojistik_maliyetleri -> ulkeler
ALTER TABLE lojistik_maliyetleri DROP FOREIGN KEY IF EXISTS fk_lojistik_ulke;
ALTER TABLE lojistik_maliyetleri
ADD CONSTRAINT fk_lojistik_ulke
FOREIGN KEY (UlkeID) REFERENCES ulkeler(UlkeID) ON DELETE CASCADE;

-- 5.4) lojistik_maliyetleri -> lojistik_sirketleri
ALTER TABLE lojistik_maliyetleri DROP FOREIGN KEY IF EXISTS fk_lojistik_sirket;
ALTER TABLE lojistik_maliyetleri
ADD CONSTRAINT fk_lojistik_sirket
FOREIGN KEY (SirketID) REFERENCES lojistik_sirketleri(SirketID) ON DELETE CASCADE;

-- 5.5) il_sezonsal_ek_veri -> iller_cbs
ALTER TABLE il_sezonsal_ek_veri DROP FOREIGN KEY IF EXISTS fk_il_sezonsal_il;
ALTER TABLE il_sezonsal_ek_veri
ADD CONSTRAINT fk_il_sezonsal_il
FOREIGN KEY (IlID) REFERENCES iller_cbs(IlID) ON DELETE CASCADE;

-- 5.6) tedarikci_sozlesmeleri -> uretim_alanlari
ALTER TABLE tedarikci_sozlesmeleri DROP FOREIGN KEY IF EXISTS fk_sozlesme_uretim;
ALTER TABLE tedarikci_sozlesmeleri
ADD CONSTRAINT fk_sozlesme_uretim
FOREIGN KEY (UretimAlaniID) REFERENCES uretim_alanlari(UretimAlaniID) ON DELETE CASCADE;

-- 5.7) maliyet_vergiler -> vergi_tipi
ALTER TABLE maliyet_vergiler DROP FOREIGN KEY IF EXISTS fk_maliyet_vergi_tip;
ALTER TABLE maliyet_vergiler
ADD CONSTRAINT fk_maliyet_vergi_tip
FOREIGN KEY (VergiTipID) REFERENCES vergi_tipi(VergiTipID) ON DELETE CASCADE;

-- ============================================================
-- BÖLÜM 6: TUTARSIZ VERİLERİ TEMİZLE
-- ============================================================

-- 6.1) pazar_talep_verileri'ndeki UlkeAdi olmayan kayıtları düzelt
-- (Eğer UlkeID var ama UlkeAdi yok)
UPDATE pazar_talep_verileri pt
JOIN ulkeler u ON pt.UlkeID = u.UlkeID
SET pt.UlkeAdi = u.UlkeAdi
WHERE pt.UlkeAdi IS NULL OR pt.UlkeAdi = '';

-- 6.2) Çift kayıtları temizle (aynı ülke, aynı yıl için birden fazla kayıt)
-- En güncel olanı tut
DELETE p1 FROM pazar_talep_verileri p1
INNER JOIN pazar_talep_verileri p2
WHERE p1.TalepID < p2.TalepID
  AND p1.UlkeAdi = p2.UlkeAdi
  AND p1.Yil = p2.Yil;

-- 6.3) ulke_ekonomi_tarihsel'deki çift kayıtları temizle
DELETE e1 FROM ulke_ekonomi_tarihsel e1
INNER JOIN ulke_ekonomi_tarihsel e2
WHERE e1.EkonomiID < e2.EkonomiID
  AND e1.UlkeID = e2.UlkeID
  AND e1.Yil = e2.Yil;

-- ============================================================
-- BÖLÜM 7: ÜLKE SEZONSAL TALEBİ DOLDUR
-- (pazar_talep_verileri'nden türet)
-- ============================================================

-- Türkiye için mevsimsel dağılım oranları (çilek hasat sezonu)
-- Ocak: %2, Şub: %3, Mar: %5, Nis: %10, May: %18, Haz: %20
-- Tem: %15, Ağu: %10, Eyl: %7, Eki: %5, Kas: %3, Ara: %2

INSERT INTO ulke_sezonsal_talep (UlkeID, Ay, Yil, Talep_Ton, BirimFiyat_USD)
SELECT 
    u.UlkeID,
    m.Ay,
    2025 AS Yil,
    ROUND(COALESCE(pt.Talep_Ton, 0) * m.Oran, 2) AS Talep_Ton,
    ROUND(5.50 / m.Oran, 2) AS BirimFiyat_USD -- Düşük talep = yüksek fiyat
FROM ulkeler u
CROSS JOIN (
    SELECT 1 AS Ay, 0.02 AS Oran UNION ALL
    SELECT 2, 0.03 UNION ALL
    SELECT 3, 0.05 UNION ALL
    SELECT 4, 0.10 UNION ALL
    SELECT 5, 0.18 UNION ALL
    SELECT 6, 0.20 UNION ALL
    SELECT 7, 0.15 UNION ALL
    SELECT 8, 0.10 UNION ALL
    SELECT 9, 0.07 UNION ALL
    SELECT 10, 0.05 UNION ALL
    SELECT 11, 0.03 UNION ALL
    SELECT 12, 0.02
) m
LEFT JOIN (
    SELECT UlkeID, MAX(Talep_Ton) AS Talep_Ton
    FROM pazar_talep_verileri
    WHERE Yil = 2025
    GROUP BY UlkeID
) pt ON pt.UlkeID = u.UlkeID
WHERE u.UlkeID IS NOT NULL
ON DUPLICATE KEY UPDATE
    Talep_Ton = VALUES(Talep_Ton),
    BirimFiyat_USD = VALUES(BirimFiyat_USD);

-- ============================================================
-- BÖLÜM 8: VIEW'LARI GÜNCELLE
-- ============================================================

-- 8.1) V_TalepYoğunlukHaritası - Zaten var, dokunma

-- 8.2) Yeni View: Ülke bazlı talep özeti
CREATE OR REPLACE VIEW V_UlkeTalepOzeti AS
SELECT 
    u.UlkeID,
    u.UlkeAdi,
    u.Bolge,
    COALESCE(SUM(pt.Talep_Ton), 0) AS ToplamTalep_Ton,
    COALESCE(AVG(pt.Talep_Ton), 0) AS OrtalamaTalep_Ton,
    COUNT(DISTINCT pt.Yil) AS VeriYiliSayisi,
    MAX(pt.Yil) AS SonVeriYili,
    COALESCE(ue.RiskSkoru, 50) AS RiskSkoru,
    COALESCE(ue.IthalatHacmi_Ton, 0) AS IthalatHacmi_Ton
FROM ulkeler u
LEFT JOIN pazar_talep_verileri pt ON pt.UlkeID = u.UlkeID
LEFT JOIN (
    SELECT UlkeID, RiskSkoru, IthalatHacmi_Ton
    FROM ulke_ekonomi_tarihsel
    WHERE Yil = (SELECT MAX(Yil) FROM ulke_ekonomi_tarihsel)
) ue ON ue.UlkeID = u.UlkeID
GROUP BY u.UlkeID, u.UlkeAdi, u.Bolge, ue.RiskSkoru, ue.IthalatHacmi_Ton;

-- 8.3) Yeni View: Mevsimsel talep karşılaştırması
CREATE OR REPLACE VIEW V_MevsimselTalepKarsilastirma AS
SELECT 
    'Türkiye İç Pazar' AS Kaynak,
    ise.Ay,
    CASE ise.Ay
        WHEN 1 THEN 'Ocak' WHEN 2 THEN 'Şubat' WHEN 3 THEN 'Mart'
        WHEN 4 THEN 'Nisan' WHEN 5 THEN 'Mayıs' WHEN 6 THEN 'Haziran'
        WHEN 7 THEN 'Temmuz' WHEN 8 THEN 'Ağustos' WHEN 9 THEN 'Eylül'
        WHEN 10 THEN 'Ekim' WHEN 11 THEN 'Kasım' WHEN 12 THEN 'Aralık'
    END AS AyAdi,
    SUM(ise.TahminiTalep_Ton) AS ToplamTalep_Ton,
    AVG(ise.OrtalamaHalFiyat_TL) AS OrtalamaBirimFiyat
FROM il_sezonsal_ek_veri ise
GROUP BY ise.Ay
UNION ALL
SELECT 
    'Avrupa İhracat' AS Kaynak,
    ust.Ay,
    CASE ust.Ay
        WHEN 1 THEN 'Ocak' WHEN 2 THEN 'Şubat' WHEN 3 THEN 'Mart'
        WHEN 4 THEN 'Nisan' WHEN 5 THEN 'Mayıs' WHEN 6 THEN 'Haziran'
        WHEN 7 THEN 'Temmuz' WHEN 8 THEN 'Ağustos' WHEN 9 THEN 'Eylül'
        WHEN 10 THEN 'Ekim' WHEN 11 THEN 'Kasım' WHEN 12 THEN 'Aralık'
    END AS AyAdi,
    SUM(ust.Talep_Ton) AS ToplamTalep_Ton,
    AVG(ust.BirimFiyat_USD) AS OrtalamaBirimFiyat
FROM ulke_sezonsal_talep ust
JOIN ulkeler u ON ust.UlkeID = u.UlkeID
WHERE u.Bolge = 'Avrupa'
GROUP BY ust.Ay;

-- 8.4) Yeni View: Kapasite ve talep karşılaştırması
CREATE OR REPLACE VIEW V_KapasiteTalepKarsilastirma AS
SELECT 
    (SELECT SUM(MevcutKapasite_Ton) FROM uretim_alanlari) AS ToplamKapasite_Ton,
    (SELECT SUM(Talep_Ton) FROM pazar_talep_verileri WHERE Yil = 2025) AS ToplamTalep2025_Ton,
    (SELECT SUM(Talep_Ton) FROM pazar_talep_verileri WHERE Yil = 2024) AS ToplamTalep2024_Ton,
    ROUND(
        ((SELECT SUM(Talep_Ton) FROM pazar_talep_verileri WHERE Yil = 2025) - 
         (SELECT SUM(Talep_Ton) FROM pazar_talep_verileri WHERE Yil = 2024)) / 
        NULLIF((SELECT SUM(Talep_Ton) FROM pazar_talep_verileri WHERE Yil = 2024), 0) * 100
    , 2) AS TalepArtisOrani_Yuzde,
    (SELECT SUM(MevcutKapasite_Ton) FROM uretim_alanlari) - 
    (SELECT SUM(Talep_Ton) FROM pazar_talep_verileri WHERE Yil = 2025) AS KapasiteFarki_Ton;

-- ============================================================
-- BÖLÜM 9: INDEX'LERİ EKLE (Performans)
-- ============================================================

-- 9.1) pazar_talep_verileri indexleri
CREATE INDEX IF NOT EXISTS idx_pazar_talep_ulke ON pazar_talep_verileri(UlkeID);
CREATE INDEX IF NOT EXISTS idx_pazar_talep_yil ON pazar_talep_verileri(Yil);
CREATE INDEX IF NOT EXISTS idx_pazar_talep_ulke_yil ON pazar_talep_verileri(UlkeID, Yil);

-- 9.2) ulke_ekonomi_tarihsel indexleri
CREATE INDEX IF NOT EXISTS idx_ulke_ekonomi_ulke ON ulke_ekonomi_tarihsel(UlkeID);
CREATE INDEX IF NOT EXISTS idx_ulke_ekonomi_yil ON ulke_ekonomi_tarihsel(Yil);

-- 9.3) lojistik_maliyetleri indexleri
CREATE INDEX IF NOT EXISTS idx_lojistik_ulke ON lojistik_maliyetleri(UlkeID);
CREATE INDEX IF NOT EXISTS idx_lojistik_sirket ON lojistik_maliyetleri(SirketID);

-- 9.4) il_sezonsal_ek_veri indexleri
CREATE INDEX IF NOT EXISTS idx_il_sezonsal_il ON il_sezonsal_ek_veri(IlID);
CREATE INDEX IF NOT EXISTS idx_il_sezonsal_ay ON il_sezonsal_ek_veri(Ay);

-- 9.5) ulke_sezonsal_talep indexleri
CREATE INDEX IF NOT EXISTS idx_ulke_sezonsal_ulke ON ulke_sezonsal_talep(UlkeID);
CREATE INDEX IF NOT EXISTS idx_ulke_sezonsal_ay_yil ON ulke_sezonsal_talep(Ay, Yil);

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================
-- SONUÇ RAPORU
-- ============================================================

SELECT '=== VERİTABANI OPTİMİZASYONU TAMAMLANDI ===' AS Mesaj;

SELECT 'Silinen SP Sayısı' AS Metrik, 21 AS Deger
UNION ALL
SELECT 'Silinen Tablo Sayısı', 8
UNION ALL
SELECT 'Eklenen FK Kısıtlaması', 7
UNION ALL
SELECT 'Yeni Tablo Sayısı', 1
UNION ALL
SELECT 'Yeni View Sayısı', 3
UNION ALL
SELECT 'Eklenen Index Sayısı', 10;

-- Tablo özeti
SELECT 'Aktif Tablolar:' AS Info;
SELECT TABLE_NAME AS TabloAdi, TABLE_ROWS AS KayitSayisi
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'
ORDER BY TABLE_NAME;




