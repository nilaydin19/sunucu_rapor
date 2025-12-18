-- Kur Duyarlılık Analizi Stored Procedure
-- Farklı kur senaryolarının maliyet ve karlılık etkisini hesaplar

DELIMITER //

DROP PROCEDURE IF EXISTS sp_KurDuyarlilikAnalizi //

CREATE PROCEDURE sp_KurDuyarlilikAnalizi(
    IN p_HedefKur DECIMAL(10,4),
    IN p_TahminiHacim_Ton DECIMAL(10,2),
    OUT p_SimulasyonKar DECIMAL(15,2)
)
BEGIN
    DECLARE v_MevcutKur DECIMAL(10,4);
    DECLARE v_BirimMaliyet_USD DECIMAL(10,2);
    DECLARE v_BirimSatisFiyat_USD DECIMAL(10,2);
    DECLARE v_ToplamMaliyet_USD DECIMAL(15,2);
    DECLARE v_ToplamGelir_USD DECIMAL(15,2);
    DECLARE v_ToplamMaliyet_TL DECIMAL(15,2);
    DECLARE v_ToplamGelir_TL DECIMAL(15,2);
    
    -- Mevcut kuru al
    SELECT DolarKuru INTO v_MevcutKur 
    FROM kur_tarihsel 
    ORDER BY Tarih DESC 
    LIMIT 1;
    
    -- Varsayılan değerler (veri yoksa)
    IF v_MevcutKur IS NULL THEN
        SET v_MevcutKur = 34.00;
    END IF;
    
    -- Birim maliyeti hesapla (üretim alanlarından ortalama)
    SELECT COALESCE(AVG(Maliyet_USD / NULLIF(MevcutKapasite_Ton, 0)), 500) 
    INTO v_BirimMaliyet_USD
    FROM uretim_alanlari
    WHERE MevcutKapasite_Ton > 0;
    
    -- Birim satış fiyatı (pazar verilerinden ortalama veya varsayılan)
    SELECT COALESCE(AVG(BirimFiyat_USD), 5.00)
    INTO v_BirimSatisFiyat_USD
    FROM fiyat_karsilastirma;
    
    -- Eğer fiyat tablosu boşsa varsayılan değer
    IF v_BirimSatisFiyat_USD IS NULL OR v_BirimSatisFiyat_USD = 0 THEN
        SET v_BirimSatisFiyat_USD = 5.00;
    END IF;
    
    -- Toplam maliyet ve gelir hesapla (USD)
    SET v_ToplamMaliyet_USD = v_BirimMaliyet_USD * p_TahminiHacim_Ton;
    SET v_ToplamGelir_USD = v_BirimSatisFiyat_USD * p_TahminiHacim_Ton * 1000; -- Ton -> kg
    
    -- TL karşılıkları (hedef kur ile)
    SET v_ToplamMaliyet_TL = v_ToplamMaliyet_USD * p_HedefKur;
    SET v_ToplamGelir_TL = v_ToplamGelir_USD * p_HedefKur;
    
    -- Simülasyon karını hesapla (USD bazında)
    SET p_SimulasyonKar = v_ToplamGelir_USD - v_ToplamMaliyet_USD;
    
    -- Detaylı sonuç tablosu döndür
    SELECT 
        v_MevcutKur AS MevcutKur,
        p_HedefKur AS HedefKur,
        ((p_HedefKur - v_MevcutKur) / v_MevcutKur * 100) AS KurDegisimYuzde,
        v_BirimMaliyet_USD AS BirimMaliyet_USD,
        v_BirimSatisFiyat_USD AS BirimSatisFiyat_USD,
        p_TahminiHacim_Ton AS TahminiHacim_Ton,
        v_ToplamMaliyet_USD AS ToplamMaliyet_USD,
        v_ToplamGelir_USD AS ToplamGelir_USD,
        v_ToplamMaliyet_TL AS ToplamMaliyet_TL,
        v_ToplamGelir_TL AS ToplamGelir_TL,
        p_SimulasyonKar AS SimulasyonKar_USD,
        (p_SimulasyonKar * p_HedefKur) AS SimulasyonKar_TL;
END //

DELIMITER ;


