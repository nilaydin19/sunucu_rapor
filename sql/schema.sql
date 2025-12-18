-- phpMyAdmin SQL Dump
-- version 5.2.3
-- https://www.phpmyadmin.net/
--
-- Anamakine: 127.0.0.1:3306
-- Üretim Zamanı: 16 Ara 2025, 20:41:29
-- Sunucu sürümü: 8.4.7
-- PHP Sürümü: 8.3.28

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Veritabanı: `kds_cilek_ihracat` veya `kds_db`
-- Not: Veritabanı adını .env dosyasında belirleyebilirsiniz
--

DELIMITER $$
--
-- Yordamlar
--
DROP PROCEDURE IF EXISTS `sp_CBS_SezonsalAnaliz`$$
CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_CBS_SezonsalAnaliz` (IN `p_Ay` INT)   BEGIN
    SELECT
        i.IlAdi,
        IFNULL(ise.OrtalamaHalFiyat_TL, 0.00) AS OrtalamaHalFiyat_TL,
        IFNULL(ise.TahminiTalep_Ton, 0.00) AS TahminiTalep_Ton,
        
        CASE
            WHEN p_Ay = 1 THEN 'KIŞ (Fiyat Odaklı Pazar)'
            WHEN p_Ay = 6 THEN 'YAZ (Hacim Odaklı Pazar)'
            ELSE 'Belirlenemeyen Mevsim'
        END AS Mevsimsel_Yorum,
        
        i.CografiKonum AS Harita_Konumu 
        
    FROM iller_cbs i 
    LEFT JOIN il_sezonsal_ek_veri ise ON ise.IlID = i.IlID AND ise.Ay = p_Ay
    WHERE ise.Ay = p_Ay
    ORDER BY TahminiTalep_Ton DESC;
END$$

DROP PROCEDURE IF EXISTS `sp_ErkenSozlesmeROI`$$
CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_ErkenSozlesmeROI` (IN `p_ErkenSozlesmeFiyati` DECIMAL(10,2), IN `p_PazarFiyati` DECIMAL(10,2), IN `p_Hacim_KG` INT, OUT `p_EkstraKar_USD` DECIMAL(15,2))   BEGIN
    DECLARE v_BirimFark DECIMAL(10,2);
    
    SET v_BirimFark = p_PazarFiyati - p_ErkenSozlesmeFiyati;
    
    
    SET p_EkstraKar_USD = v_BirimFark * p_Hacim_KG;
    
    
END$$

DROP PROCEDURE IF EXISTS `sp_IcLojistikKarsilastir`$$
CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_IcLojistikKarsilastir` (IN `p_UlkeAdi` VARCHAR(100), OUT `p_HavaSkor` DECIMAL(10,2), OUT `p_DenizSkor` DECIMAL(10,2))   BEGIN
    DECLARE V_UlkeID INT;
    
    
    SELECT UlkeID INTO V_UlkeID FROM ULKELER WHERE UlkeAdi = p_UlkeAdi;
    
    
    SELECT AVG(100 / (LM.BirimMaliyet_USD * LM.Sure_Gun))
    INTO p_HavaSkor
    FROM LOJISTIK_MALIYETLERI LM WHERE LM.UlkeID = V_UlkeID AND LM.TasimaTuru = 'HAVA';
    
   
    SELECT AVG(100 / (LM.BirimMaliyet_USD * LM.Sure_Gun))
    INTO p_DenizSkor
    FROM LOJISTIK_MALIYETLERI LM WHERE LM.UlkeID = V_UlkeID AND LM.TasimaTuru = 'DENIZ';

  
    INSERT INTO KARLILIK_SIMULASYON_SONUCLARI (Gelecek_Net_Karlilik_USD, Durum)
    VALUES (p_HavaSkor, CONCAT(p_UlkeAdi, ' İçi Hava Lojistik Skoru'));
    INSERT INTO KARLILIK_SIMULASYON_SONUCLARI (Gelecek_Net_Karlilik_USD, Durum)
    VALUES (p_DenizSkor, CONCAT(p_UlkeAdi, ' İçi Deniz Lojistik Skoru'));
END$$

DROP PROCEDURE IF EXISTS `sp_KapasiteIhtiyaci`$$
CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_KapasiteIhtiyaci` (IN `p_GecenSenekiTurkiyeIhracati_Ton` INT, IN `p_YeniPazarHacmi_Ton` INT, OUT `p_Ihtiyac_Ton` INT)   BEGIN
    DECLARE V_MevcutKapasite_Ton INT;
    DECLARE V_ToplamGerekliKapasite_Ton INT;


    SELECT SUM(MevcutKapasite_Ton) INTO V_MevcutKapasite_Ton 
    FROM URETIM_ALANLARI;
    
    
    SET V_ToplamGerekliKapasite_Ton = p_GecenSenekiTurkiyeIhracati_Ton + p_YeniPazarHacmi_Ton;


    SET p_Ihtiyac_Ton = V_ToplamGerekliKapasite_Ton - V_MevcutKapasite_Ton;

   
    INSERT INTO KARLILIK_SIMULASYON_SONUCLARI (Gelecek_Net_Karlilik_USD, Durum)
    VALUES (p_Ihtiyac_Ton, CONCAT('Kapasite İhtiyacı: ', p_Ihtiyac_Ton, ' Ton. Gerekli Kapasite ', V_ToplamGerekliKapasite_Ton, ' Ton'));
END$$

DROP PROCEDURE IF EXISTS `sp_KapasiteOptimizasyonu`$$
CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_KapasiteOptimizasyonu` (IN `p_UretimAlaniID` INT, IN `p_ArtisYuzdesi` DECIMAL(5,2), OUT `p_YeniKapasite` INT, OUT `p_ToplamKapasiteYuzdesi` DECIMAL(5,2))   BEGIN
    DECLARE v_MevcutKapasite INT;
    DECLARE v_ToplamKapasite INT;
    
    
    SELECT MevcutKapasite_Ton INTO v_MevcutKapasite
    FROM URETIM_ALANLARI WHERE UretimAlaniID = p_UretimAlaniID;

    SELECT SUM(MevcutKapasite_Ton) INTO v_ToplamKapasite
    FROM URETIM_ALANLARI;
    
    
    SET p_YeniKapasite = v_MevcutKapasite * (1 + p_ArtisYuzdesi);
    
    
    SET p_ToplamKapasiteYuzdesi = (p_YeniKapasite / (v_ToplamKapasite + (p_YeniKapasite - v_MevcutKapasite))) * 100.0;
    
END$$

DROP PROCEDURE IF EXISTS `sp_KurDuyarlilikAnalizi`$$
CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_KurDuyarlilikAnalizi` (IN `p_VarsayilanKur` DECIMAL(10,4), IN `p_TahminiHacim_Ton` INT, OUT `p_SimulasyonKar_USD` DECIMAL(15,2))   BEGIN
    DECLARE V_BaslangicKuru DECIMAL(10, 4);
    DECLARE V_ToplamMaliyet_TL DECIMAL(15, 2);
    DECLARE V_MevcutKar_USD DECIMAL(15, 2);

   
    SELECT DolarKuru INTO V_BaslangicKuru
    FROM KUR_TARIHSEL ORDER BY Tarih DESC LIMIT 1;

   
    SELECT SUM(UA.Maliyet_USD * V_BaslangicKuru) 
    INTO V_ToplamMaliyet_TL 
    FROM URETIM_ALANLARI UA;

    SET V_MevcutKar_USD = (p_TahminiHacim_Ton * 5000.00) - (V_ToplamMaliyet_TL / V_BaslangicKuru);

    SET p_SimulasyonKar_USD = (p_TahminiHacim_Ton * 5000.00) - (V_ToplamMaliyet_TL / p_VarsayilanKur);

    INSERT INTO KARLILIK_SIMULASYON_SONUCLARI (KurVarsayimi, Gelecek_Net_Karlilik_USD, Durum)
    VALUES (V_BaslangicKuru, V_MevcutKar_USD, 'Başlangıç Kuruyla Mevcut Kar');
    
    INSERT INTO KARLILIK_SIMULASYON_SONUCLARI (KurVarsayimi, Gelecek_Net_Karlilik_USD, Durum)
    VALUES (p_VarsayilanKur, p_SimulasyonKar_USD, CONCAT('Gelecek Kur Senaryosu: Kur ', p_VarsayilanKur, ' TL. Farazi Kar.'));
END$$

DROP PROCEDURE IF EXISTS `sp_KurSimulasyonu`$$
CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_KurSimulasyonu` (IN `p_Bitis_Kur` DECIMAL(10,4), IN `p_Miktar_KG` INT, OUT `p_NetKar_TL` DECIMAL(15,2))   BEGIN
    DECLARE v_Baslangic_Kur DECIMAL(10,4);
    DECLARE v_Maliyet_USD DECIMAL(10,4);
    DECLARE v_Satis_USD DECIMAL(10,4);
    DECLARE v_Toplam_Maliyet_TL DECIMAL(15,2);
    DECLARE v_Toplam_Ciro_TL DECIMAL(15,2);
    
   
    SELECT Baslangic_Kur, Birim_Maliyet_USD, Birim_Satis_USD 
    INTO v_Baslangic_Kur, v_Maliyet_USD, v_Satis_USD
    FROM DOVIZ_KURU_RISKI LIMIT 1;

  
    SET v_Toplam_Maliyet_TL = v_Maliyet_USD * v_Baslangic_Kur * p_Miktar_KG;

  
    SET v_Toplam_Ciro_TL = v_Satis_USD * p_Bitis_Kur * p_Miktar_KG;

   
    SET p_NetKar_TL = v_Toplam_Ciro_TL - v_Toplam_Maliyet_TL;

END$$

DROP PROCEDURE IF EXISTS `sp_LojistikRiskAnalizi_IkinciVersiyon`$$
CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_LojistikRiskAnalizi_IkinciVersiyon` (IN `p_Miktar_KG` INT, IN `p_Ulke_Adi_Filtre` VARCHAR(50))   BEGIN
    DECLARE v_Sabit_Maliyet_Hava DECIMAL(10,2) DEFAULT 400.00;
    DECLARE v_Sabit_Maliyet_Deniz DECIMAL(10,2) DEFAULT 1800.00;
    DECLARE v_Sabit_Maliyet_Kara DECIMAL(10,2) DEFAULT 900.00; 
    
    DECLARE v_Fire_Orani_Hava DECIMAL(5,4) DEFAULT 0.0050; 
    DECLARE v_Fire_Orani_Deniz DECIMAL(5,4) DEFAULT 0.0350;
    DECLARE v_Fire_Orani_Kara DECIMAL(5,4) DEFAULT 0.0150; 

    SELECT DISTINCT 
        u.UlkeAdi,
        ls.SirketAdi AS Lojistik_Sirketi,
        lm.TasimaTuru,
        lm.Sure_Gun AS Tahmini_Sure_Gun,
        p_Miktar_KG AS Sevk_Miktari_KG,
        
        CASE 
            WHEN lm.TasimaTuru = 'DENIZ' THEN v_Sabit_Maliyet_Deniz
            WHEN lm.TasimaTuru = 'HAVA' THEN v_Sabit_Maliyet_Hava
            WHEN lm.TasimaTuru = 'KARA' THEN v_Sabit_Maliyet_Kara
            ELSE v_Sabit_Maliyet_Deniz
        END AS Sabit_Maliyet_USD,
        
        CASE 
            WHEN lm.TasimaTuru = 'DENIZ' THEN v_Fire_Orani_Deniz
            WHEN lm.TasimaTuru = 'HAVA' THEN v_Fire_Orani_Hava
            WHEN lm.TasimaTuru = 'KARA' THEN v_Fire_Orani_Kara
            ELSE v_Fire_Orani_Deniz 
        END AS Fire_Orani_Yuzde,

        (
            (
                CASE 
                    WHEN lm.TasimaTuru = 'DENIZ' THEN v_Sabit_Maliyet_Deniz
                    WHEN lm.TasimaTuru = 'HAVA' THEN v_Sabit_Maliyet_Hava
                    WHEN lm.TasimaTuru = 'KARA' THEN v_Sabit_Maliyet_Kara
                    ELSE v_Sabit_Maliyet_Deniz
                END 
                + (lm.BirimMaliyet_USD * p_Miktar_KG)
            ) 
        ) AS Toplam_Maliyet_USD,

        (
            (
                CASE 
                    WHEN lm.TasimaTuru = 'DENIZ' THEN v_Sabit_Maliyet_Deniz
                    WHEN lm.TasimaTuru = 'HAVA' THEN v_Sabit_Maliyet_Hava
                    WHEN lm.TasimaTuru = 'KARA' THEN v_Sabit_Maliyet_Kara
                    ELSE v_Sabit_Maliyet_Deniz
                END 
                + (lm.BirimMaliyet_USD * p_Miktar_KG)
            ) 
            / (p_Miktar_KG * (1 - 
                CASE 
                    WHEN lm.TasimaTuru = 'DENIZ' THEN v_Fire_Orani_Deniz
                    WHEN lm.TasimaTuru = 'HAVA' THEN v_Fire_Orani_Hava
                    WHEN lm.TasimaTuru = 'KARA' THEN v_Fire_Orani_Kara
                    ELSE v_Fire_Orani_Deniz 
                END))
        ) AS Birim_Net_Maliyet_USD
        
    FROM lojistik_maliyetleri lm
    JOIN ulkeler u ON lm.UlkeID = u.UlkeID
    JOIN lojistik_sirketleri ls ON lm.SirketID = ls.SirketID
    WHERE 
        p_Ulke_Adi_Filtre IS NULL OR u.UlkeAdi = p_Ulke_Adi_Filtre
    ORDER BY u.UlkeAdi, Birim_Net_Maliyet_USD ASC; 
