-- =====================================================
-- VERİTABANI OPTİMİZASYON SCRIPTI v1.1
-- Tarih: 2024-12-18
-- Amaç: İlişkisellik ve tutarlılık iyileştirmeleri
-- =====================================================

-- =====================================================
-- BÖLÜM 1: MyISAM → InnoDB DÖNÜŞÜMÜ
-- =====================================================

-- pazar_talep_verileri tablosunu InnoDB'ye çevir
ALTER TABLE pazar_talep_verileri ENGINE = InnoDB;

-- il_sezonsal_ek_veri tablosunu InnoDB'ye çevir
ALTER TABLE il_sezonsal_ek_veri ENGINE = InnoDB;

-- isleme_ve_lojistik_maliyetleri tablosunu InnoDB'ye çevir
ALTER TABLE isleme_ve_lojistik_maliyetleri ENGINE = InnoDB;

-- doviz_kuru_riski tablosunu InnoDB'ye çevir (varsa)
ALTER TABLE doviz_kuru_riski ENGINE = InnoDB;

SELECT 'BÖLÜM 1 TAMAMLANDI: Tüm tablolar InnoDB''ye dönüştürüldü' AS Durum;

-- =====================================================
-- BÖLÜM 2: TEKRAR EDEN VERİLERİ TEMİZLE
-- =====================================================

-- pazar_talep_verileri tablosundaki tekrar eden kayıtları sil
-- (Hollanda, Fransa, Suudi Arabistan verileri 2 kez var)

-- Önce tekrarlı kayıtları kontrol et
SELECT UlkeAdi, Yil, COUNT(*) as Tekrar 
FROM pazar_talep_verileri 
GROUP BY UlkeAdi, Yil 
HAVING COUNT(*) > 1;

-- Tekrarlı kayıtları sil (en düşük ID'li olanı tut)
DELETE p1 FROM pazar_talep_verileri p1
INNER JOIN pazar_talep_verileri p2 
WHERE p1.TalepID > p2.TalepID 
  AND p1.UlkeAdi = p2.UlkeAdi 
  AND p1.Yil = p2.Yil;

SELECT 'BÖLÜM 2 TAMAMLANDI: Tekrar eden veriler temizlendi' AS Durum;

-- =====================================================
-- BÖLÜM 3: ULKEID SÜTUNU EKLE VE DOLDUR
-- =====================================================

-- pazar_talep_verileri tablosuna UlkeID sütunu ekle (yoksa)
ALTER TABLE pazar_talep_verileri 
ADD COLUMN IF NOT EXISTS UlkeID INT DEFAULT NULL AFTER UlkeAdi;

-- UlkeID'leri ulkeler tablosundan doldur
UPDATE pazar_talep_verileri ptv
JOIN ulkeler u ON ptv.UlkeAdi = u.UlkeAdi
SET ptv.UlkeID = u.UlkeID
WHERE ptv.UlkeID IS NULL;

SELECT 'BÖLÜM 3 TAMAMLANDI: UlkeID sütunu eklendi ve dolduruldu' AS Durum;

-- =====================================================
-- BÖLÜM 4: FOREIGN KEY İLİŞKİLERİ EKLE
-- =====================================================

-- 4.1: pazar_talep_verileri → ulkeler
ALTER TABLE pazar_talep_verileri
ADD CONSTRAINT fk_pazar_talep_ulke 
FOREIGN KEY (UlkeID) REFERENCES ulkeler(UlkeID)
ON DELETE CASCADE ON UPDATE CASCADE;

-- 4.2: il_sezonsal_ek_veri → iller_cbs
ALTER TABLE il_sezonsal_ek_veri
ADD CONSTRAINT fk_sezonsal_il 
FOREIGN KEY (IlID) REFERENCES iller_cbs(IlID)
ON DELETE CASCADE ON UPDATE CASCADE;

-- 4.3: kur_tarihsel tablosuna KurID ekle (PK için)
ALTER TABLE kur_tarihsel
ADD COLUMN IF NOT EXISTS KurID INT AUTO_INCREMENT PRIMARY KEY FIRST;

SELECT 'BÖLÜM 4 TAMAMLANDI: Foreign Key ilişkileri eklendi' AS Durum;

-- =====================================================
-- BÖLÜM 5: INDEX EKLE (PERFORMANS)
-- =====================================================

-- pazar_talep_verileri için index
CREATE INDEX IF NOT EXISTS idx_pazar_ulke_yil ON pazar_talep_verileri(UlkeID, Yil);

-- il_sezonsal_ek_veri için index
CREATE INDEX IF NOT EXISTS idx_sezonsal_il_ay ON il_sezonsal_ek_veri(IlID, Ay);

-- ulke_ekonomi_tarihsel için index
CREATE INDEX IF NOT EXISTS idx_ekonomi_ulke_yil ON ulke_ekonomi_tarihsel(UlkeID, Yil);

SELECT 'BÖLÜM 5 TAMAMLANDI: Indexler eklendi' AS Durum;

-- =====================================================
-- BÖLÜM 6: TUTARLILIK KONTROL
-- =====================================================

-- İlişki kontrolü
SELECT 'İLİŞKİ KONTROL RAPORU:' AS Baslik;

SELECT 
    'pazar_talep_verileri' AS Tablo,
    COUNT(*) AS ToplamKayit,
    SUM(CASE WHEN UlkeID IS NULL THEN 1 ELSE 0 END) AS UlkeIDNullSayisi
FROM pazar_talep_verileri;

SELECT 
    'il_sezonsal_ek_veri' AS Tablo,
    COUNT(*) AS ToplamKayit,
    COUNT(DISTINCT IlID) AS BenzersizIlSayisi
FROM il_sezonsal_ek_veri;

-- Foreign Key listesi
SELECT 
    TABLE_NAME,
    COLUMN_NAME,
    CONSTRAINT_NAME,
    REFERENCED_TABLE_NAME,
    REFERENCED_COLUMN_NAME
FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA = DATABASE()
  AND REFERENCED_TABLE_NAME IS NOT NULL
ORDER BY TABLE_NAME;

SELECT 'OPTİMİZASYON TAMAMLANDI!' AS Sonuc;


