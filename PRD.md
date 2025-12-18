# Karar Destek Sistemi (KDS) - Product Requirements Document

## Proje Genel Bilgileri

**Proje Adı:** Işıklılar Firması İhracat Müdürü Karar Destek Sistemi  
**Müşteri:** Işıklılar Firması (Mısır'dan Çilek İhracatı)  
**Proje Tipi:** Okul Projesi  
**Teknolojiler:** Node.js, MySQL, HTML, CSS  
**Karar Zaman Çerçevesi:** 6-12 Aylık Taktiksel Kararlar  
**Mimari:** Web Tabanlı Sunucu, Dashboard Tabanlı Karar Modülleri

---

## Proje Amacı

Power BI modelini temel alarak, OLAP olmayan dinamik simülasyon ve what-if analizleri ekleyerek, ihracat müdürünün stratejik kararlarını destekleyen interaktif bir karar destek sistemi geliştirmek.

---

## Proje Yapısı

```
kds/
├── app.js                    # Ana uygulama dosyası
├── package.json             # Node.js bağımlılıkları
├── package-lock.json        # Bağımlılık kilidi
├── .env                     # Ortam değişkenleri (DB bağlantı bilgileri)
├── .gitignore              # Git ignore dosyası
│
├── db/                      # Veritabanı bağlantıları
│   └── connection.js        # MySQL bağlantı yönetimi
│
├── models/                  # Veritabanı modelleri
│   ├── KurModel.js
│   ├── FiyatModel.js
│   ├── VergiModel.js
│   ├── PazarModel.js
│   ├── LojistikModel.js
│   ├── TalepModel.js
│   └── index.js
│
├── controllers/             # İş mantığı kontrolcüleri
│   └── controllers.js       # Tüm controller fonksiyonları
│
├── routers/                 # Route tanımlamaları
│   └── routers.js           # Express route tanımları
│
├── middlewares/             # Middleware fonksiyonları
│   ├── auth.js              # Kimlik doğrulama (gerekirse)
│   └── validation.js        # Veri doğrulama
│
├── utils/                   # Yardımcı fonksiyonlar
│   ├── error.js             # Hata yönetimi
│   └── helpers.js           # Genel yardımcı fonksiyonlar
│
├── views/                   # Frontend dosyaları
│   ├── index.html           # Ana dashboard
│   ├── css/
│   │   └── style.css        # Ana stil dosyası
│   ├── js/
│   │   └── dashboard.js     # Dashboard JavaScript
│   └── partials/            # HTML parçaları
│       ├── header.html
│       └── footer.html
│
├── public/                  # Statik dosyalar
│   ├── css/
│   ├── js/
│   └── images/
│
└── sql/                     # SQL scriptleri
    ├── views.sql            # View tanımlamaları
    ├── stored_procedures.sql # Stored procedure tanımlamaları
    └── schema.sql           # Veritabanı şeması
```

---

## Karar Modülleri ve Gereksinimler

### 1. Kur Riski Yönetimi Modülü

**Karar Sorusu:** Dolar kuru üzerinden çalışıyoruz, bu kur kaç olursa maliyet-gelir ne kadar etkilenir?

**Kritik İlişki:** `KUR_TARIHSEL → Tüm Finansal Tablolar`

**Veritabanı Aksiyonları:**
- **View:** `V_MevcutMaliyetKurEtkisi` - Tüm hammaddelerin ve ithal girdi maliyetlerinin güncel kurla çarpılmış değerini hesaplar
- **Stored Procedure:** `sp_HedgeSimulasyonu(p_HedefKur)` - Kullanıcının girdiği hedef kur ile mevcut borç/alacak pozisyonunun net riskini hesaplar

**Frontend Gereksinimleri:**
- Dinamik Kur Etkisi Simülatörü
- Kur değiştirme slider'ı (örn: 30-100 TL arası)
- Net kar/zarar eğrisi gösteren interaktif çizgi grafik
- Alternatif: Waterfall chart (kademeli etki gösterimi)

**API Endpoint:** `GET/POST /api/kur-simulasyon`

---

### 2. Fiyatlandırma Stratejisi Modülü

**Karar Sorusu:** Gelecek sezon ürünlerimi hal fiyatlarına göre nasıl fiyatlayacağım?

**Kritik İlişki:** `FIYAT_TALEP_SEZONLUK → ILLER_CBS`

**Veritabanı Aksiyonları:**
- **Stored Procedure:** `sp_OptimalFiyatHesapla(p_IlID, p_UrunTipID)` - Maliyetleri baz alarak, bölgesel talep yoğunluğuna göre maksimum kar getirecek fiyat aralığını önerir
- **View:** `V_TalepYoğunlukHaritası` - Her il için tahmini talep yoğunluğunu hazırlar

**Frontend Gereksinimleri:**
- Bölgesel Fiyat Optimizasyonu Dashboard
- Türkiye haritası üzerinde Isı Haritası (Heatmap)
- İller talep yoğunluğuna göre farklı renklerde gösterilir
- İl seçildiğinde optimal fiyat aralığı gösterilir

**API Endpoint:** `GET /api/fiyat-optimizasyon/:ilId`

---

### 3. Vergi Optimizasyonu Modülü

**Karar Sorusu:** Yeni gümrük vergisi kararı karlılığımı ne kadar düşürdü?

**Kritik İlişki:** `MALIYET_VERGILER → VERGI_TIPI`

**Veritabanı Aksiyonları:**
- **View:** `V_UrunBazliVergiMaliyeti` - Her ürün için temel maliyet ve uygulanan vergilerin mevcut oranını tutar
- **Stored Procedure:** `sp_VergiSimulasyonVerisi(p_VergiTipID, p_YeniOran)` - Yeni vergi oranı ile toplam maliyet ve net kârı döner

**Frontend Gereksinimleri:**
- Dinamik Maliyet Simülatörü
- Vergi tipi seçim dropdown'ı
- Yeni oran girişi (input number)
- Eski/Yeni Kâr Marjı metrik kartları
- Karşılaştırmalı çubuk grafik (Eski vs Yeni Toplam Maliyet)

**API Endpoint:** `POST /api/vergi-simulasyon`

---

### 4. Yeni Pazara Giriş/Risk Modülü

**Karar Sorusu:** Yüksek riskli (Siyasi Risk Skoru yüksek) bir pazara girmeye değer mi?

**Kritik İlişki:** `ULKELER ↔ LOJISTIK_MALIYETLERI`

**Veritabanı Aksiyonları:**
- **Stored Procedure:** `sp_PazarRiskSkoruHesapla(p_UlkeID)` - Siyasi Risk Skoru, Lojistik Maliyeti ve Pazar Hacmini birleştirerek "Stratejik Giriş Skoru" hesaplar

**Frontend Gereksinimleri:**
- Global Pazar Risk Değerlendirmesi Dashboard
- Bubble Chart (Balon Grafiği):
  - Y ekseni: Lojistik Maliyet
  - X ekseni: Pazar Hacmi
  - Balon büyüklüğü: Siyasi Risk Skoru
- Ülke seçildiğinde detaylı risk analizi gösterilir

**API Endpoint:** `GET /api/pazar-risk/:ulkeId`

---

### 5. Erken Sözleşme Finansmanı Modülü

**Karar Sorusu:** Üreticiye avans vererek fiyatı sabitlemek kârlı mı?

**Kritik İlişki:** `TEDARIKCI_SOZLESMELERI → URETIM_ALANLARI`

**Veritabanı Aksiyonları:**
- **View:** `V_SabitlemeKarlilik` - Sabitlenen fiyatı, tahmini piyasa fiyatı ile karşılaştırır ve ödenen avansın faiz maliyetini düşerek net kar/zarar farkını hesaplar

**Frontend Gereksinimleri:**
- Sözleşme Finansman Optimizasyonu Dashboard
- Gauge (Gösterge) Grafiği - Avans verme kararının kârlılığını yüzdesel gösterir (Yeşil: Kârlı, Kırmızı: Zararlı)
- Metrik kartlar: Net Kar/Zarar, ROI

**API Endpoint:** `GET /api/sozlesme-finansman/:sozlesmeId`

---

### 6. Üretim Kapasitesi Modülü

**Karar Sorusu:** Tahmini talep için ek arazi veya yeni üretici gerekli mi?

**Kritik İlişki:** `URETIM_ALANLARI → sp_KapasiteIhtiyaci`

**Veritabanı Aksiyonları:**
- **Stored Procedure:** `sp_KapasiteIhtiyaci(p_TahminTarih)` - Mevcut toplam kapasiteyi, gelecekteki tahmini talep ile karşılaştırarak kapasite açığını/fazlasını hesaplar

**Frontend Gereksinimleri:**
- Kapasite İhtiyaç Planlama Paneli
- Metrik Kartları:
  - "Gereken Ek Alan (Dönüm)"
  - "Kapasite Aşım Riski (%)"
  - "Mevcut Kapasite Kullanım Oranı (%)"
- Zaman serisi grafik: Gelecek aylara göre kapasite ihtiyacı

**API Endpoint:** `GET /api/kapasite-ihtiyac/:tarih`

---

### 7. Sertifikasyon Yatırımı Modülü

**Karar Sorusu:** Global G.A.P. almanın getireceği net gelir artışı nedir?

**Kritik İlişki:** `URETIM_SERTIFIKASYON` (Bağlantı Tablosu)

**Veritabanı Aksiyonları:**
- **View:** `V_SertifikaMaliyetDagilimi` - Sertifika maliyetini ve getirdiği tahmini fiyat farkını/gelir artışını üretim alanına göre bölüştürür

**Frontend Gereksinimleri:**
- ROI (Yatırım Getirisi) Analizi Dashboard
- Karşılaştırmalı Çubuk Grafikler: Sertifikalı vs Sertifikasız ürünlerin satış fiyatı
- ROI metrik kartı
- Geri ödeme süresi gösterimi

**API Endpoint:** `GET /api/sertifika-roi/:sertifikaId`

---

### 8. Ürün Formu Seçimi Modülü

**Karar Sorusu:** Üretimin yüzde kaçını Taze, kaçını Dondurulmuş satmalıyım?

**Kritik İlişki:** `DEPOLAMA_FIRE (UrunTipi)`

**Veritabanı Aksiyonları:**
- **Stored Procedure:** `sp_OptimalUrunFormuOranı(p_UrunTipID)` - Taze ürünün yüksek fire oranı ve anlık yüksek fiyatını, dondurulmuş ürünün düşük fire oranı ve düşük/stabil fiyatı ile karşılaştırarak optimal denge noktasını hesaplar

**Frontend Gereksinimleri:**
- Ürün Formu Optimizasyon Aracı
- Denge/Dönüşüm Grafiği: Form seçimi (Taze %X, Dondurulmuş %Y) ile toplam beklenen kâr arasındaki ilişkiyi gösteren interaktif grafik
- Slider'lar ile oran değiştirme
- Real-time kâr hesaplama

**API Endpoint:** `POST /api/urun-formu-optimizasyon`

---

### 9. Depolama Kararı Modülü

**Karar Sorusu:** Maksimum kâr için ürünü 3 mü, 6 ay mı depoda tutmalıyım?

**Kritik İlişki:** `DEPOLAMA_FIRE (UrunTipi)`

**Veritabanı Aksiyonları:**
- **Stored Procedure:** `sp_OptimalDepolamaSuresi(p_UrunTipID, p_BaslangicTarihi)` - Günlük depolama maliyetindeki artışı, fire oranındaki artışı ve beklenen pazar fiyatı artışını modelleyerek optimal bekleme süresini (ay cinsinden) önerir

**Frontend Gereksinimleri:**
- Depolama Süresi Analizi Dashboard
- Simülasyon Çizgi Grafiği: Zaman ekseninde (ay), net kâr eğrisinin hangi ayda tepe noktasına ulaştığını gösterir
- Optimal süre vurgulama

**API Endpoint:** `GET /api/depolama-optimizasyon/:urunTipId`

---

### 10. Lojistik Yolu Seçimi Modülü

**Karar Sorusu:** Almanya'ya Deniz mi, Hava yolu mu daha kârlı? (Genelleştirilmiş: Herhangi bir ülkeye hangi lojistik yol kârlı?)

**Kritik İlişki:** `LOJISTIK_MALIYETLERI ↔ ULKELER ↔ DEPOLAMA_FIRE`

**Veritabanı Aksiyonları:**
- **View:** `V_UlkeBazliLojistikSecenekleri` - Her taşıma tipi (Hava, Deniz, Kara) için: Maliyet, TahminiSure ve TahminiFireOranı verilerini hazırlar
- **Stored Procedure:** `sp_OptimalLojistikKiyaslama(p_HedefUlkeID, p_UrunTipID)` - Her taşıma tipinin Net Kâr Etkisini hesaplar

**Frontend Gereksinimleri:**
- Lojistik Karşılaştırma Dashboard
- Radar Grafiği: Üç taşıma yöntemini karşılaştırır:
  - Net Kâr Etkisi (En yüksek en iyidir)
  - Taşıma Süresi (En kısa en iyidir)
  - Fire Oranı (En düşük en iyidir)
- Metrik Kart: "Önerilen Metot" ve beklenen kâr
- Ülke ve Ürün Tipi seçim dropdown'ları

**API Endpoint:** `POST /api/lojistik-kiyaslama`

---

### 11. İl Bazlı Talep (CBS) Modülü

**Karar Sorusu:** Hangi ile daha çok ürün sevk etmeliyim?

**Kritik İlişki:** `ILLER_CBS ↔ FIYAT_TALEP_SEZONLUK`

**Veritabanı Aksiyonları:**
- **View:** `V_MekansalTalep` - İl coğrafi koordinatlarını tahmini talep verisiyle birleştirir

**Frontend Gereksinimleri:**
- Mekansal Dağıtım Paneli
- İl Haritası Üzerinde Yoğunluk (Clustered Map)
- Talep yoğunluğunun en yüksek olduğu bölgeleri belirten görsel araç
- İl seçildiğinde detaylı talep metrikleri

**API Endpoint:** `GET /api/mekansal-talep`

---

### 12. Ülke Talepleri Analizi (CBS Haritası) Modülü

**Karar Sorusu:** Ülke taleplerinin analizine göre CBS haritasında talep bazlı giriş yapmalı mıyız o ülkeye yapmamalı mıyız?

**Kritik İlişki:** `ULKELER ↔ FIYAT_TALEP_SEZONLUK ↔ LOJISTIK_MALIYETLERI`

**Veritabanı Aksiyonları:**
- **View:** `V_UlkeTalepAnalizi` - Ülke bazlı talep, lojistik maliyeti ve risk skorunu birleştirir
- **Stored Procedure:** `sp_UlkeGirisKarari(p_UlkeID)` - Giriş yapılması önerilen/önerilmeyen kararını verir

**Frontend Gereksinimleri:**
- Global Ülke Talep Analizi Dashboard
- Dünya Haritası (CBS) üzerinde:
  - Yeşil: Giriş Önerilen Ülkeler
  - Kırmızı: Giriş Önerilmeyen Ülkeler
  - Sarı: Dikkatli Değerlendirme Gereken Ülkeler
- Ülke seçildiğinde detaylı analiz paneli:
  - Talep hacmi
  - Lojistik maliyeti
  - Risk skoru
  - Önerilen karar ve gerekçesi

**API Endpoint:** `GET /api/ulke-giris-karari/:ulkeId`

---

## Teknik Gereksinimler

### Backend (Node.js)

**Bağımlılıklar:**
- `express` - Web framework
- `mysql2` - MySQL bağlantı kütüphanesi
- `dotenv` - Ortam değişkenleri yönetimi
- `cors` - Cross-origin resource sharing
- `body-parser` - Request body parsing
- `express-validator` - Veri doğrulama (opsiyonel)

**Dosya Yapısı:**
- `app.js` - Express uygulaması, middleware'ler, route tanımlamaları
- `db/connection.js` - MySQL connection pool yönetimi
- `models/*.js` - Veritabanı sorgu fonksiyonları
- `controllers/controllers.js` - İş mantığı, API endpoint handler'ları
- `routers/routers.js` - Route tanımlamaları
- `middlewares/*.js` - Middleware fonksiyonları
- `utils/error.js` - Hata yönetimi middleware
- `utils/helpers.js` - Yardımcı fonksiyonlar

### Frontend

**Teknolojiler:**
- Vanilla JavaScript (veya Chart.js, D3.js gibi kütüphaneler)
- HTML5
- CSS3 (Modern, responsive tasarım)

**Görselleştirme Kütüphaneleri:**
- Chart.js veya D3.js - Grafikler için
- Leaflet.js veya Google Maps API - Harita görselleştirmeleri için
- Bootstrap veya Tailwind CSS - UI framework (opsiyonel)

### Veritabanı (MySQL)

**Gereksinimler:**
- Connection pooling
- View'lar ve Stored Procedure'lar
- Transaction yönetimi (gerekirse)

---

## Yapılacaklar Listesi (Implementation Steps)

### Faz 1: Proje Kurulumu ve Temel Yapı (1-2 Hafta)

- [ ] Proje klasör yapısını oluştur
- [ ] `package.json` dosyasını oluştur ve bağımlılıkları ekle
- [ ] `.env` dosyasını oluştur (DB bağlantı bilgileri için)
- [ ] `.gitignore` dosyasını oluştur
- [ ] `db/connection.js` - MySQL bağlantı yönetimini kur
- [ ] `app.js` - Express uygulamasını temel olarak kur
- [ ] `routers/routers.js` - Temel route yapısını oluştur
- [ ] `utils/error.js` - Hata yönetimi middleware'ini yaz
- [ ] `utils/helpers.js` - Temel yardımcı fonksiyonları yaz
- [ ] `middlewares/validation.js` - Veri doğrulama middleware'ini yaz
- [ ] Veritabanı şemasını kontrol et ve bağlantıları test et

### Faz 2: Veritabanı Katmanı (2-3 Hafta)

- [ ] Tüm View'ları oluştur (`sql/views.sql`):
  - [ ] `V_MevcutMaliyetKurEtkisi`
  - [ ] `V_TalepYoğunlukHaritası`
  - [ ] `V_UrunBazliVergiMaliyeti`
  - [ ] `V_SabitlemeKarlilik`
  - [ ] `V_SertifikaMaliyetDagilimi`
  - [ ] `V_UlkeBazliLojistikSecenekleri`
  - [ ] `V_MekansalTalep`
  - [ ] `V_UlkeTalepAnalizi`

- [ ] Tüm Stored Procedure'ları oluştur (`sql/stored_procedures.sql`):
  - [ ] `sp_HedgeSimulasyonu`
  - [ ] `sp_OptimalFiyatHesapla`
  - [ ] `sp_VergiSimulasyonVerisi`
  - [ ] `sp_PazarRiskSkoruHesapla`
  - [ ] `sp_KapasiteIhtiyaci`
  - [ ] `sp_OptimalUrunFormuOranı`
  - [ ] `sp_OptimalDepolamaSuresi`
  - [ ] `sp_OptimalLojistikKiyaslama`
  - [ ] `sp_UlkeGirisKarari`

- [ ] Model dosyalarını oluştur (`models/`):
  - [ ] `KurModel.js`
  - [ ] `FiyatModel.js`
  - [ ] `VergiModel.js`
  - [ ] `PazarModel.js`
  - [ ] `LojistikModel.js`
  - [ ] `TalepModel.js`
  - [ ] `KapasiteModel.js`
  - [ ] `SertifikaModel.js`
  - [ ] `DepolamaModel.js`
  - [ ] `models/index.js` - Model export'ları

### Faz 3: Backend API Geliştirme (3-4 Hafta)

- [ ] `controllers/controllers.js` - Tüm controller fonksiyonlarını yaz:
  - [ ] `kurSimulasyonController`
  - [ ] `fiyatOptimizasyonController`
  - [ ] `vergiSimulasyonController`
  - [ ] `pazarRiskController`
  - [ ] `sozlesmeFinansmanController`
  - [ ] `kapasiteIhtiyacController`
  - [ ] `sertifikaROIController`
  - [ ] `urunFormuOptimizasyonController`
  - [ ] `depolamaOptimizasyonController`
  - [ ] `lojistikKiyaslamaController`
  - [ ] `mekansalTalepController`
  - [ ] `ulkeGirisKarariController`

- [ ] `routers/routers.js` - Tüm route'ları tanımla:
  - [ ] `/api/kur-simulasyon`
  - [ ] `/api/fiyat-optimizasyon/:ilId`
  - [ ] `/api/vergi-simulasyon`
  - [ ] `/api/pazar-risk/:ulkeId`
  - [ ] `/api/sozlesme-finansman/:sozlesmeId`
  - [ ] `/api/kapasite-ihtiyac/:tarih`
  - [ ] `/api/sertifika-roi/:sertifikaId`
  - [ ] `/api/urun-formu-optimizasyon`
  - [ ] `/api/depolama-optimizasyon/:urunTipId`
  - [ ] `/api/lojistik-kiyaslama`
  - [ ] `/api/mekansal-talep`
  - [ ] `/api/ulke-giris-karari/:ulkeId`

- [ ] API endpoint'lerini test et (Postman veya benzeri araçlarla)

### Faz 4: Frontend Geliştirme (4-5 Hafta)

- [ ] `views/index.html` - Ana dashboard sayfasını oluştur
- [ ] `views/css/style.css` - Responsive, modern CSS tasarımı
- [ ] `views/js/dashboard.js` - Dashboard JavaScript mantığı
- [ ] Her modül için frontend bileşenlerini oluştur:
  - [ ] **Modül 1:** Kur Riski Yönetimi - Slider, çizgi grafik
  - [ ] **Modül 2:** Fiyatlandırma - Türkiye haritası, heatmap
  - [ ] **Modül 3:** Vergi Optimizasyonu - Dropdown, input, çubuk grafik
  - [ ] **Modül 4:** Pazar Risk - Bubble chart
  - [ ] **Modül 5:** Sözleşme Finansman - Gauge grafik
  - [ ] **Modül 6:** Kapasite - Metrik kartları, zaman serisi
  - [ ] **Modül 7:** Sertifikasyon - Karşılaştırmalı çubuk grafik
  - [ ] **Modül 8:** Ürün Formu - Slider'lar, denge grafiği
  - [ ] **Modül 9:** Depolama - Çizgi grafik, optimal nokta
  - [ ] **Modül 10:** Lojistik - Radar grafik, dropdown'lar
  - [ ] **Modül 11:** İl Bazlı Talep - Clustered map
  - [ ] **Modül 12:** Ülke Talepleri - Dünya haritası, renk kodlu

- [ ] AJAX çağrılarını implement et
- [ ] Hata yönetimi ve loading state'lerini ekle
- [ ] Responsive tasarım testleri

### Faz 5: Entegrasyon ve Test (2-3 Hafta)

- [ ] Backend-Frontend entegrasyonunu test et
- [ ] Tüm modülleri end-to-end test et
- [ ] Veritabanı bağlantılarını kontrol et
- [ ] View ve Stored Procedure'ları doğrula
- [ ] Hata senaryolarını test et
- [ ] Performans optimizasyonu (gerekirse)
- [ ] Cross-browser testleri

### Faz 6: Dokümantasyon ve Finalizasyon (1 Hafta)

- [ ] README.md dosyası oluştur
- [ ] API dokümantasyonu hazırla
- [ ] Kullanım kılavuzu hazırla
- [ ] Proje sunum hazırlığı
- [ ] Kod temizliği ve yorum satırları

---

## Veritabanı Yükleme Talimatları

### Yöntem 1: MySQL Komut Satırı ile

```bash
# MySQL'e bağlan
mysql -u root -p

# Veritabanı oluştur (eğer yoksa)
CREATE DATABASE kds_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

# Veritabanını seç
USE kds_db;

# SQL dosyasını yükle
SOURCE /path/to/your/schema.sql;
SOURCE /path/to/your/views.sql;
SOURCE /path/to/your/stored_procedures.sql;
```

### Yöntem 2: MySQL Workbench ile

1. MySQL Workbench'i aç
2. Server'a bağlan
3. File → Open SQL Script → `schema.sql` dosyasını seç
4. Execute butonuna tıkla
5. Aynı işlemi `views.sql` ve `stored_procedures.sql` için tekrarla

### Yöntem 3: phpMyAdmin ile

1. phpMyAdmin'i aç
2. Yeni veritabanı oluştur: `kds_db`
3. Import sekmesine git
4. SQL dosyasını seç ve yükle
5. Her dosya için tekrarla

### Yöntem 4: Node.js Script ile (Önerilen)

Projeye `sql/load-database.js` script'i eklenecek ve bu script ile veritabanı yüklenecek.

---

## Notlar

- Proje okul projesi olduğu için klasik Node.js yapısı kullanılacak
- Power BI modelinden ilham alınacak ancak OLAP olmayan dinamik özellikler eklenecek
- Tüm kararlar 6-12 aylık taktiksel kararlar için tasarlanmıştır
- Dashboard'lar interaktif ve what-if analizi yapabilmelidir
- Veritabanı bağlantıları kurulduktan sonra kontrol edilecektir

---

## Sonraki Adımlar

1. ✅ PRD.md dosyası oluşturuldu
2. ⏳ Proje yapısı oluşturulacak
3. ⏳ Veritabanı bağlantıları kurulacak ve test edilecek
4. ⏳ Modüller sırayla geliştirilecek