END$$

DROP PROCEDURE IF EXISTS `sp_MaliyetDuyarlilikAnalizi`$$
CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_MaliyetDuyarlilikAnalizi` (IN `p_YeniVergiOrani` DECIMAL(5,4), IN `p_HacimTon` INT, OUT `p_NetKar_USD` DECIMAL(15,2))   BEGIN
    DECLARE v_EnvanterMaliyeti DECIMAL(10,2);
    DECLARE v_SatisFiyati DECIMAL(10,2);
    DECLARE v_GuncelKur DECIMAL(10,4);

  
    SELECT Maliyet_USD INTO v_EnvanterMaliyeti FROM URETIM_ALANLARI WHERE UretimAlaniID = 1;
    
    SET v_SatisFiyati = 6.00;
   
    SELECT DolarKuru INTO v_GuncelKur FROM KUR_TARIHSEL ORDER BY Tarih DESC LIMIT 1;

    
    SET p_NetKar_USD = ( (v_SatisFiyati * p_HacimTon * 1000) - (v_EnvanterMaliyeti * p_HacimTon * 1000) ) 
                       * (1.0 - p_YeniVergiOrani);

 
    INSERT INTO KARLILIK_SIMULASYON_SONUCLARI (SimulasyonTarihi, KurVarsayimi, Gelecek_Net_Karlilik_USD, Durum)
    VALUES (NOW(), v_GuncelKur, p_NetKar_USD, CONCAT('VERGİ RİSK ANALİZİ: Yeni Vergi Oranı=', p_YeniVergiOrani * 100, '%'));

END$$

DROP PROCEDURE IF EXISTS `sp_PazarCazibesiAnalizi`$$
CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_PazarCazibesiAnalizi` ()   BEGIN

    WITH Ekonomik_Veri_2025 AS (
        SELECT 
            UlkeID, 
            RiskSkoru, 
            IthalatHacmi_Ton
        FROM ulke_ekonomi_tarihsel
        WHERE Yil = 2025
    ),
  
    Tuketim_Skorlari AS (
        SELECT 10 AS UlkeID, 7 AS Kisisel_Tuketim_Skoru UNION ALL 
        SELECT 2 AS UlkeID, 9 AS Kisisel_Tuketim_Skoru  UNION ALL 
        SELECT 18 AS UlkeID, 4 AS Kisisel_Tuketim_Skoru UNION ALL 
        SELECT 11 AS UlkeID, 3 AS Kisisel_Tuketim_Skoru UNION ALL 
        SELECT 9 AS UlkeID, 6 AS Kisisel_Tuketim_Skoru  UNION ALL 
        SELECT 8 AS UlkeID, 8 AS Kisisel_Tuketim_Skoru  UNION ALL 
        SELECT 4 AS UlkeID, 7 AS Kisisel_Tuketim_Skoru  UNION ALL 
        SELECT 13 AS UlkeID, 2 AS Kisisel_Tuketim_Skoru UNION ALL 
        SELECT 16 AS UlkeID, 5 AS Kisisel_Tuketim_Skoru UNION ALL 
        SELECT 15 AS UlkeID, 6 AS Kisisel_Tuketim_Skoru  UNION ALL
        SELECT 12 AS UlkeID, 4 AS Kisisel_Tuketim_Skoru UNION ALL 
        SELECT 14 AS UlkeID, 3 AS Kisisel_Tuketim_Skoru UNION ALL
        SELECT 3 AS UlkeID, 5 AS Kisisel_Tuketim_Skoru  UNION ALL 
        SELECT 17 AS UlkeID, 6 AS Kisisel_Tuketim_Skoru UNION ALL 
        SELECT 19 AS UlkeID, 4 AS Kisisel_Tuketim_Skoru           
    )
    
    SELECT
        u.UlkeAdi,
     
        IFNULL(ev.IthalatHacmi_Ton, 40000) AS Pazar_Buyuklugu_Ton, 
        ts.Kisisel_Tuketim_Skoru,
        
        IFNULL(ev.RiskSkoru, 3.50) AS Siyasi_Risk_Skoru, 
        

        ROUND(
            (IFNULL(ev.IthalatHacmi_Ton, 40000) / 1000) * ts.Kisisel_Tuketim_Skoru / IFNULL(ev.RiskSkoru, 3.50)
        , 2) AS Pazar_Cazibesi_Skoru,
        
  
        CASE
            WHEN (IFNULL(ev.IthalatHacmi_Ton, 40000) / 1000) * ts.Kisisel_Tuketim_Skoru / IFNULL(ev.RiskSkoru, 3.50) >= 150 THEN 'YUKSEK ÖNCELİK (Yeşil)'
            WHEN (IFNULL(ev.IthalatHacmi_Ton, 40000) / 1000) * ts.Kisisel_Tuketim_Skoru / IFNULL(ev.RiskSkoru, 3.50) >= 50 THEN 'ORTA ÖNCELİK (Sarı)'
            ELSE 'DÜŞÜK ÖNCELİK (Kırmızı)'
        END AS Oncelik_Yorumu
        
    FROM ulkeler u
    LEFT JOIN Ekonomik_Veri_2025 ev ON u.UlkeID = ev.UlkeID
    JOIN Tuketim_Skorlari ts ON u.UlkeID = ts.UlkeID
    WHERE u.UlkeAdi != 'Türkiye' 
    ORDER BY Pazar_Cazibesi_Skoru DESC;
END$$

DROP PROCEDURE IF EXISTS `sp_PazarCazibesiAnalizi_Dinamik`$$
CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_PazarCazibesiAnalizi_Dinamik` ()   BEGIN
    

    WITH Global_Ortalama_Veri AS (
        SELECT 
            u.UlkeID,
            u.UlkeAdi,
            MAX(CASE WHEN uet.Yil = 2025 THEN uet.IthalatHacmi_Ton END) AS IthalatHacmi_Ton_2025,
            MAX(CASE WHEN uet.Yil = 2025 THEN uet.RiskSkoru END) AS RiskSkoru_2025,
            AVG(ptv.Talep_Ton) AS Ortalama_Talep_Ton_5Yil
            
        FROM ulkeler u
        LEFT JOIN ulke_ekonomi_tarihsel uet ON u.UlkeID = uet.UlkeID
        LEFT JOIN pazar_talep_verileri ptv ON u.UlkeAdi = ptv.UlkeAdi
        GROUP BY u.UlkeID, u.UlkeAdi
    ),
    
    
    Tuketim_Skorlari_Dinamik AS (
        SELECT
            *,
            CASE
                WHEN Ortalama_Talep_Ton_5Yil IS NULL THEN 3 
                WHEN Ortalama_Talep_Ton_5Yil >= 400 THEN 9 
                WHEN Ortalama_Talep_Ton_5Yil >= 300 THEN 7 
                WHEN Ortalama_Talep_Ton_5Yil >= 200 THEN 5 
                ELSE 3 
            END AS Dinamik_Tuketim_Skoru
        FROM Global_Ortalama_Veri
    )
    
    SELECT
        t.UlkeAdi,
      
        IFNULL(t.IthalatHacmi_Ton_2025, 40000) AS Pazar_Buyuklugu_Ton, 
        
        t.Dinamik_Tuketim_Skoru AS Kisisel_Tuketim_Skoru,
        
    
        IFNULL(t.RiskSkoru_2025, 3.50) AS Siyasi_Risk_Skoru, 
        
    
        ROUND(
            (IFNULL(t.IthalatHacmi_Ton_2025, 40000) / 1000) * t.Dinamik_Tuketim_Skoru / IFNULL(t.RiskSkoru_2025, 3.50)
        , 2) AS Pazar_Cazibesi_Skoru,
       
        CASE
            WHEN ROUND((IFNULL(t.IthalatHacmi_Ton_2025, 40000) / 1000) * t.Dinamik_Tuketim_Skoru / IFNULL(t.RiskSkoru_2025, 3.50), 2) >= 80 THEN 'YÜKSEK ÖNCELİK (Yeşil)'
            WHEN ROUND((IFNULL(t.IthalatHacmi_Ton_2025, 40000) / 1000) * t.Dinamik_Tuketim_Skoru / IFNULL(t.RiskSkoru_2025, 3.50), 2) >= 40 THEN 'ORTA ÖNCELİK (Sarı)'
            ELSE 'DÜŞÜK ÖNCELİK (Kırmızı)'
        END AS Oncelik_Yorumu
        
    FROM Tuketim_Skorlari_Dinamik t
    WHERE t.UlkeAdi != 'Türkiye'
    ORDER BY Pazar_Cazibesi_Skoru DESC;
END$$

DROP PROCEDURE IF EXISTS `sp_RiskliMaliyetAnalizi`$$
CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_RiskliMaliyetAnalizi` ()   BEGIN
    SELECT 
        ua.AlanAdi AS Uretim_Bolgesi,
        ua.UretimAlaniID AS Alan_ID,
        ua.Maliyet_USD AS Birim_Maliyet_USD,
        ua.KaliteSkoru AS Kalite_Skoru,
        ua.RiskSkoru AS Risk_Skoru,
        
       
        ua.Maliyet_USD * (1 + ua.RiskSkoru / 10) AS Risk_Agirlikli_Maliyet,
        
        
        ua.KaliteSkoru / ua.Maliyet_USD AS Kalite_Maliyet_Orani,
        
        ua.RiskSkoru / ua.KaliteSkoru AS Risk_Yogunlugu
        
    FROM URETIM_ALANLARI ua
    ORDER BY 
        Risk_Agirlikli_Maliyet ASC,  
        Kalite_Maliyet_Orani DESC;   
END$$

DROP PROCEDURE IF EXISTS `sp_SertifikaDegeri`$$
CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_SertifikaDegeri` (IN `p_Hacim_KG` INT, IN `p_BirimSatisFiyati` DECIMAL(10,2), IN `p_SertifikaPrimiYuzdesi` DECIMAL(5,2), OUT `p_EkstraSertifikaKari` DECIMAL(15,2))   BEGIN
    DECLARE v_PremiumFiyat DECIMAL(10,2);
    

    SET v_PremiumFiyat = p_BirimSatisFiyati * p_SertifikaPrimiYuzdesi;
    
   
    SET p_EkstraSertifikaKari = v_PremiumFiyat * p_Hacim_KG;
    
END$$

DROP PROCEDURE IF EXISTS `sp_SertifikaROI`$$
CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_SertifikaROI` (IN `p_SertifikaID` INT, IN `p_Kapasite_Ton` INT, IN `p_OrtalamaSatisFiyati_USD` DECIMAL(10,2), OUT `p_NetGetiriFarki_USD` DECIMAL(15,2))   BEGIN
    DECLARE V_SertifikaliFiyatPrimi DECIMAL(5, 4);
    DECLARE V_SertifikaMaliyeti DECIMAL(10, 2);
    DECLARE V_SertifikasizGelir DECIMAL(15, 2);
    DECLARE V_SertifikaliGelir DECIMAL(15, 2);
    
    SELECT Maliyet_USD, TahminiFiyatPrimi 
    INTO V_SertifikaMaliyeti, V_SertifikaliFiyatPrimi
    FROM SERTIFIKASYON WHERE SertifikaID = p_SertifikaID;


    SET V_SertifikasizGelir = (p_Kapasite_Ton * p_OrtalamaSatisFiyati_USD);
    
    SET V_SertifikaliGelir = (p_Kapasite_Ton * p_OrtalamaSatisFiyati_USD * (1 + V_SertifikaliFiyatPrimi)) - V_SertifikaMaliyeti;
    
    
    SET p_NetGetiriFarki_USD = V_SertifikaliGelir - V_SertifikasizGelir;

  
    INSERT INTO KARLILIK_SIMULASYON_SONUCLARI (Gelecek_Net_Karlilik_USD, Durum)
    VALUES (V_SertifikasizGelir, 'Sertifikasız Satış Geliri');
    INSERT INTO KARLILIK_SIMULASYON_SONUCLARI (Gelecek_Net_Karlilik_USD, Durum)
    VALUES (V_SertifikaliGelir, 'Sertifikalı Satış Net Geliri');
    INSERT INTO KARLILIK_SIMULASYON_SONUCLARI (Gelecek_Net_Karlilik_USD, Durum)
    VALUES (p_NetGetiriFarki_USD, 'Sertifika GETİRİ FARKI');
