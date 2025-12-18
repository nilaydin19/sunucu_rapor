# Veritabanı Yapısı - KDS Çilek İhracat

## 📊 Aktif Tablolar (14)

| Tablo | Açıklama | Kayıt |
|-------|----------|-------|
| `ulkeler` | Ana ülke listesi | 16 |
| `pazar_talep_verileri` | Ülke bazlı yıllık talep | 85 |
| `ulke_ekonomi_tarihsel` | Ülke ekonomik göstergeleri | 15 |
| `ulke_sezonsal_talep` | Ülke bazlı aylık mevsimsel talep | 192 |
| `lojistik_maliyetleri` | Lojistik maliyet verileri | 49 |
| `lojistik_sirketleri` | Lojistik şirket bilgileri | 2 |
| `iller_cbs` | Türkiye illeri (CBS verileri) | 81 |
| `il_sezonsal_ek_veri` | İl bazlı mevsimsel talep ve fiyat | 972 |
| `uretim_alanlari` | Üretim alanları ve kapasite | 7 |
| `tedarikci_sozlesmeleri` | Tedarikçi sözleşmeleri | 17 |
| `kur_tarihsel` | Tarihsel döviz kurları | 5 |
| `vergi_tipi` | Vergi türleri | 3 |
| `maliyet_vergiler` | Vergi oranları | 6 |
| `isleme_ve_lojistik_maliyetleri` | İşleme maliyetleri | 2 |

## 🔗 İlişkisel Yapı (Foreign Keys)

```
ulkeler (PK: UlkeID)
├── pazar_talep_verileri.UlkeID
├── ulke_ekonomi_tarihsel.UlkeID
├── ulke_sezonsal_talep.UlkeID
└── lojistik_maliyetleri.UlkeID

lojistik_sirketleri (PK: SirketID)
└── lojistik_maliyetleri.SirketID

vergi_tipi (PK: VergiTipID)
└── maliyet_vergiler.VergiTipID

uretim_alanlari (PK: UretimAlaniID)
└── tedarikci_sozlesmeleri.UretimAlaniID

iller_cbs (PK: IlID)
└── il_sezonsal_ek_veri.IlID (opsiyonel)
```

## 📈 View'lar

| View | Açıklama |
|------|----------|
| `V_TalepYoğunlukHaritası` | İl bazlı talep haritası |
| `V_MevsimselTalepYogunlukHaritasi` | Mevsimsel talep haritası |
| `V_MevcutMaliyetKurEtkisi` | Maliyet ve kur etkisi |
| `V_UlkeTalepOzeti` | Ülke bazlı talep özeti |
| `V_KapasiteTalepKarsilastirma` | Kapasite ve talep karşılaştırması |
| `V_UrunBazliVergiMaliyeti` | Ürün bazlı vergi maliyeti |
| `V_SabitlemeKarlilik` | Fiyat sabitleme karlılığı |

## 🚫 Silinen Gereksiz Öğeler

### Tablolar (8 adet silindi)
- `depolama_fire` - Kullanılmıyordu
- `doviz_kuru_riski` - Kullanılmıyordu
- `karlilik_simulasyon_sonuclari` - Kullanılmıyordu
- `sertifikasyon` - Kullanılmıyordu
- `uretim_sertifikasyon` - Kullanılmıyordu
- `simulasyon_*` tabloları - Kullanılmıyordu
- `vw_*` eski view tabloları - Kullanılmıyordu

### Stored Procedures (21 adet silindi)
Tüm SP'ler silindi çünkü controller'larda hiçbiri kullanılmıyordu:
- `sp_CBS_SezonsalAnaliz`, `sp_ErkenSozlesmeROI`, `sp_IcLojistikKarsilastir`
- `sp_KapasiteIhtiyaci`, `sp_KapasiteOptimizasyonu`, `sp_KurDuyarlilikAnalizi`
- `sp_KurSimulasyonu`, `sp_LojistikRiskAnalizi_IkinciVersiyon`
- `sp_MaliyetDuyarlilikAnalizi`, `sp_PazarCazibesiAnalizi`, `sp_PazarCazibesiAnalizi_Dinamik`
- `sp_RiskliMaliyetAnalizi`, `sp_SertifikaDegeri`, `sp_SertifikaROI`
- `sp_StratejikPazarSkorunuHesapla`, `sp_TalepBazliUretim`, `sp_TazeDondurulmusKar`
- `sp_UrunFormuOptimizasyonu`, `sp_OptimalFiyatHesapla`, `sp_VergiSimulasyonVerisi`
- `sp_UlkeGirisKarari`

## 🛠️ Yönetim Scriptleri

| Dosya | Açıklama |
|-------|----------|
| `load-database.js` | Ana schema'yı yükler |
| `veritabani_optimizasyon.sql` | Optimizasyon SQL'i |
| `yukle-optimizasyon.js` | Optimizasyonu çalıştırır |
| `duzeltmeler.js` | Ek düzeltmeler |

## 📝 Kullanım

```bash
# Veritabanını sıfırdan yükle
node sql/load-database.js

# Optimizasyonu çalıştır
node sql/yukle-optimizasyon.js

# Ek düzeltmeler
node sql/duzeltmeler.js
```

---
*Son güncelleme: 18 Aralık 2025*
