-- Mevcut Maliyet Kur Etkisi View
-- Üretim maliyetlerinin kur bazlı hesaplaması

DROP VIEW IF EXISTS V_MevcutMaliyetKurEtkisi;

CREATE VIEW V_MevcutMaliyetKurEtkisi AS
SELECT 
    ua.UretimAlaniID,
    ua.IlAdi,
    ua.UretimAlani_m2,
    ua.MevcutKapasite_Ton,
    ua.Maliyet_USD,
    -- Güncel kuru al
    (SELECT DolarKuru FROM kur_tarihsel ORDER BY Tarih DESC LIMIT 1) AS GuncelKur,
    -- TL karşılığını hesapla
    ua.Maliyet_USD * (SELECT DolarKuru FROM kur_tarihsel ORDER BY Tarih DESC LIMIT 1) AS Maliyet_TL,
    -- Toplam değerler
    ua.Maliyet_USD AS ToplamMaliyet_USD,
    ua.Maliyet_USD * (SELECT DolarKuru FROM kur_tarihsel ORDER BY Tarih DESC LIMIT 1) AS ToplamMaliyet_TL
FROM uretim_alanlari ua;