END$$

DROP PROCEDURE IF EXISTS `sp_StratejikPazarSkorunuHesapla`$$
CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_StratejikPazarSkorunuHesapla` (IN `p_UlkeID` INT, OUT `p_StratejikSkor` DECIMAL(5,2))   BEGIN
    DECLARE v_LojistikMaliyet DECIMAL(10,2);
    DECLARE v_RiskSkoru DECIMAL(4,2);
    DECLARE v_HacimTon INT;
    DECLARE v_EnSonYil INT;


    SELECT MAX(Yil) INTO v_EnSonYil FROM ULKE_EKONOMI_TARIHSEL WHERE UlkeID = p_UlkeID;

  
    SELECT 
        et.RiskSkoru, 
        et.IthalatHacmi_Ton
    INTO 
        v_RiskSkoru, 
        v_HacimTon
    FROM ULKE_EKONOMI_TARIHSEL et
    WHERE et.UlkeID = p_UlkeID AND et.Yil = v_EnSonYil;

   
    SELECT MIN(BirimMaliyet_USD)
    INTO v_LojistikMaliyet
    FROM LOJISTIK_MALIYETLERI
    WHERE UlkeID = p_UlkeID AND TasimaTuru = 'DENIZ';
    
    IF v_LojistikMaliyet IS NULL THEN
        SET v_LojistikMaliyet = 500.00; 
    END IF;

    SET p_StratejikSkor = (v_HacimTon / 10000.0) * (10.0 - v_RiskSkoru) / (v_LojistikMaliyet / 100.0);
    
   
    IF p_StratejikSkor < 0 THEN
        SET p_StratejikSkor = 0.00;
    END IF;

END$$

DROP PROCEDURE IF EXISTS `sp_TalepBazliUretim`$$
CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_TalepBazliUretim` (IN `p_UlkeListesi` VARCHAR(500), OUT `p_HedefUretim_Ton` DECIMAL(10,2))   BEGIN
    DECLARE v_ToplamTalep DECIMAL(10,2) DEFAULT 0.0;
    DECLARE v_TemelTalep DECIMAL(10,2) DEFAULT 0.0;
    
    
    SELECT AVG(Talep_Ton) INTO v_TemelTalep
    FROM PAZAR_TALEP_VERILERI WHERE UlkeAdi = 'Türkiye';
    
   
    SELECT SUM(t.OrtalamaTalep) INTO v_ToplamTalep
    FROM (
        SELECT AVG(Talep_Ton) AS OrtalamaTalep
        FROM PAZAR_TALEP_VERILERI
        WHERE FIND_IN_SET(UlkeAdi, p_UlkeListesi) > 0 AND UlkeAdi != 'Türkiye'
        GROUP BY UlkeAdi
    ) t;

    
    SET p_HedefUretim_Ton = v_ToplamTalep + v_TemelTalep;
    
    IF p_HedefUretim_Ton IS NULL THEN
        SET p_HedefUretim_Ton = v_TemelTalep;
    END IF;

END$$

DROP PROCEDURE IF EXISTS `sp_TazeDondurulmusKar`$$
CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_TazeDondurulmusKar` (IN `p_Miktar_KG` INT, OUT `p_NetKar_Taze` DECIMAL(15,2), OUT `p_NetKar_Dondurulmus` DECIMAL(15,2))   BEGIN
    DECLARE v_TedarikMaliyeti DECIMAL(10,4) DEFAULT 1.5000; 

    DECLARE v_Taze_Fiyat DECIMAL(10,4); DECLARE v_Taze_Fire DECIMAL(5,4); DECLARE v_Taze_IslemMaliyet DECIMAL(10,4);
    DECLARE v_Dondurulmus_Fiyat DECIMAL(10,4); DECLARE v_Dondurulmus_Fire DECIMAL(5,4); DECLARE v_Dondurulmus_IslemMaliyet DECIMAL(10,4);


    SELECT TahminiSatisFiyat_USD, TransferFireOrani, IslemeVeDepolamaMaliyet_USD 
    INTO v_Taze_Fiyat, v_Taze_Fire, v_Taze_IslemMaliyet
    FROM ISLEME_VE_LOJISTIK_MALIYETLERI WHERE UrunTuru = 'TAZE';

    SELECT TahminiSatisFiyat_USD, TransferFireOrani, IslemeVeDepolamaMaliyet_USD 
    INTO v_Dondurulmus_Fiyat, v_Dondurulmus_Fire, v_Dondurulmus_IslemMaliyet
    FROM ISLEME_VE_LOJISTIK_MALIYETLERI WHERE UrunTuru = 'DONDURULMUS';


    SET p_NetKar_Taze = (p_Miktar_KG * (1 - v_Taze_Fire) * v_Taze_Fiyat) - (p_Miktar_KG * (v_TedarikMaliyeti + v_Taze_IslemMaliyet));
    SET p_NetKar_Dondurulmus = (p_Miktar_KG * (1 - v_Dondurulmus_Fire) * v_Dondurulmus_Fiyat) - (p_Miktar_KG * (v_TedarikMaliyeti + v_Dondurulmus_IslemMaliyet));

END$$

DROP PROCEDURE IF EXISTS `sp_UrunFormuOptimizasyonu`$$
CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_UrunFormuOptimizasyonu` (IN `p_BirimSatisFiyati_USD` DECIMAL(10,2), IN `p_DepolamaSuresi_Gun` INT, OUT `p_TazeNetEtki` DECIMAL(10,2), OUT `p_DondurulmusNetEtki` DECIMAL(10,2))   BEGIN
    DECLARE V_TazeFire DECIMAL(5, 4);
    DECLARE V_TazeMaliyet DECIMAL(8, 4);
    DECLARE V_DondurulmusFire DECIMAL(5, 4); 
    DECLARE V_DondurulmusMaliyet DECIMAL(8, 4);

    
    SELECT FireOrani_Yuzde, GunlukMaliyet_USD 
    INTO V_TazeFire, V_TazeMaliyet 
    FROM DEPOLAMA_FIRE 
    WHERE UrunTipi = 'TAZE';
    
    SELECT FireOrani_Yuzde, GunlukMaliyet_USD 
    INTO V_DondurulmusFire, V_DondurulmusMaliyet 
    FROM DEPOLAMA_FIRE 
    WHERE UrunTipi = 'DONDURULMUŞ';
    
 
    SET p_TazeNetEtki = (p_BirimSatisFiyati_USD * (1 - V_TazeFire)) - (V_TazeMaliyet * p_DepolamaSuresi_Gun);
    SET p_DondurulmusNetEtki = (p_BirimSatisFiyati_USD * (1 - V_DondurulmusFire)) - (V_DondurulmusMaliyet * p_DepolamaSuresi_Gun);

   
    INSERT INTO KARLILIK_SIMULASYON_SONUCLARI (Gelecek_Net_Karlilik_USD, Durum)
    VALUES (p_TazeNetEtki, CONCAT('TAZE ÇİLEK Net Etki Skoru (', p_DepolamaSuresi_Gun, ' Gün)'));
    
    INSERT INTO KARLILIK_SIMULASYON_SONUCLARI (Gelecek_Net_Karlilik_USD, Durum)
    VALUES (p_DondurulmusNetEtki, CONCAT('DONDURULMUŞ ÇİLEK Net Etki Skoru (', p_DepolamaSuresi_Gun, ' Gün)'));
END$$

DELIMITER ;

-- --------------------------------------------------------

--
-- Tablo için tablo yapısı `depolama_fire`
--

