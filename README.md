# Karar Destek Sistemi (KDS)

Node.js (Express) ve MySQL ile gelistirilmis karar destek web uygulamasi.

## Proje Aciklamasi

Bu proje, cilek ihracati yapan bir firmanin ihracat kararlarini desteklemek icin gelistirilmistir.
Sistem; kur riski, fiyatlandirma, vergi, pazar onceliklendirme, sozlesmeler,
uretim kapasitesi, sertifikasyon, urun formu, depolama, lojistik, sezon takvimi
modullerini ve bir dashboard ekranini icerir.

## Senaryo

Firma, 6-12 aylik zaman araliginda taktik kararlarini degerlendirmek istemektedir.
Sistem, farkli senaryolari simule etmeye ve sonuclari karsilastirmaya yardimci olur.

## Teknoloji Yigini

- Backend: Node.js, Express
- Database: MySQL
- Frontend: HTML/CSS/JS (served from `views/`)

## Kurulum

### 1) Bagimliliklari yukle

```bash
npm install
```

### 2) Ortam degiskenlerini ayarla

`.env.example` dosyasindan `.env` olustur ve DB bilgilerini gir.

```bash
copy .env.example .env
```

### 3) Sunucuyu baslat

```bash
npm start
```

Sunucu su adreste calisir:

- http://localhost:3000

## Klasor Yapisi (MVC)

```text
canhoca/
|-- app.js
|-- controllers/
|-- routers/
|-- services/
|-- models/
|-- db/
|-- utils/
|-- views/
|-- public/
```

## API Endpoint Listesi

Base prefix: `/api`

### Health

- GET `/health`
- GET `/db/test`

### REST CRUD (eklendi)

Uretim Alanlari:

- GET `/uretim-alanlari`
- GET `/uretim-alanlari/:id`
- POST `/uretim-alanlari`
- PUT `/uretim-alanlari/:id`
- DELETE `/uretim-alanlari/:id`

Tedarikci Sozlesmeleri:

- GET `/tedarikci-sozlesmeleri`
- GET `/tedarikci-sozlesmeleri/:id`
- POST `/tedarikci-sozlesmeleri`
- PUT `/tedarikci-sozlesmeleri/:id`
- DELETE `/tedarikci-sozlesmeleri/:id`

### Mevcut Modul Endpoint'leri (secili)

- GET `/kur/canli`
- POST `/kur/simulasyon`
- GET `/kur-riski/dashboard`

- GET `/fiyat/talep-harita`
- GET `/fiyat/optimizasyon/:ilId`

- GET `/vergi/tipleri`
- GET `/vergi/mevcut-oranlar`
- POST `/vergi/simulasyon`

- GET `/pazar/onceliklendirme`
- GET `/pazar/detay/:ulkeId`

- GET `/sozlesme/liste`
- GET `/sozlesme/finansman/:sozlesmeId`
- GET `/sozlesme/mevsimsel/:sozlesmeId`

Daha fazla endpoint `routers/routers.js` icinde bulunur.

## ER Diagram

ER diyagram kaynagi Mermaid olarak verilmistir:

- `docs/er_diagram.mmd`

PNG/PDF olarak cikti almak icin:

- Open https://mermaid.live
- Dosya icerigini yapistir
- PNG veya PDF olarak export et

