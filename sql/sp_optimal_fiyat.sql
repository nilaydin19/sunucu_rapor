-- Optimal Fiyat Hesaplama Stored Procedure
-- İl bazlı talep yoğunluğuna göre optimal fiyat aralığı hesaplar

DROP PROCEDURE IF EXISTS sp_OptimalFiyatHesapla;

DELIMITER //

CREATE PROCEDURE sp_OptimalFiyatHesapla(
    IN p_IlID INT,
    IN p_UrunTipi VARCHAR(50),
    IN p_Ay INT,
    OUT p_OptimalFiyatMin DECIMAL(10,2),
    OUT p_OptimalFiyatMax DECIMAL(10,2),
    OUT p_OnerilenFiyat DECIMAL(10,2)
)
BEGIN
    DECLARE v_TalepSkoru DECIMAL(10,2) DEFAULT 50;
    DECLARE v_OrtalamaTalep DECIMAL(10,2) DEFAULT 100;
    DECLARE v_BaseFiyatMin DECIMAL(10,2) DEFAULT 15.00;
    DECLARE v_BaseFiyatMax DECIMAL(10,2) DEFAULT 25.00;
    DECLARE v_MevsimselCarpan DECIMAL(5,2) DEFAULT 1.0;
    
    -- İl bazlı talep skorunu al
    SELECT 
        COALESCE(AVG(TalepSkoru), 50),
        COALESCE(AVG(TahminiTalep_Ton), 100)
    INTO v_TalepSkoru, v_OrtalamaTalep
    FROM il_sezonsal_ek_veri
    WHERE IlID = p_IlID
    AND (p_Ay IS NULL OR Ay = p_Ay);
    
    -- Mevsimsel çarpan hesapla
    IF p_Ay IS NOT NULL THEN
        -- Yaz ayları (Haziran-Ağustos) düşük fiyat
        IF p_Ay IN (6, 7, 8) THEN
            SET v_MevsimselCarpan = 0.85;
        -- Kış ayları (Aralık-Şubat) yüksek fiyat
        ELSEIF p_Ay IN (12, 1, 2) THEN
            SET v_MevsimselCarpan = 1.25;
        -- İlkbahar (Mart-Mayıs) orta-yüksek
        ELSEIF p_Ay IN (3, 4, 5) THEN
            SET v_MevsimselCarpan = 1.10;
        -- Sonbahar (Eylül-Kasım) orta
        ELSE
            SET v_MevsimselCarpan = 1.0;
        END IF;
    END IF;
    
    -- Talep skoruna göre fiyat ayarla
    -- Yüksek talep = yüksek fiyat
    IF v_TalepSkoru >= 70 THEN
        SET v_BaseFiyatMin = 20.00;
        SET v_BaseFiyatMax = 30.00;
    ELSEIF v_TalepSkoru >= 40 THEN
        SET v_BaseFiyatMin = 15.00;
        SET v_BaseFiyatMax = 22.00;
    ELSE
        SET v_BaseFiyatMin = 12.00;
        SET v_BaseFiyatMax = 18.00;
    END IF;
    
    -- Mevsimsel çarpanı uygula
    SET p_OptimalFiyatMin = ROUND(v_BaseFiyatMin * v_MevsimselCarpan, 2);
    SET p_OptimalFiyatMax = ROUND(v_BaseFiyatMax * v_MevsimselCarpan, 2);
    SET p_OnerilenFiyat = ROUND((p_OptimalFiyatMin + p_OptimalFiyatMax) / 2, 2);
    
END //

DELIMITER ;