DROP TABLE IF EXISTS `depolama_fire`;
CREATE TABLE IF NOT EXISTS `depolama_fire` (
  `DepoID` int NOT NULL AUTO_INCREMENT,
  `UrunTipi` enum('TAZE','DONDURULMUŞ') COLLATE utf8mb4_unicode_ci NOT NULL,
  `GunlukMaliyet_USD` decimal(8,4) NOT NULL,
  `FireOrani_Yuzde` decimal(5,2) NOT NULL,
  PRIMARY KEY (`DepoID`),
  UNIQUE KEY `UrunTipi` (`UrunTipi`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Tablo döküm verisi `depolama_fire`
--

INSERT INTO `depolama_fire` (`DepoID`, `UrunTipi`, `GunlukMaliyet_USD`, `FireOrani_Yuzde`) VALUES
(1, 'TAZE', 40.0000, 0.05),
(2, 'DONDURULMUŞ', 80.0000, 0.01);

--
-- Tetikleyiciler `depolama_fire`
--
DROP TRIGGER IF EXISTS `trg_DepolamaKarariUyarisi`;
DELIMITER $$
CREATE TRIGGER `trg_DepolamaKarariUyarisi` AFTER INSERT ON `depolama_fire` FOR EACH ROW BEGIN
    DECLARE UyariDurumu VARCHAR(50);
    
    IF NEW.GunlukMaliyet_USD > 50.00 THEN
        SET UyariDurumu = 'KRİTİK DEPOLAMA MALİYETİ ARTIŞI';
    ELSE
        SET UyariDurumu = 'Depolama Maliyeti Kabul Edilebilir';
    END IF;


    INSERT INTO KARLILIK_SIMULASYON_SONUCLARI (Gelecek_Net_Karlilik_USD, Durum)
    VALUES (NEW.GunlukMaliyet_USD, UyariDurumu);

END
$$
DELIMITER ;

-- --------------------------------------------------------

--
-- Tablo için tablo yapısı `doviz_kuru_riski`
--

DROP TABLE IF EXISTS `doviz_kuru_riski`;
CREATE TABLE IF NOT EXISTS `doviz_kuru_riski` (
  `ID` int NOT NULL AUTO_INCREMENT,
  `Baslangic_Kur` decimal(10,4) DEFAULT NULL,
  `Birim_Maliyet_USD` decimal(10,4) DEFAULT NULL,
  `Birim_Satis_USD` decimal(10,4) DEFAULT NULL,
  PRIMARY KEY (`ID`)
) ENGINE=MyISAM AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Tablo döküm verisi `doviz_kuru_riski`
--

INSERT INTO `doviz_kuru_riski` (`ID`, `Baslangic_Kur`, `Birim_Maliyet_USD`, `Birim_Satis_USD`) VALUES
(1, 55.0000, 1.5000, 3.0000);

-- --------------------------------------------------------

--
-- Tablo için tablo yapısı `iller_cbs`
--

DROP TABLE IF EXISTS `iller_cbs`;
CREATE TABLE IF NOT EXISTS `iller_cbs` (
  `IlID` int NOT NULL AUTO_INCREMENT,
  `IlAdi` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Nufus` int DEFAULT NULL,
  `CografiKonum` geometry NOT NULL,
  PRIMARY KEY (`IlID`),
  UNIQUE KEY `IlAdi` (`IlAdi`),
  SPATIAL KEY `idx_cografi_konum` (`CografiKonum`)
) ENGINE=InnoDB AUTO_INCREMENT=82 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Tablo döküm verisi `iller_cbs`
--

INSERT INTO `iller_cbs` (`IlID`, `IlAdi`, `Nufus`, `CografiKonum`) VALUES
(1, 'Adana', 2274106, 0x0000000001010000006ea301bc05aa41400000000000804240),
(2, 'Adıyaman', 635853, 0x00000000010100000041f163cc5d2343408bfd65f7e4e14240),
(3, 'Afyonkarahisar', 747555, 0x000000000101000000053411363c8d3e400000000000604340),
(4, 'Ağrı', 511238, 0x000000000101000000666666666686454088855ad3bcdb4340),
(5, 'Amasya', 338000, 0x000000000101000000dfe00b93a9ea41403333333333534440),
(6, 'Ankara', 5747325, 0x000000000101000000832f4ca60a6e4040acadd85f76f74340),
(7, 'Antalya', 2688000, 0x0000000001010000009f3c2cd49ab63e40fb3a70ce88724240),
(8, 'Artvin', 170875, 0x000000000101000000dfe00b93a9ea4440acadd85f76974440),
(9, 'Aydın', 1134031, 0x0000000001010000002b8716d9ced73b40226c787aa5ec4240),
(10, 'Balıkesir', 1250000, 0x000000000101000000a52c431cebe23b4088855ad3bcd34340),
(11, 'Bilecik', 221775, 0x000000000101000000cdcccccccc0c3e40454772f90f114440),
(12, 'Bingöl', 280000, 0x000000000101000000000000000040444018265305a3724340),
(13, 'Bitlis', 350000, 0x000000000101000000cdcccccccc0c45403333333333334340),
(14, 'Bolu', 320000, 0x0000000001010000009a99999999993f4012143fc6dc5d4440),
(15, 'Burdur', 277000, 0x000000000101000000613255302a493e405c8fc2f528bc4240),
(16, 'Bursa', 3101833, 0x000000000101000000567daeb6620f3d40e3a59bc420184440),
(17, 'Çanakkale', 550000, 0x0000000001010000006666666666663a403333333333134440),
(18, 'Çankırı', 192000, 0x000000000101000000bbb88d06f0ce4040cdcccccccc4c4440),
(19, 'Çorum', 525000, 0x0000000001010000009a999999997941406666666666464440),
(20, 'Denizli', 1050000, 0x00000000010100000029ed0dbe30193d407b14ae47e1e24240),
(21, 'Diyarbakır', 1780000, 0x00000000010100000012143fc6dc1d4440211ff46c56f54240),
(22, 'Edirne', 415000, 0x000000000101000000917efb3a708e3a40bc0512143fd64440),
(23, 'Elazığ', 590000, 0x000000000101000000eb73b515fb9b43403c4ed1915c564340),
(24, 'Erzincan', 230000, 0x0000000001010000000000000000c043400000000000e04340),
(25, 'Erzurum', 760000, 0x000000000101000000174850fc18a34440234a7b832ff44340),
(26, 'Eskişehir', 890000, 0x00000000010100000011c7bab88d863e40cf66d5e76ae34340),
(27, 'Gaziantep', 2130000, 0x000000000101000000454772f90fb14240545227a089884240),
(28, 'Giresun', 450000, 0x000000000101000000454772f90f314340211ff46c56754440),
(29, 'Gümüşhane', 140000, 0x00000000010100000012143fc6dcbd43409a99999999394440),
(30, 'Hakkari', 280000, 0x0000000001010000002cd49ae61ddf45409a99999999c94240),
(31, 'Hatay', 1670000, 0x000000000101000000211ff46c561542409a99999999194240),
(32, 'Isparta', 450000, 0x0000000001010000003c4ed1915c8e3e40eeebc03923e24240),
(33, 'Mersin', 1900000, 0x000000000101000000bbb88d06f04e41406666666666664240),
(34, 'İstanbul', 16000000, 0x000000000101000000986e1283c0fa3c40b515fbcbee814440),
(35, 'İzmir', 4500000, 0x0000000001010000006ade718a8e243b4058a835cd3b364340),
(36, 'Kars', 280000, 0x000000000101000000cdcccccccc8c4540cdcccccccc4c4440),
(37, 'Kastamonu', 370000, 0x000000000101000000787aa52c43e44040454772f90fb14440),
(38, 'Kayseri', 1430000, 0x00000000010100000012143fc6dcbd414012143fc6dc5d4340),
(39, 'Kırklareli', 360000, 0x00000000010100000024287e8cb93b3b40eeebc03923e24440),
(40, 'Kırşehir', 240000, 0x00000000010100000033333333331341403333333333934340),
(41, 'Kocaeli', 2030000, 0x000000000101000000423ee8d9acea3d40eeebc03923624440),
(42, 'Konya', 2250000, 0x00000000010100000012143fc6dc3d4040bbb88d06f0ee4240),
(43, 'Kütahya', 570000, 0x00000000010100000024287e8cb9fb3d40211ff46c56b54340),
(44, 'Malatya', 810000, 0x0000000001010000006666666666264340dfe00b93a92a4340),
(45, 'Manisa', 1470000, 0x000000000101000000423ee8d9ac6a3b40bbb88d06f04e4340),
(46, 'Kahramanmaraş', 1160000, 0x000000000101000000acadd85f76774240dfe00b93a9ca4240),
(47, 'Mardin', 870000, 0x0000000001010000000000000000604440545227a089a84240),
(48, 'Muğla', 1030000, 0x00000000010100000076711b0de05d3c4088855ad3bc9b4240),
(49, 'Muş', 405000, 0x00000000010100000012143fc6dcbd444012143fc6dc5d4340),
(50, 'Nevşehir', 310000, 0x00000000010100000088855ad3bc5b4140454772f90f514340),
(51, 'Niğde', 365000, 0x000000000101000000211ff46c5655414088855ad3bcfb4240),
(52, 'Ordu', 760000, 0x000000000101000000454772f90ff1424012143fc6dc7d4440),
(53, 'Rize', 345000, 0x0000000001010000000000000000404440787aa52c43844440),
(54, 'Sakarya', 1050000, 0x0000000001010000006666666666663e40787aa52c43644440),
(55, 'Samsun', 1370000, 0x000000000101000000dfe00b93a92a4240787aa52c43a44440),
(56, 'Siirt', 330000, 0x0000000001010000009a99999999f94440acadd85f76f74240),
(57, 'Sinop', 218000, 0x000000000101000000333333333393414050fc1873d7024540),
(58, 'Sivas', 630000, 0x000000000101000000eeebc039238242400000000000e04340),
(59, 'Tekirdağ', 1080000, 0x000000000101000000dcd7817346843b4012143fc6dc7d4440),
(60, 'Tokat', 600000, 0x0000000001010000006666666666464240545227a089284440),
(61, 'Trabzon', 810000, 0x00000000010100000012143fc6dcdd43400000000000804440),
(62, 'Tunceli', 86000, 0x000000000101000000787aa52c43c44340cdcccccccc8c4340),
(63, 'Şanlıurfa', 2115000, 0x000000000101000000da1b7c6132654340e9b7af03e7944240),
(64, 'Uşak', 370000, 0x0000000001010000006666666666663d40acadd85f76574340),
(65, 'Van', 1140000, 0x000000000101000000454772f90fb145401f85eb51b83e4340),
(66, 'Yozgat', 420000, 0x000000000101000000787aa52c43644140545227a089e84340),
(67, 'Zonguldak', 590000, 0x000000000101000000bec1172653d53f409a99999999b94440),
(68, 'Aksaray', 430000, 0x000000000101000000787aa52c43044140bbb88d06f02e4340),
(69, 'Bayburt', 85000, 0x00000000010100000012143fc6dc1d44400000000000204440),
(70, 'Karaman', 255000, 0x00000000010100000088855ad3bc9b4040acadd85f76974240),
(71, 'Kırıkkale', 280000, 0x0000000001010000000000000000c04040dfe00b93a9ea4340),
(72, 'Batman', 620000, 0x000000000101000000454772f90f914440454772f90ff14240),
(73, 'Şırnak', 540000, 0x00000000010100000088855ad3bc3b4540eeebc03923c24240),
(74, 'Bartın', 200000, 0x000000000101000000dfe00b93a92a4040454772f90fd14440),
(75, 'Ardahan', 95000, 0x0000000001010000000000000000604540bbb88d06f08e4440),
(76, 'Iğdır', 205000, 0x0000000001010000006666666666064640454772f90ff14340),
(77, 'Yalova', 280000, 0x000000000101000000f1f44a5986483d403333333333534440),
(78, 'Karabük', 250000, 0x000000000101000000dfe00b93a92a40409a99999999994440),
(79, 'Kilis', 145000, 0x000000000101000000bbb88d06f08e424088855ad3bc5b4240),
(80, 'Osmaniye', 550000, 0x00000000010100000088855ad3bc1b4240dfe00b93a98a4240),
(81, 'Düzce', 400000, 0x0000000001010000006666666666263f40dfe00b93a96a4440);

-- --------------------------------------------------------

--
-- Tablo için tablo yapısı `il_sezonsal_ek_veri`
--

DROP TABLE IF EXISTS `il_sezonsal_ek_veri`;
CREATE TABLE IF NOT EXISTS `il_sezonsal_ek_veri` (
  `ID` int NOT NULL AUTO_INCREMENT,
  `IlID` int DEFAULT NULL,
  `Ay` int NOT NULL,
  `OrtalamaHalFiyat_TL` decimal(10,2) DEFAULT NULL,
  `TahminiTalep_Ton` decimal(10,2) DEFAULT NULL,
  PRIMARY KEY (`ID`)
) ENGINE=MyISAM AUTO_INCREMENT=509 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Tablo döküm verisi `il_sezonsal_ek_veri`
--

INSERT INTO `il_sezonsal_ek_veri` (`ID`, `IlID`, `Ay`, `OrtalamaHalFiyat_TL`, `TahminiTalep_Ton`) VALUES
(347, 1, 6, 62.36, 27.10),
(348, 1, 1, 120.32, 10.11),
(349, 2, 6, 83.74, 18.92),
(350, 2, 1, 147.21, 10.73),
(351, 3, 6, 81.47, 18.42),
(352, 3, 1, 139.59, 10.93),
(353, 4, 6, 78.00, 8.38),
(354, 4, 1, 171.85, 4.25),
(355, 68, 6, 78.55, 19.27),
(356, 68, 1, 146.21, 10.79),
(357, 5, 6, 77.73, 19.26),
(358, 5, 1, 150.02, 10.13),
(359, 6, 6, 69.37, 35.95),
(360, 6, 1, 141.10, 19.70),
(361, 7, 6, 62.19, 26.24),
(362, 7, 1, 124.51, 10.90),
(363, 75, 6, 82.82, 19.03),
(364, 75, 1, 142.27, 10.84),
(365, 8, 6, 78.05, 19.38),
(366, 8, 1, 138.63, 10.00),
(367, 9, 6, 82.74, 18.36),
(368, 9, 1, 144.61, 10.76),
(369, 10, 6, 79.22, 19.30),
(370, 10, 1, 143.46, 10.81),
(371, 74, 6, 82.84, 19.53),
(372, 74, 1, 147.81, 10.91),
(373, 72, 6, 79.90, 19.25),
(374, 72, 1, 137.90, 10.97),
(375, 69, 6, 82.51, 18.29),
(376, 69, 1, 143.20, 10.39),
(377, 11, 6, 82.49, 19.61),
(378, 11, 1, 138.14, 10.46),
(379, 12, 6, 77.68, 19.22),
(380, 12, 1, 148.58, 10.71),
(381, 13, 6, 78.42, 18.70),
(382, 13, 1, 138.21, 10.99),
(383, 14, 6, 83.02, 18.73),
(384, 14, 1, 143.48, 10.76),
(385, 15, 6, 80.86, 19.37),
(386, 15, 1, 152.07, 10.65),
(387, 16, 6, 78.42, 18.99),
(388, 16, 1, 150.03, 10.58),
(389, 17, 6, 79.01, 18.23),
(390, 17, 1, 145.35, 10.23),
(391, 18, 6, 80.54, 18.28),
(392, 18, 1, 138.89, 10.92),
(393, 19, 6, 79.00, 18.20),
(394, 19, 1, 143.81, 10.76),
(395, 20, 6, 80.52, 18.96),
(396, 20, 1, 151.76, 10.23),
(397, 21, 6, 78.20, 19.21),
(398, 21, 1, 145.40, 10.63),
(399, 81, 6, 80.35, 19.52),
(400, 81, 1, 146.36, 10.43),
(401, 22, 6, 79.05, 19.10),
(402, 22, 1, 150.86, 10.69),
(403, 23, 6, 81.92, 19.14),
(404, 23, 1, 151.30, 10.78),
(405, 24, 6, 76.68, 18.16),
(406, 24, 1, 140.67, 10.74),
(407, 25, 6, 76.56, 8.12),
(408, 25, 1, 170.27, 4.06),
(409, 26, 6, 77.38, 18.77),
(410, 26, 1, 146.79, 10.83),
(411, 27, 6, 78.43, 18.02),
(412, 27, 1, 139.88, 10.70),
(413, 28, 6, 76.51, 18.39),
(414, 28, 1, 150.52, 10.76),
(415, 29, 6, 77.27, 18.92),
(416, 29, 1, 138.95, 10.88),
(417, 30, 6, 77.14, 18.14),
(418, 30, 1, 151.81, 10.61),
(419, 31, 6, 77.14, 19.59),
(420, 31, 1, 152.11, 10.30),
(421, 76, 6, 80.19, 19.30),
(422, 76, 1, 138.33, 10.03),
(423, 32, 6, 76.42, 18.29),
(424, 32, 1, 147.02, 10.72),
(425, 34, 6, 73.28, 46.04),
(426, 34, 1, 129.89, 30.56),
(427, 35, 6, 69.88, 36.00),
(428, 35, 1, 139.29, 18.41),
(429, 46, 6, 81.44, 19.30),
(430, 46, 1, 146.06, 10.70),
(431, 78, 6, 82.06, 19.26),
(432, 78, 1, 141.22, 10.09),
(433, 70, 6, 81.83, 18.68),
(434, 70, 1, 147.89, 10.36),
(435, 36, 6, 81.79, 18.95),
(436, 36, 1, 144.38, 10.71),
(437, 37, 6, 77.36, 19.30),
(438, 37, 1, 139.29, 10.36),
(439, 38, 6, 79.97, 18.70),
(440, 38, 1, 144.50, 10.15),
(441, 79, 6, 79.01, 18.75),
(442, 79, 1, 151.69, 10.55),
(443, 71, 6, 83.06, 19.35),
(444, 71, 1, 139.24, 10.27),
(445, 39, 6, 76.17, 18.56),
(446, 39, 1, 144.77, 10.49),
(447, 40, 6, 76.02, 18.97),
(448, 40, 1, 147.81, 10.85),
(449, 41, 6, 77.22, 18.40),
(450, 41, 1, 147.25, 10.61),
(451, 42, 6, 76.60, 19.00),
(452, 42, 1, 145.56, 10.04),
(453, 43, 6, 80.47, 19.24),
(454, 43, 1, 148.97, 10.80),
(455, 44, 6, 81.40, 19.75),
(456, 44, 1, 150.06, 10.32),
(457, 45, 6, 76.44, 18.57),
(458, 45, 1, 143.69, 10.10),
(459, 47, 6, 78.30, 18.23),
(460, 47, 1, 148.94, 10.48),
(461, 33, 6, 57.45, 27.35),
(462, 33, 1, 119.61, 10.52),
(463, 48, 6, 77.73, 18.92),
(464, 48, 1, 150.72, 10.95),
(465, 49, 6, 76.41, 18.75),
(466, 49, 1, 151.21, 10.39),
(467, 50, 6, 77.38, 19.24),
(468, 50, 1, 151.19, 10.57),
(469, 51, 6, 76.50, 19.09),
(470, 51, 1, 149.94, 10.39),
(471, 52, 6, 79.28, 19.60),
(472, 52, 1, 140.95, 10.43),
(473, 80, 6, 80.08, 18.45),
(474, 80, 1, 148.03, 10.80),
(475, 53, 6, 82.99, 19.75),
(476, 53, 1, 141.02, 10.22),
(477, 54, 6, 79.39, 18.82),
(478, 54, 1, 137.90, 10.68),
(479, 55, 6, 79.10, 19.60),
(480, 55, 1, 141.79, 10.73),
(481, 63, 6, 82.40, 19.48),
(482, 63, 1, 147.90, 10.04),
(483, 56, 6, 76.82, 18.71),
(484, 56, 1, 147.20, 10.08),
(485, 57, 6, 79.68, 18.09),
(486, 57, 1, 150.54, 10.25),
(487, 58, 6, 80.92, 18.57),
(488, 58, 1, 148.43, 10.73),
(489, 73, 6, 79.72, 18.21),
(490, 73, 1, 140.66, 10.65),
(491, 59, 6, 81.08, 18.42),
(492, 59, 1, 141.62, 10.63),
(493, 60, 6, 78.82, 19.56),
(494, 60, 1, 141.88, 10.82),
(495, 61, 6, 77.97, 19.38),
(496, 61, 1, 139.30, 10.23),
(497, 62, 6, 82.50, 18.69),
(498, 62, 1, 144.75, 10.26),
(499, 64, 6, 82.91, 18.95),
(500, 64, 1, 138.63, 10.71),
(501, 65, 6, 79.01, 8.60),
(502, 65, 1, 171.85, 4.32),
(503, 77, 6, 77.42, 18.87),
(504, 77, 1, 150.73, 10.02),
(505, 66, 6, 79.31, 18.01),
(506, 66, 1, 149.23, 10.94),
(507, 67, 6, 78.56, 19.41),
(508, 67, 1, 151.49, 10.40);

-- --------------------------------------------------------

--
-- Tablo için tablo yapısı `isleme_ve_lojistik_maliyetleri`
--

DROP TABLE IF EXISTS `isleme_ve_lojistik_maliyetleri`;
CREATE TABLE IF NOT EXISTS `isleme_ve_lojistik_maliyetleri` (
  `UrunTuru` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `TahminiSatisFiyat_USD` decimal(10,4) DEFAULT NULL,
  `TransferFireOrani` decimal(5,4) DEFAULT NULL,
  `IslemeVeDepolamaMaliyet_USD` decimal(10,4) DEFAULT NULL,
  PRIMARY KEY (`UrunTuru`)
) ENGINE=MyISAM DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Tablo döküm verisi `isleme_ve_lojistik_maliyetleri`
--

INSERT INTO `isleme_ve_lojistik_maliyetleri` (`UrunTuru`, `TahminiSatisFiyat_USD`, `TransferFireOrani`, `IslemeVeDepolamaMaliyet_USD`) VALUES
('TAZE', 3.0000, 0.0500, 0.1000),
('DONDURULMUS', 4.2000, 0.0050, 0.5500);

-- --------------------------------------------------------

--
-- Tablo için tablo yapısı `karlilik_simulasyon_sonuclari`
--

DROP TABLE IF EXISTS `karlilik_simulasyon_sonuclari`;
CREATE TABLE IF NOT EXISTS `karlilik_simulasyon_sonuclari` (
  `SimulasyonID` int NOT NULL AUTO_INCREMENT,
  `SimulasyonTarihi` datetime DEFAULT CURRENT_TIMESTAMP,
  `KurVarsayimi` decimal(10,4) DEFAULT NULL,
  `Gelecek_Net_Karlilik_USD` decimal(15,2) DEFAULT NULL,
  `Durum` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`SimulasyonID`)
) ENGINE=InnoDB AUTO_INCREMENT=115 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Tablo döküm verisi `karlilik_simulasyon_sonuclari`
--

INSERT INTO `karlilik_simulasyon_sonuclari` (`SimulasyonID`, `SimulasyonTarihi`, `KurVarsayimi`, `Gelecek_Net_Karlilik_USD`, `Durum`) VALUES
(1, '2025-12-14 01:56:15', 37.0000, 0.05, 'Lojistik Skor Güncellendi (DENIZ): 0.05'),
(2, '2025-12-14 01:56:15', 37.0000, 0.01, 'Lojistik Skor Güncellendi (HAVA): 0.01'),
(3, '2025-12-14 01:56:15', NULL, 40.00, 'Depolama Maliyeti Kabul Edilebilir'),
(4, '2025-12-14 01:56:15', NULL, 80.00, 'KRİTİK DEPOLAMA MALİYETİ ARTIŞI'),
(5, '2025-12-14 02:02:03', 37.0000, 0.05, 'Lojistik Skor Güncellendi (DENIZ): 0.05'),
(6, '2025-12-14 02:02:03', 37.0000, 0.01, 'Lojistik Skor Güncellendi (HAVA): 0.01'),
(7, '2025-12-14 02:29:39', NULL, 2400.00, 'Sertifikasız Satış Geliri'),
(8, '2025-12-14 02:29:39', NULL, NULL, 'Sertifikalı Satış Net Geliri'),
(9, '2025-12-14 02:29:39', NULL, NULL, 'Sertifika GETİRİ FARKI'),
(10, '2025-12-14 02:29:39', NULL, 2400.00, 'Sertifikasız Satış Geliri'),
(11, '2025-12-14 02:29:39', NULL, NULL, 'Sertifikalı Satış Net Geliri'),
(12, '2025-12-14 02:29:39', NULL, NULL, 'Sertifika GETİRİ FARKI'),
(13, '2025-12-14 14:06:44', 37.0000, 0.12, 'Lojistik Skor Güncellendi (DENIZ): 0.12'),
(14, '2025-12-14 14:06:44', 37.0000, 0.08, 'Lojistik Skor Güncellendi (): 0.08'),
(15, '2025-12-14 14:06:44', 37.0000, 0.03, 'Lojistik Skor Güncellendi (HAVA): 0.03'),
(16, '2025-12-14 14:15:21', 37.0000, 3749996.70, 'Başlangıç Kuruyla Mevcut Kar'),
(17, '2025-12-14 14:15:21', 38.5000, 3749996.83, 'Gelecek Kur Senaryosu: Kur 38.5000 TL. Farazi Kar.'),
(18, '2025-12-14 14:18:05', 37.0000, 3749996.70, 'Başlangıç Kuruyla Mevcut Kar'),
(19, '2025-12-14 14:18:05', 50.0000, 3749997.56, 'Gelecek Kur Senaryosu: Kur 50.0000 TL. Farazi Kar.'),
(20, '2025-12-14 14:18:05', 37.0000, 3749996.70, 'Başlangıç Kuruyla Mevcut Kar'),
(21, '2025-12-14 14:18:05', 52.0000, 3749997.65, 'Gelecek Kur Senaryosu: Kur 52.0000 TL. Farazi Kar.'),
(22, '2025-12-14 14:18:05', 37.0000, 3749996.70, 'Başlangıç Kuruyla Mevcut Kar'),
(23, '2025-12-14 14:18:05', 54.0000, 3749997.74, 'Gelecek Kur Senaryosu: Kur 54.0000 TL. Farazi Kar.'),
(24, '2025-12-14 14:18:06', 37.0000, 3749996.70, 'Başlangıç Kuruyla Mevcut Kar'),
(25, '2025-12-14 14:18:06', 56.0000, 3749997.82, 'Gelecek Kur Senaryosu: Kur 56.0000 TL. Farazi Kar.'),
(26, '2025-12-14 14:18:06', 37.0000, 3749996.70, 'Başlangıç Kuruyla Mevcut Kar'),
(27, '2025-12-14 14:18:06', 57.0000, 3749997.86, 'Gelecek Kur Senaryosu: Kur 57.0000 TL. Farazi Kar.'),
(28, '2025-12-14 14:18:06', 37.0000, 3749996.70, 'Başlangıç Kuruyla Mevcut Kar'),
(29, '2025-12-14 14:18:06', 60.0000, 3749997.97, 'Gelecek Kur Senaryosu: Kur 60.0000 TL. Farazi Kar.'),
(30, '2025-12-14 14:23:02', 37.0000, 2925000.00, 'VERGİ RİSK ANALİZİ: Yeni Vergi Oranı=35.0000%'),
(31, '2025-12-14 14:27:19', 37.0000, 4275000.00, 'VERGİ RİSK ANALİZİ: Yeni Vergi Oranı=5.0000%'),
(32, '2025-12-14 14:27:19', 37.0000, 3825000.00, 'VERGİ RİSK ANALİZİ: Yeni Vergi Oranı=15.0000%'),
(33, '2025-12-14 14:27:20', 37.0000, 3375000.00, 'VERGİ RİSK ANALİZİ: Yeni Vergi Oranı=25.0000%'),
(34, '2025-12-14 14:27:20', 37.0000, 2925000.00, 'VERGİ RİSK ANALİZİ: Yeni Vergi Oranı=35.0000%'),
(35, '2025-12-14 14:27:20', 37.0000, 2475000.00, 'VERGİ RİSK ANALİZİ: Yeni Vergi Oranı=45.0000%'),
(36, '2025-12-14 14:28:09', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(37, '2025-12-14 14:28:09', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(38, '2025-12-14 14:28:09', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(39, '2025-12-14 14:28:09', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(40, '2025-12-14 14:28:09', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(41, '2025-12-14 14:28:09', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(42, '2025-12-14 14:28:09', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(43, '2025-12-14 14:28:09', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(44, '2025-12-14 14:28:09', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(45, '2025-12-14 14:30:57', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(46, '2025-12-14 14:30:57', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(47, '2025-12-14 14:30:57', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(48, '2025-12-14 14:30:57', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(49, '2025-12-14 14:30:57', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(50, '2025-12-14 14:30:58', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(51, '2025-12-14 14:30:58', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(52, '2025-12-14 14:30:58', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(53, '2025-12-14 14:30:58', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(54, '2025-12-14 14:31:59', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(55, '2025-12-14 14:31:59', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(56, '2025-12-14 14:31:59', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(57, '2025-12-14 14:31:59', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(58, '2025-12-14 14:31:59', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(59, '2025-12-14 14:31:59', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(60, '2025-12-14 14:31:59', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(61, '2025-12-14 14:31:59', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(62, '2025-12-14 14:31:59', 1.6000, -592.26, 'Erken Sözleşme ROI (Gelecek Kur ve Vergi): -592.26'),
(63, '2025-12-15 17:43:57', 37.0000, 0.05, 'Lojistik Skor Güncellendi (DENIZ): 0.05'),
(64, '2025-12-15 17:43:57', 37.0000, 0.01, 'Lojistik Skor Güncellendi (HAVA): 0.01'),
(65, '2025-12-15 17:43:57', 37.0000, 0.06, 'Lojistik Skor Güncellendi (DENIZ): 0.06'),
(66, '2025-12-15 17:43:57', 37.0000, 0.01, 'Lojistik Skor Güncellendi (HAVA): 0.01'),
(67, '2025-12-15 17:43:57', 37.0000, 0.06, 'Lojistik Skor Güncellendi (DENIZ): 0.06'),
(68, '2025-12-15 17:43:57', 37.0000, 0.02, 'Lojistik Skor Güncellendi (HAVA): 0.02'),
(69, '2025-12-15 17:43:57', 37.0000, 0.05, 'Lojistik Skor Güncellendi (DENIZ): 0.05'),
(70, '2025-12-15 17:43:57', 37.0000, 0.01, 'Lojistik Skor Güncellendi (HAVA): 0.01'),
(71, '2025-12-15 17:43:57', 37.0000, 0.02, 'Lojistik Skor Güncellendi (DENIZ): 0.02'),
(72, '2025-12-15 17:43:57', 37.0000, 0.01, 'Lojistik Skor Güncellendi (HAVA): 0.01'),
(73, '2025-12-15 17:43:57', 37.0000, 0.02, 'Lojistik Skor Güncellendi (DENIZ): 0.02'),
(74, '2025-12-15 17:43:57', 37.0000, 0.00, 'Lojistik Skor Güncellendi (HAVA): 0.00'),
(75, '2025-12-15 17:43:57', 37.0000, 0.08, 'Lojistik Skor Güncellendi (DENIZ): 0.08'),
(76, '2025-12-15 17:43:57', 37.0000, 0.02, 'Lojistik Skor Güncellendi (HAVA): 0.02'),
(77, '2025-12-15 17:46:34', 37.0000, 0.05, 'Lojistik Skor Güncellendi (DENIZ): 0.05'),
(78, '2025-12-15 17:46:34', 37.0000, 0.01, 'Lojistik Skor Güncellendi (HAVA): 0.01'),
(79, '2025-12-15 17:46:34', 37.0000, 0.06, 'Lojistik Skor Güncellendi (DENIZ): 0.06'),
(80, '2025-12-15 17:46:34', 37.0000, 0.01, 'Lojistik Skor Güncellendi (HAVA): 0.01'),
(81, '2025-12-15 17:46:34', 37.0000, 0.06, 'Lojistik Skor Güncellendi (DENIZ): 0.06'),
(82, '2025-12-15 17:46:34', 37.0000, 0.02, 'Lojistik Skor Güncellendi (HAVA): 0.02'),
(83, '2025-12-15 17:46:34', 37.0000, 0.05, 'Lojistik Skor Güncellendi (DENIZ): 0.05'),
(84, '2025-12-15 17:46:34', 37.0000, 0.01, 'Lojistik Skor Güncellendi (HAVA): 0.01'),
(85, '2025-12-15 17:46:34', 37.0000, 0.02, 'Lojistik Skor Güncellendi (DENIZ): 0.02'),
(86, '2025-12-15 17:46:34', 37.0000, 0.01, 'Lojistik Skor Güncellendi (HAVA): 0.01'),
(87, '2025-12-15 17:46:34', 37.0000, 0.02, 'Lojistik Skor Güncellendi (DENIZ): 0.02'),
(88, '2025-12-15 17:46:34', 37.0000, 0.00, 'Lojistik Skor Güncellendi (HAVA): 0.00'),
(89, '2025-12-15 17:46:34', 37.0000, 0.03, 'Lojistik Skor Güncellendi (DENIZ): 0.03'),
(90, '2025-12-15 17:46:34', 37.0000, 0.01, 'Lojistik Skor Güncellendi (HAVA): 0.01'),
(91, '2025-12-15 17:46:35', 37.0000, 0.07, 'Lojistik Skor Güncellendi (): 0.07'),
(92, '2025-12-15 17:46:35', 37.0000, 0.01, 'Lojistik Skor Güncellendi (HAVA): 0.01'),
(93, '2025-12-15 17:46:35', 37.0000, 0.04, 'Lojistik Skor Güncellendi (DENIZ): 0.04'),
(94, '2025-12-15 17:46:35', 37.0000, 0.01, 'Lojistik Skor Güncellendi (HAVA): 0.01'),
(95, '2025-12-15 17:46:35', 37.0000, 0.08, 'Lojistik Skor Güncellendi (DENIZ): 0.08'),
(96, '2025-12-15 17:46:35', 37.0000, 0.02, 'Lojistik Skor Güncellendi (HAVA): 0.02'),
(97, '2025-12-15 17:46:35', 37.0000, 0.05, 'Lojistik Skor Güncellendi (DENIZ): 0.05'),
(98, '2025-12-15 17:46:35', 37.0000, 0.01, 'Lojistik Skor Güncellendi (HAVA): 0.01'),
(99, '2025-12-15 17:46:35', 37.0000, 0.03, 'Lojistik Skor Güncellendi (DENIZ): 0.03'),
(100, '2025-12-15 17:46:35', 37.0000, 0.01, 'Lojistik Skor Güncellendi (HAVA): 0.01'),
(101, '2025-12-15 17:46:35', 37.0000, 0.03, 'Lojistik Skor Güncellendi (DENIZ): 0.03'),
(102, '2025-12-15 17:46:35', 37.0000, 0.01, 'Lojistik Skor Güncellendi (HAVA): 0.01'),
(103, '2025-12-15 17:46:35', 37.0000, 0.11, 'Lojistik Skor Güncellendi (): 0.11'),
(104, '2025-12-15 17:46:35', 37.0000, 0.02, 'Lojistik Skor Güncellendi (HAVA): 0.02'),
(105, '2025-12-15 17:58:03', 37.0000, 0.07, 'Lojistik Skor Güncellendi (): 0.07'),
(106, '2025-12-15 17:58:03', 37.0000, 0.01, 'Lojistik Skor Güncellendi (HAVA): 0.01'),
(107, '2025-12-15 17:58:03', 37.0000, 0.11, 'Lojistik Skor Güncellendi (): 0.11'),
(108, '2025-12-15 17:58:03', 37.0000, 0.02, 'Lojistik Skor Güncellendi (HAVA): 0.02'),
(109, '2025-12-15 17:58:03', 37.0000, 0.12, 'Lojistik Skor Güncellendi (DENIZ): 0.12'),
(110, '2025-12-15 17:58:03', 37.0000, 0.08, 'Lojistik Skor Güncellendi (): 0.08'),
(111, '2025-12-15 17:58:03', 37.0000, 0.03, 'Lojistik Skor Güncellendi (HAVA): 0.03'),
(112, '2025-12-15 17:59:42', 37.0000, 0.12, 'Lojistik Skor Güncellendi (DENIZ): 0.12'),
(113, '2025-12-15 18:01:32', 37.0000, 0.08, 'Lojistik Skor Güncellendi (): 0.08'),
(114, '2025-12-15 18:02:59', 37.0000, 0.08, 'Lojistik Skor Güncellendi (): 0.08');

-- --------------------------------------------------------

--
-- Tablo için tablo yapısı `kur_tarihsel`
--

DROP TABLE IF EXISTS `kur_tarihsel`;
CREATE TABLE IF NOT EXISTS `kur_tarihsel` (
  `Tarih` date NOT NULL,
  `DolarKuru` decimal(10,4) NOT NULL,
  `EuroKuru` decimal(10,4) DEFAULT NULL,
  PRIMARY KEY (`Tarih`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Tablo döküm verisi `kur_tarihsel`
--

INSERT INTO `kur_tarihsel` (`Tarih`, `DolarKuru`, `EuroKuru`) VALUES
('2024-01-01', 29.5000, 32.0000),
('2024-07-01', 32.7500, 35.5000),
('2025-01-01', 35.2000, 38.0000),
('2025-02-01', 36.1000, 39.0000),
('2025-03-01', 37.0000, 40.0000);

-- --------------------------------------------------------

--
-- Tablo için tablo yapısı `lojistik_maliyetleri`
--

DROP TABLE IF EXISTS `lojistik_maliyetleri`;
CREATE TABLE IF NOT EXISTS `lojistik_maliyetleri` (
  `LojistikID` int NOT NULL AUTO_INCREMENT,
  `UlkeID` int NOT NULL,
  `SirketID` int NOT NULL,
  `TasimaTuru` enum('DENIZ','HAVA') COLLATE utf8mb4_unicode_ci NOT NULL,
  `BirimMaliyet_USD` decimal(10,4) NOT NULL,
  `Sure_Gun` int DEFAULT NULL,
  PRIMARY KEY (`LojistikID`),
  KEY `fk_lojistik_ulke` (`UlkeID`),
  KEY `fk_lojistik_sirket` (`SirketID`)
) ENGINE=InnoDB AUTO_INCREMENT=60 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Tablo döküm verisi `lojistik_maliyetleri`
--

INSERT INTO `lojistik_maliyetleri` (`LojistikID`, `UlkeID`, `SirketID`, `TasimaTuru`, `BirimMaliyet_USD`, `Sure_Gun`) VALUES
(1, 2, 1, 'DENIZ', 200.0000, 15),
(2, 2, 2, 'HAVA', 800.0000, 3),
(8, 3, 1, 'DENIZ', 220.0000, 20),
(9, 3, 2, 'HAVA', 950.0000, 4),
(10, 4, 1, 'DENIZ', 180.0000, 10),
(11, 4, 2, 'HAVA', 700.0000, 2),
(12, 8, 1, 'DENIZ', 170.0000, 12),
(13, 8, 2, 'HAVA', 650.0000, 2),
(14, 9, 1, 'DENIZ', 190.0000, 11),
(15, 9, 2, 'HAVA', 720.0000, 2),
(16, 10, 1, 'DENIZ', 450.0000, 35),
(17, 10, 2, 'HAVA', 1800.0000, 5),
(18, 11, 1, 'DENIZ', 500.0000, 40),
(19, 11, 2, 'HAVA', 2000.0000, 6),
(20, 15, 1, 'DENIZ', 120.0000, 7),
(21, 15, 2, 'HAVA', 450.0000, 1),
(22, 3, 1, 'DENIZ', 220.0000, 20),
(23, 3, 2, 'HAVA', 950.0000, 4),
(24, 4, 1, 'DENIZ', 180.0000, 10),
(25, 4, 2, 'HAVA', 700.0000, 2),
(26, 8, 1, 'DENIZ', 170.0000, 12),
(27, 8, 2, 'HAVA', 650.0000, 2),
(28, 9, 1, 'DENIZ', 190.0000, 11),
(29, 9, 2, 'HAVA', 720.0000, 2),
(30, 10, 1, 'DENIZ', 450.0000, 35),
(31, 10, 2, 'HAVA', 1800.0000, 5),
(32, 11, 1, 'DENIZ', 500.0000, 40),
(33, 11, 2, 'HAVA', 2000.0000, 6),
(34, 12, 1, 'DENIZ', 300.0000, 15),
(35, 12, 2, 'HAVA', 1100.0000, 3),
(38, 14, 1, 'DENIZ', 280.0000, 10),
(39, 14, 2, 'HAVA', 1050.0000, 2),
(40, 15, 1, 'DENIZ', 120.0000, 7),
(41, 15, 2, 'HAVA', 450.0000, 1),
(42, 16, 1, 'DENIZ', 210.0000, 14),
(43, 16, 2, 'HAVA', 800.0000, 3),
(44, 17, 1, 'DENIZ', 320.0000, 18),
(45, 17, 2, 'HAVA', 1200.0000, 4),
(46, 18, 1, 'DENIZ', 350.0000, 20),
(47, 18, 2, 'HAVA', 1350.0000, 5),
(50, 13, 1, '', 150.0000, 5),
(51, 13, 2, 'HAVA', 850.0000, 1),
(52, 19, 1, '', 90.0000, 2),
(53, 19, 2, 'HAVA', 400.0000, 1),
(55, 1, 1, '', 120.0000, 3),
(56, 1, 2, 'HAVA', 300.0000, 1),
(57, 1, 1, 'DENIZ', 80.0000, 5),
(58, 1, 1, '', 120.0000, 3),
(59, 1, 1, '', 120.0000, 3);

--
-- Tetikleyiciler `lojistik_maliyetleri`
--
DROP TRIGGER IF EXISTS `trg_LojistikVeriOtomasyonu`;
DELIMITER $$
CREATE TRIGGER `trg_LojistikVeriOtomasyonu` AFTER INSERT ON `lojistik_maliyetleri` FOR EACH ROW BEGIN
    DECLARE LojistikSkor DECIMAL(5, 2);
    

    SET LojistikSkor = 100.0 / ( (NEW.BirimMaliyet_USD * 10) + NEW.Sure_Gun );

 
    INSERT INTO KARLILIK_SIMULASYON_SONUCLARI (KurVarsayimi, Gelecek_Net_Karlilik_USD, Durum)
    VALUES (
        (SELECT DolarKuru FROM KUR_TARIHSEL ORDER BY Tarih DESC LIMIT 1), -- En güncel kuru al
        LojistikSkor, -- Skor, Net Karlılık sütununa yazılır (geçici olarak)
        CONCAT('Lojistik Skor Güncellendi (', NEW.TasimaTuru, '): ', LojistikSkor)
    );

END
$$
DELIMITER ;

-- --------------------------------------------------------

--
-- Tablo için tablo yapısı `lojistik_sirketleri`
--

DROP TABLE IF EXISTS `lojistik_sirketleri`;
CREATE TABLE IF NOT EXISTS `lojistik_sirketleri` (
  `SirketID` int NOT NULL AUTO_INCREMENT,
  `SirketAdi` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`SirketID`),
  UNIQUE KEY `SirketAdi` (`SirketAdi`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Tablo döküm verisi `lojistik_sirketleri`
--

INSERT INTO `lojistik_sirketleri` (`SirketID`, `SirketAdi`) VALUES
(1, 'A Şirketi (Deniz)'),
(2, 'B Şirketi (Hava)');

-- --------------------------------------------------------

--
-- Tablo için tablo yapısı `maliyet_vergiler`
--

DROP TABLE IF EXISTS `maliyet_vergiler`;
CREATE TABLE IF NOT EXISTS `maliyet_vergiler` (
  `VergiID` int NOT NULL AUTO_INCREMENT,
  `Tarih` date NOT NULL,
  `VergiTipID` int NOT NULL,
  `Oran` decimal(5,4) NOT NULL,
  PRIMARY KEY (`VergiID`),
  KEY `fk_vergi_tipi` (`VergiTipID`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Tablo döküm verisi `maliyet_vergiler`
--

INSERT INTO `maliyet_vergiler` (`VergiID`, `Tarih`, `VergiTipID`, `Oran`) VALUES
(3, '2025-01-01', 2, 0.0800),
(4, '2025-01-01', 1, 0.2000),
(5, '2025-02-01', 2, 0.1500),
(6, '2025-01-01', 2, 0.0800),
(7, '2025-01-01', 1, 0.2000),
(8, '2025-02-01', 2, 0.1500);

-- --------------------------------------------------------

--
-- Tablo için tablo yapısı `pazar_talep_verileri`
--

DROP TABLE IF EXISTS `pazar_talep_verileri`;
CREATE TABLE IF NOT EXISTS `pazar_talep_verileri` (
  `TalepID` int NOT NULL AUTO_INCREMENT,
  `UlkeAdi` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Yil` int NOT NULL,
  `Talep_Ton` int NOT NULL,
  PRIMARY KEY (`TalepID`)
) ENGINE=MyISAM AUTO_INCREMENT=61 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Tablo döküm verisi `pazar_talep_verileri`
--

INSERT INTO `pazar_talep_verileri` (`TalepID`, `UlkeAdi`, `Yil`, `Talep_Ton`) VALUES
(1, 'Almanya', 2021, 350),
(2, 'Almanya', 2022, 400),
(3, 'Almanya', 2023, 450),
(4, 'Almanya', 2024, 500),
(5, 'Almanya', 2025, 550),
(6, 'Rusya', 2021, 600),
(7, 'Rusya', 2022, 550),
(8, 'Rusya', 2023, 500),
(9, 'Rusya', 2024, 450),
(10, 'Rusya', 2025, 400),
(11, 'Türkiye', 2021, 200),
(12, 'Türkiye', 2022, 210),
(13, 'Türkiye', 2023, 220),
(14, 'Türkiye', 2024, 230),
(15, 'Türkiye', 2025, 240),
(16, 'İtalya', 2021, 300),
(17, 'İtalya', 2022, 320),
(18, 'İtalya', 2023, 350),
(19, 'İtalya', 2024, 380),
(20, 'İtalya', 2025, 400),
(21, 'İngiltere', 2021, 250),
(22, 'İngiltere', 2022, 260),
(23, 'İngiltere', 2023, 270),
(24, 'İngiltere', 2024, 280),
(25, 'İngiltere', 2025, 290),
(26, 'BAE', 2021, 100),
(27, 'BAE', 2022, 150),
(28, 'BAE', 2023, 200),
(29, 'BAE', 2024, 150),
(30, 'BAE', 2025, 100),
(31, 'Hollanda', 2021, 150),
(32, 'Hollanda', 2022, 180),
(33, 'Hollanda', 2023, 200),
(34, 'Hollanda', 2024, 220),
(35, 'Hollanda', 2025, 250),
(36, 'Fransa', 2021, 400),
(37, 'Fransa', 2022, 410),
(38, 'Fransa', 2023, 420),
(39, 'Fransa', 2024, 430),
(40, 'Fransa', 2025, 440),
(41, 'Suudi Arabistan', 2021, 300),
(42, 'Suudi Arabistan', 2022, 350),
(43, 'Suudi Arabistan', 2023, 400),
(44, 'Suudi Arabistan', 2024, 450),
(45, 'Suudi Arabistan', 2025, 500),
(46, 'Hollanda', 2021, 150),
(47, 'Hollanda', 2022, 180),
(48, 'Hollanda', 2023, 200),
(49, 'Hollanda', 2024, 220),
(50, 'Hollanda', 2025, 250),
(51, 'Fransa', 2021, 400),
(52, 'Fransa', 2022, 410),
(53, 'Fransa', 2023, 420),
(54, 'Fransa', 2024, 430),
(55, 'Fransa', 2025, 440),
(56, 'Suudi Arabistan', 2021, 300),
(57, 'Suudi Arabistan', 2022, 350),
(58, 'Suudi Arabistan', 2023, 400),
(59, 'Suudi Arabistan', 2024, 450),
(60, 'Suudi Arabistan', 2025, 500);

-- --------------------------------------------------------

--
-- Tablo için tablo yapısı `sertifikasyon`
--

DROP TABLE IF EXISTS `sertifikasyon`;
CREATE TABLE IF NOT EXISTS `sertifikasyon` (
  `SertifikaID` int NOT NULL AUTO_INCREMENT,
  `StandartAdi` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Maliyet_USD` decimal(10,2) NOT NULL,
  `TahminiFiyatPrimi` decimal(5,4) DEFAULT NULL,
  PRIMARY KEY (`SertifikaID`),
  UNIQUE KEY `StandartAdi` (`StandartAdi`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Tablo döküm verisi `sertifikasyon`
--

INSERT INTO `sertifikasyon` (`SertifikaID`, `StandartAdi`, `Maliyet_USD`, `TahminiFiyatPrimi`) VALUES
(1, 'Global G.A.P.', 5000.00, 0.1500),
(2, 'Rainforest Alliance', 7000.00, 0.2000),
(3, 'ISO 22000 (Gıda Güv.)', 3000.00, 0.0500),
(4, 'Organik AB', 10000.00, 0.3000);

-- --------------------------------------------------------

--
-- Tablo için tablo yapısı `tedarikci_sozlesmeleri`
--

DROP TABLE IF EXISTS `tedarikci_sozlesmeleri`;
CREATE TABLE IF NOT EXISTS `tedarikci_sozlesmeleri` (
  `SozlesmeID` int NOT NULL AUTO_INCREMENT,
  `UretimAlaniID` int DEFAULT NULL,
  `SozlesmeTarihi` date NOT NULL,
  `BirimFiyat_USD` decimal(10,4) DEFAULT NULL,
  `AvansMaliyeti_Faiz` decimal(5,4) DEFAULT NULL,
  `SozlesmeTuru` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`SozlesmeID`),
  KEY `fk_uretim_alani` (`UretimAlaniID`)
) ENGINE=InnoDB AUTO_INCREMENT=22 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Tablo döküm verisi `tedarikci_sozlesmeleri`
--

INSERT INTO `tedarikci_sozlesmeleri` (`SozlesmeID`, `UretimAlaniID`, `SozlesmeTarihi`, `BirimFiyat_USD`, `AvansMaliyeti_Faiz`, `SozlesmeTuru`) VALUES
(2, 1, '2025-01-01', 1.6000, 0.0300, 'ERKEN SÖZLEŞME'),
(3, 6, '2025-10-01', 1.8500, 0.0000, 'SPOT ALIM'),
(4, 7, '2025-09-15', 1.5000, 0.0500, 'ESNEK SÖZLEŞME'),
(5, 8, '2025-07-01', 1.3500, 0.1000, 'UZUN VADELİ'),
(6, 9, '2025-08-20', 1.7000, 0.0300, 'ERKEN SÖZLEŞME'),
(7, 10, '2025-09-01', 1.2000, 0.0800, 'YILLIK TEKLİF'),
(9, 2, '2025-12-14', 1.9440, 0.0200, 'ERKEN SÖZLEŞME'),
(10, 6, '2025-12-14', 1.8900, 0.0200, 'ERKEN SÖZLEŞME'),
(11, 7, '2025-12-14', 1.5120, 0.0200, 'ERKEN SÖZLEŞME'),
(12, 8, '2025-12-14', 1.3500, 0.0200, 'ERKEN SÖZLEŞME'),
(14, 10, '2025-12-14', 1.2420, 0.0200, 'ERKEN SÖZLEŞME'),
(15, 1, '2025-12-14', 1.7250, 0.0500, 'ESNEK SÖZLEŞME'),
(16, 2, '2025-12-14', 2.0700, 0.0500, 'ESNEK SÖZLEŞME'),
(17, 6, '2025-12-14', 2.0125, 0.0500, 'ESNEK SÖZLEŞME'),
(19, 8, '2025-12-14', 1.4375, 0.0500, 'ESNEK SÖZLEŞME'),
(20, 9, '2025-12-14', 1.8975, 0.0500, 'ESNEK SÖZLEŞME'),
(21, 10, '2025-12-14', 1.3225, 0.0500, 'ESNEK SÖZLEŞME');

-- --------------------------------------------------------

--
-- Tablo için tablo yapısı `ulkeler`
--

DROP TABLE IF EXISTS `ulkeler`;
CREATE TABLE IF NOT EXISTS `ulkeler` (
  `UlkeID` int NOT NULL AUTO_INCREMENT,
  `UlkeAdi` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`UlkeID`),
  UNIQUE KEY `UlkeAdi` (`UlkeAdi`)
) ENGINE=InnoDB AUTO_INCREMENT=21 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Tablo döküm verisi `ulkeler`
--

INSERT INTO `ulkeler` (`UlkeID`, `UlkeAdi`) VALUES
(10, 'ABD'),
(2, 'Almanya'),
(18, 'Birleşik Arap Emirlikleri'),
(11, 'Çin'),
(9, 'Fransa'),
(8, 'Hollanda'),
(4, 'İngiltere'),
(13, 'Irak'),
(16, 'İspanya'),
(15, 'İtalya'),
(12, 'Katar'),
(14, 'Mısır'),
(3, 'Rusya'),
(17, 'Suudi Arabistan'),
(1, 'Türkiye'),
(19, 'Yunanistan');

-- --------------------------------------------------------

--
-- Tablo için tablo yapısı `ulke_ekonomi_tarihsel`
--

DROP TABLE IF EXISTS `ulke_ekonomi_tarihsel`;
CREATE TABLE IF NOT EXISTS `ulke_ekonomi_tarihsel` (
  `UlkeEkonomiID` int NOT NULL AUTO_INCREMENT,
  `UlkeID` int NOT NULL,
  `Yil` int NOT NULL,
  `RiskSkoru` decimal(4,2) NOT NULL,
  `IthalatHacmi_Ton` int NOT NULL,
  `IhracatOrani_Yuzde` decimal(5,2) NOT NULL,
  PRIMARY KEY (`UlkeEkonomiID`),
  UNIQUE KEY `UlkeID` (`UlkeID`,`Yil`)
) ENGINE=InnoDB AUTO_INCREMENT=16 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Tablo döküm verisi `ulke_ekonomi_tarihsel`
--

INSERT INTO `ulke_ekonomi_tarihsel` (`UlkeEkonomiID`, `UlkeID`, `Yil`, `RiskSkoru`, `IthalatHacmi_Ton`, `IhracatOrani_Yuzde`) VALUES
(1, 2, 2023, 1.50, 30000, 15.00),
(2, 2, 2024, 1.40, 32000, 14.50),
(3, 2, 2025, 1.30, 35000, 16.00),
(4, 3, 2023, 5.50, 60000, 25.00),
(5, 3, 2024, 6.50, 70000, 22.00),
(6, 3, 2025, 6.00, 75000, 24.00),
(7, 14, 2023, 6.00, 40000, 10.00),
(8, 14, 2024, 7.00, 45000, 9.50),
(9, 14, 2025, 6.80, 50000, 11.00),
(10, 8, 2023, 1.20, 40000, 8.00),
(11, 8, 2024, 1.20, 45000, 8.50),
(12, 8, 2025, 1.10, 48000, 9.00),
(13, 17, 2023, 4.00, 12000, 5.00),
(14, 17, 2024, 3.80, 15000, 6.00),
(15, 17, 2025, 3.50, 18000, 7.00);

-- --------------------------------------------------------

--
-- Tablo için tablo yapısı `uretim_alanlari`
--

DROP TABLE IF EXISTS `uretim_alanlari`;
CREATE TABLE IF NOT EXISTS `uretim_alanlari` (
  `UretimAlaniID` int NOT NULL AUTO_INCREMENT,
  `UretimAlani_m2` int DEFAULT NULL,
  `MevcutKapasite_Ton` int NOT NULL,
  `Maliyet_USD` decimal(10,2) DEFAULT NULL,
  `KaliteSkoru` decimal(4,2) NOT NULL DEFAULT '5.00',
  `RiskSkoru` decimal(4,2) NOT NULL DEFAULT '5.00',
  `AlanAdi` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`UretimAlaniID`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Tablo döküm verisi `uretim_alanlari`
--

INSERT INTO `uretim_alanlari` (`UretimAlaniID`, `UretimAlani_m2`, `MevcutKapasite_Ton`, `Maliyet_USD`, `KaliteSkoru`, `RiskSkoru`, `AlanAdi`) VALUES
(1, 10000, 200, 1.50, 9.00, 3.00, 'Ege Bölgesi A'),
(2, 15000, 300, 1.80, 6.50, 7.50, 'Akdeniz Bölgesi B'),
(6, 50000, 150, 1.75, 7.00, 8.50, 'Karadeniz F'),
(7, 120000, 300, 1.40, 8.00, 3.50, 'Ege Bölgesi G'),
(8, 250000, 800, 1.25, 8.50, 4.00, 'İç Anadolu H'),
(9, 30000, 50, 1.65, 9.20, 5.50, 'Trakya I'),
(10, 100000, 400, 1.15, 6.00, 6.00, 'Doğu Anadolu J');

-- --------------------------------------------------------

--
-- Tablo için tablo yapısı `uretim_sertifikasyon`
--

DROP TABLE IF EXISTS `uretim_sertifikasyon`;
CREATE TABLE IF NOT EXISTS `uretim_sertifikasyon` (
  `UretimSertifikaID` int NOT NULL AUTO_INCREMENT,
  `UretimAlaniID` int NOT NULL,
  `SertifikaID` int NOT NULL,
  `BaslangicTarihi` date NOT NULL,
  PRIMARY KEY (`UretimSertifikaID`),
  UNIQUE KEY `UretimAlaniID` (`UretimAlaniID`,`SertifikaID`),
  KEY `SertifikaID` (`SertifikaID`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Tablo döküm verisi `uretim_sertifikasyon`
--

INSERT INTO `uretim_sertifikasyon` (`UretimSertifikaID`, `UretimAlaniID`, `SertifikaID`, `BaslangicTarihi`) VALUES
(1, 2, 1, '2025-01-01'),
(3, 1, 3, '2025-01-01'),
(4, 2, 2, '2025-03-01'),
(5, 1, 4, '2025-05-01');

-- --------------------------------------------------------

--
-- Tablo için tablo yapısı `vergi_tipi`
--

DROP TABLE IF EXISTS `vergi_tipi`;
CREATE TABLE IF NOT EXISTS `vergi_tipi` (
  `VergiTipID` int NOT NULL AUTO_INCREMENT,
  `TipAdi` enum('KDV','GUMRUK','TEŞVİK') COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`VergiTipID`),
  UNIQUE KEY `TipAdi` (`TipAdi`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Tablo döküm verisi `vergi_tipi`
--

INSERT INTO `vergi_tipi` (`VergiTipID`, `TipAdi`) VALUES
(1, 'KDV'),
(2, 'GUMRUK'),
(3, 'TEŞVİK');

-- --------------------------------------------------------

--
-- Görünüm yapısı durumu `vw_haritafiyatanalizi`
-- (Asıl görünüm için aşağıya bakın)
--
DROP VIEW IF EXISTS `vw_haritafiyatanalizi`;
CREATE TABLE IF NOT EXISTS `vw_haritafiyatanalizi` (
);

-- --------------------------------------------------------

--
-- Görünüm yapısı durumu `vw_sezonluktalepegimi`
-- (Asıl görünüm için aşağıya bakın)
--
DROP VIEW IF EXISTS `vw_sezonluktalepegimi`;
CREATE TABLE IF NOT EXISTS `vw_sezonluktalepegimi` (
);

-- --------------------------------------------------------

--
-- Görünüm yapısı durumu `vw_uluslararasiithalathacmi`
-- (Asıl görünüm için aşağıya bakın)
--
DROP VIEW IF EXISTS `vw_uluslararasiithalathacmi`;
CREATE TABLE IF NOT EXISTS `vw_uluslararasiithalathacmi` (
);

-- --------------------------------------------------------

--
-- Görünüm yapısı `vw_haritafiyatanalizi`
--
DROP TABLE IF EXISTS `vw_haritafiyatanalizi`;

DROP VIEW IF EXISTS `vw_haritafiyatanalizi`;
CREATE ALGORITHM=UNDEFINED DEFINER=`root`@`localhost` SQL SECURITY DEFINER VIEW `vw_haritafiyatanalizi`  AS SELECT `fts`.`DonemID` AS `DonemID`, `ic`.`IlAdi` AS `IlAdi`, `ic`.`CografiKonum` AS `CografiKonum`, `fts`.`BaslangicTarihi` AS `FiyatTarihi`, `fts`.`OrtHalFiyati_TR` AS `HalFiyati_TL`, `kt`.`DolarKuru` AS `DolarKuru`, (`fts`.`OrtHalFiyati_TR` / `kt`.`DolarKuru`) AS `HalFiyati_USD_Karsiligi`, `fts`.`TahminiTalep_kg` AS `TahminiTalep_kg` FROM ((`fiyat_talep_sezonluk` `fts` join `iller_cbs` `ic` on((`fts`.`IlID` = `ic`.`IlID`))) join `kur_tarihsel` `kt` on((`fts`.`BaslangicTarihi` = `kt`.`Tarih`))) ;

-- --------------------------------------------------------

--
-- Görünüm yapısı `vw_sezonluktalepegimi`
--
DROP TABLE IF EXISTS `vw_sezonluktalepegimi`;

DROP VIEW IF EXISTS `vw_sezonluktalepegimi`;
CREATE ALGORITHM=UNDEFINED DEFINER=`root`@`localhost` SQL SECURITY DEFINER VIEW `vw_sezonluktalepegimi`  AS SELECT `fiyat_talep_sezonluk`.`DonemID` AS `DonemID`, `fiyat_talep_sezonluk`.`BaslangicTarihi` AS `BaslangicTarihi`, `fiyat_talep_sezonluk`.`TahminiTalep_kg` AS `TahminiTalep_kg`, (case when (month(`fiyat_talep_sezonluk`.`BaslangicTarihi`) in (12,1,2)) then 'KIŞ_DONDURULMUŞ_YÜKSEK' when (month(`fiyat_talep_sezonluk`.`BaslangicTarihi`) in (6,7,8)) then 'YAZ_TAZE_YÜKSEK' else 'NORMAL' end) AS `Sezon_Durumu` FROM `fiyat_talep_sezonluk` ;

-- --------------------------------------------------------

--
-- Görünüm yapısı `vw_uluslararasiithalathacmi`
--
DROP TABLE IF EXISTS `vw_uluslararasiithalathacmi`;

DROP VIEW IF EXISTS `vw_uluslararasiithalathacmi`;
CREATE ALGORITHM=UNDEFINED DEFINER=`root`@`localhost` SQL SECURITY DEFINER VIEW `vw_uluslararasiithalathacmi`  AS SELECT `ulkeler`.`UlkeAdi` AS `UlkeAdi`, `ulkeler`.`YillikIthalatHacmi_Ton` AS `YillikIthalatHacmi_Ton`, `ulkeler`.`SiyasiRiskSkoru` AS `SiyasiRiskSkoru` FROM `ulkeler` WHERE (`ulkeler`.`YillikIthalatHacmi_Ton` is not null) ;

--
-- Dökümü yapılmış tablolar için kısıtlamalar
--

--
-- Tablo kısıtlamaları `lojistik_maliyetleri`
--
ALTER TABLE `lojistik_maliyetleri`
  ADD CONSTRAINT `fk_lojistik_sirket` FOREIGN KEY (`SirketID`) REFERENCES `lojistik_sirketleri` (`SirketID`),
  ADD CONSTRAINT `fk_lojistik_ulke` FOREIGN KEY (`UlkeID`) REFERENCES `ulkeler` (`UlkeID`);

--
-- Tablo kısıtlamaları `maliyet_vergiler`
--
ALTER TABLE `maliyet_vergiler`
  ADD CONSTRAINT `fk_vergi_tipi` FOREIGN KEY (`VergiTipID`) REFERENCES `vergi_tipi` (`VergiTipID`);

--
-- Tablo kısıtlamaları `tedarikci_sozlesmeleri`
--
ALTER TABLE `tedarikci_sozlesmeleri`
  ADD CONSTRAINT `fk_uretim_alani` FOREIGN KEY (`UretimAlaniID`) REFERENCES `uretim_alanlari` (`UretimAlaniID`);

--
-- Tablo kısıtlamaları `ulke_ekonomi_tarihsel`
--
ALTER TABLE `ulke_ekonomi_tarihsel`
  ADD CONSTRAINT `ulke_ekonomi_tarihsel_ibfk_1` FOREIGN KEY (`UlkeID`) REFERENCES `ulkeler` (`UlkeID`);

--
-- Tablo kısıtlamaları `uretim_sertifikasyon`
--
ALTER TABLE `uretim_sertifikasyon`
  ADD CONSTRAINT `uretim_sertifikasyon_ibfk_1` FOREIGN KEY (`UretimAlaniID`) REFERENCES `uretim_alanlari` (`UretimAlaniID`),
  ADD CONSTRAINT `uretim_sertifikasyon_ibfk_2` FOREIGN KEY (`SertifikaID`) REFERENCES `sertifikasyon` (`SertifikaID`);
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
