# Karar Destek Sistemi (KDS)

Işıklılar Firması İhracat Müdürü için geliştirilmiş karar destek sistemi.

## Proje Hakkında

Bu proje, Mısır'dan çilek ihracatı yapan Işıklılar firması için 6-12 aylık taktiksel kararları desteklemek amacıyla geliştirilmiştir.

## Teknolojiler

- **Backend:** Node.js, Express.js
- **Veritabanı:** MySQL
- **Frontend:** HTML, CSS, JavaScript
- **Görselleştirme:** Chart.js, Leaflet.js (haritalar için)

## Kurulum

### 1. Bağımlılıkları Yükle

```bash
npm install
```

### 2. Ortam Değişkenlerini Ayarla

`.env.example` dosyasını kopyalayıp `.env` olarak kaydedin ve veritabanı bilgilerinizi girin:

```bash
cp .env.example .env
```

### 3. Veritabanını Yükle

Veritabanı yükleme yöntemleri için `VERITABANI_YUKLEME.md` dosyasına bakın.

### 4. Uygulamayı Başlat

```bash
# Development mode (nodemon ile)
npm run dev

# Production mode
npm start
```

Uygulama `http://localhost:3000` adresinde çalışacaktır.

## Proje Yapısı

```
kds/
├── app.js                 # Ana uygulama dosyası
├── db/                    # Veritabanı bağlantıları
├── models/                # Veritabanı modelleri
├── controllers/           # İş mantığı kontrolcüleri
├── routers/               # Route tanımlamaları
├── middlewares/           # Middleware fonksiyonları
├── utils/                 # Yardımcı fonksiyonlar
├── views/                 # Frontend dosyaları
├── public/                # Statik dosyalar
└── sql/                   # SQL scriptleri
```

## API Endpoints

Detaylı API dokümantasyonu için `PRD.md` dosyasına bakın.

## Lisans

Bu proje okul projesi olarak geliştirilmiştir.


