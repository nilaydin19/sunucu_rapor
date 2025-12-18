/**
 * Türkiye İhracat Takvimi JavaScript
 * Mısır → Türkiye aylık sevkiyat planlaması
 */

let turkiyeSevkiyatChart = null;
let yillikTalepChart = null;
let seciliAy = new Date().getMonth() + 1;
let aylikVeriler = [];

const ayIsimleri = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
                    'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

// Sayfa yüklendiğinde
document.addEventListener('DOMContentLoaded', () => {
    kpiYukle();
    aylikVeriYukle();
});

/**
 * KPI verilerini yükle - Türkiye odaklı
 */
async function kpiYukle() {
    try {
        const response = await fetch('/api/sezon-takvimi/kpi');
        const result = await response.json();
        
        if (result.success) {
            const data = result.data;
            
            // Türkiye Talebi
            document.getElementById('kpi-turkiye-talep').textContent = 
                Math.round(data.turkiyeTalep).toLocaleString('tr-TR') + ' Ton';
            
            // Kapasite
            document.getElementById('kpi-kapasite').textContent = 
                Math.round(data.toplamKapasite).toLocaleString('tr-TR') + ' Ton';
            
            // Sezon
            document.getElementById('kpi-sezon').textContent = data.simdikiSezon;
            
            // Lojistik maliyet
            document.getElementById('kpi-lojistik').textContent = 
                '$' + Math.round(data.turkiyeLojistik) + '/ton';
        }
    } catch (error) {
        console.error('KPI yükleme hatası:', error);
        // Varsayılan değerler
        document.getElementById('kpi-turkiye-talep').textContent = '240 Ton';
        document.getElementById('kpi-kapasite').textContent = '2,200 Ton';
        document.getElementById('kpi-sezon').textContent = 'Kış';
        document.getElementById('kpi-lojistik').textContent = '$45/ton';
    }
}

/**
 * Aylık verileri yükle
 */
async function aylikVeriYukle() {
    try {
        const response = await fetch('/api/sezon-takvimi/aylik');
        const result = await response.json();
        
        if (result.success) {
            aylikVeriler = result.data.aylikDagilim;
            ayGridOlustur();
            yillikGrafikOlustur();
            aySecildi(seciliAy);
        }
    } catch (error) {
        console.error('Aylık veri yükleme hatası:', error);
    }
}

/**
 * Ay seçim grid'ini oluştur
 */
function ayGridOlustur() {
    const grid = document.getElementById('ay-grid');
    grid.innerHTML = '';
    
    aylikVeriler.forEach(ay => {
        const sezonClass = getSezonClass(ay.ay);
        const isSecili = ay.ay === seciliAy ? 'secili' : '';
        
        const card = document.createElement('div');
        card.className = `ay-card ${sezonClass} ${isSecili}`;
        card.innerHTML = `
            <div class="ay-adi">${ay.ayAdi.substring(0, 3)}</div>
            <div class="ay-oran">%${ay.talepOrani}</div>
        `;
        card.onclick = () => aySecildi(ay.ay);
        grid.appendChild(card);
    });
}

/**
 * Sezon sınıfını belirle
 */
function getSezonClass(ay) {
    if (ay >= 3 && ay <= 5) return 'ilkbahar';
    if (ay >= 6 && ay <= 8) return 'yaz';
    if (ay >= 9 && ay <= 11) return 'sonbahar';
    return 'kis';
}

/**
 * Ay seçildiğinde - Türkiye odaklı
 */
async function aySecildi(ay) {
    seciliAy = ay;
    
    // Grid'deki seçimi güncelle
    document.querySelectorAll('.ay-card').forEach((card, idx) => {
        card.classList.toggle('secili', idx + 1 === ay);
    });
    
    // Sezon ve talep hesapla
    const ayVerisi = aylikVeriler.find(v => v.ay === ay);
    const talepOrani = ayVerisi ? parseFloat(ayVerisi.talepOrani) : 8.33;
    const yillikTurkiyeTalebi = 240; // Ton
    const aylikTalep = Math.round(yillikTurkiyeTalebi * talepOrani / 100);
    
    // Sezon belirle
    let sezon = '', sezonAciklama = '', urunTipi = '';
    if (ay >= 3 && ay <= 5) {
        sezon = 'İlkbahar';
        sezonAciklama = 'Hasat sezonu başlangıcı. Taze ürün ihracatına odaklanın.';
        urunTipi = 'TAZE';
    } else if (ay >= 6 && ay <= 8) {
        sezon = 'Yaz (Pik Sezon)';
        sezonAciklama = 'Pik sezon! Maksimum sevkiyat yapın. Lojistik kapasitesini artırın.';
        urunTipi = 'TAZE';
    } else if (ay >= 9 && ay <= 11) {
        sezon = 'Sonbahar';
        sezonAciklama = 'Hasat sonu. Depolama ve dondurulmuş ürün oranını artırın.';
        urunTipi = 'KARMA';
    } else {
        sezon = 'Kış (Düşük Sezon)';
        sezonAciklama = 'Düşük sezon. Stoktan satış ve dondurulmuş ürün önerilir.';
        urunTipi = 'DONDURULMUŞ';
    }
    
    // Başlık güncelle
    document.getElementById('detay-baslik').textContent = `📊 ${ayIsimleri[ay-1]} - ${sezon}`;
    document.getElementById('detay-sezon').textContent = sezonAciklama;
    
    // Sevkiyat grafiği güncelle
    turkiyeSevkiyatGrafikOlustur(ay, aylikTalep);
    
    // Detay kartını doldur
    sevkiyatDetayDoldur(ay, aylikTalep, sezon, urunTipi);
    
    // Karar özeti güncelle
    kararOzetiOlustur(ay, aylikTalep, sezon, urunTipi, sezonAciklama);
}

/**
 * Türkiye sevkiyat grafiği
 */
function turkiyeSevkiyatGrafikOlustur(seciliAy, aylikTalep) {
    const ctx = document.getElementById('turkiye-sevkiyat-chart').getContext('2d');
    
    if (turkiyeSevkiyatChart) {
        turkiyeSevkiyatChart.destroy();
    }
    
    // Önceki, şu anki ve sonraki 3 ay
    const aylar = [];
    const talepler = [];
    const renkler = [];
    
    for (let i = -2; i <= 3; i++) {
        let ay = seciliAy + i;
        if (ay < 1) ay += 12;
        if (ay > 12) ay -= 12;
        
        aylar.push(ayIsimleri[ay-1].substring(0, 3));
        
        const ayVerisi = aylikVeriler.find(v => v.ay === ay);
        const oran = ayVerisi ? parseFloat(ayVerisi.talepOrani) : 8.33;
        const talep = Math.round(240 * oran / 100);
        talepler.push(talep);
        
        if (ay === seciliAy) {
            renkler.push('rgba(0, 255, 136, 0.9)');
        } else {
            renkler.push('rgba(78, 205, 196, 0.5)');
        }
    }
    
    turkiyeSevkiyatChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: aylar,
            datasets: [{
                label: 'Sevkiyat (Ton)',
                data: talepler,
                backgroundColor: renkler,
                borderRadius: 8,
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: ctx => ctx.parsed.y + ' Ton'
                    }
                }
            },
            scales: {
                x: {
                    ticks: { color: 'rgba(255, 255, 255, 0.7)' },
                    grid: { display: false }
                },
                y: {
                    ticks: { 
                        color: 'rgba(255, 255, 255, 0.7)',
                        callback: v => v + ' T'
                    },
                    grid: { color: 'rgba(255, 255, 255, 0.05)' }
                }
            }
        }
    });
}

/**
 * Sevkiyat detay kartını doldur
 */
function sevkiyatDetayDoldur(ay, aylikTalep, sezon, urunTipi) {
    const container = document.getElementById('sevkiyat-detay');
    
    // Taşıma süresi ve maliyet
    const lojistikMaliyet = 45; // USD/ton
    const tasimaSuresi = 4; // gün (deniz)
    const toplamMaliyet = aylikTalep * lojistikMaliyet;
    
    container.innerHTML = `
        <div class="detay-item">
            <span class="label">📦 Önerilen Sevkiyat</span>
            <span class="value success">${aylikTalep} Ton</span>
        </div>
        <div class="detay-item">
            <span class="label">🍓 Ürün Tipi</span>
            <span class="value">${urunTipi}</span>
        </div>
        <div class="detay-item">
            <span class="label">🚢 Taşıma Yöntemi</span>
            <span class="value">DENİZ (${tasimaSuresi} gün)</span>
        </div>
        <div class="detay-item">
            <span class="label">💰 Lojistik Maliyet</span>
            <span class="value warning">$${toplamMaliyet.toLocaleString('tr-TR')}</span>
        </div>
        <div class="detay-item">
            <span class="label">📅 Sezon</span>
            <span class="value">${sezon}</span>
        </div>
    `;
}

/**
 * Yıllık talep grafiği
 */
function yillikGrafikOlustur() {
    const ctx = document.getElementById('yillik-talep-chart').getContext('2d');
    
    if (yillikTalepChart) {
        yillikTalepChart.destroy();
    }
    
    const aylar = aylikVeriler.map(v => v.ayAdi.substring(0, 3));
    const talepler = aylikVeriler.map(v => Math.round(240 * parseFloat(v.talepOrani) / 100));
    
    // Sezon renkleri
    const renkler = aylikVeriler.map(v => {
        const ay = v.ay;
        if (ay >= 6 && ay <= 8) return 'rgba(0, 255, 136, 0.8)'; // Yaz - yeşil
        if ((ay >= 3 && ay <= 5) || (ay >= 9 && ay <= 11)) return 'rgba(255, 204, 0, 0.7)'; // Orta - sarı
        return 'rgba(100, 150, 200, 0.5)'; // Kış - mavi
    });
    
    yillikTalepChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: aylar,
            datasets: [{
                label: 'Türkiye Sevkiyat (Ton)',
                data: talepler,
                backgroundColor: renkler,
                borderRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                x: {
                    ticks: { color: 'rgba(255, 255, 255, 0.7)' },
                    grid: { display: false }
                },
                y: {
                    ticks: { 
                        color: 'rgba(255, 255, 255, 0.7)',
                        callback: v => v + ' Ton'
                    },
                    grid: { color: 'rgba(255, 255, 255, 0.05)' }
                }
            }
        }
    });
}

/**
 * Karar özeti oluştur - Türkiye odaklı
 */
function kararOzetiOlustur(ay, aylikTalep, sezon, urunTipi, sezonAciklama) {
    const icerik = document.getElementById('karar-ozeti-icerik');
    
    const lojistikMaliyet = 45;
    const toplamMaliyet = aylikTalep * lojistikMaliyet;
    
    // Sezon bazlı özel öneriler
    let ozelOneri = '';
    if (sezon.includes('Yaz')) {
        ozelOneri = `
            <li>☀️ <span class="success">Pik sezon!</span> Maksimum kapasite kullanımı</li>
            <li>🚢 Lojistik şirketiyle kapasite artışı görüşün</li>
            <li>🍓 Taze ürün kalitesine odaklanın</li>
        `;
    } else if (sezon.includes('Kış')) {
        ozelOneri = `
            <li>❄️ <span class="warning">Düşük sezon</span> - Stok yönetimi kritik</li>
            <li>🧊 Dondurulmuş ürün oranını artırın</li>
            <li>💰 Maliyet optimizasyonu yapın</li>
        `;
    } else if (sezon.includes('İlkbahar')) {
        ozelOneri = `
            <li>🌱 <span class="success">Hasat başlangıcı</span> - Taze ürün sezonu</li>
            <li>📦 Stok seviyelerini hazırlayın</li>
            <li>🤝 Müşterilerle sözleşme yenileyin</li>
        `;
    } else {
        ozelOneri = `
            <li>🍂 Hasat sonu - Geçiş dönemi</li>
            <li>🧊 Dondurulmuş ürüne geçişi planlayın</li>
            <li>📊 Yıllık performansı değerlendirin</li>
        `;
    }
    
    icerik.innerHTML = `
        <p><strong>📅 ${ayIsimleri[ay-1]} Ayı - Türkiye İhracat Planı:</strong></p>
        
        <div class="oneri-kutusu">
            <p><strong>${sezonAciklama}</strong></p>
        </div>
        
        <p><strong>🇹🇷 Türkiye Sevkiyat Özeti:</strong></p>
        <ul>
            <li>Önerilen Sevkiyat: <span class="success">${aylikTalep} Ton</span></li>
            <li>Ürün Tipi: <span class="highlight">${urunTipi}</span></li>
            <li>Taşıma: Mısır → Türkiye (DENİZ - 4 gün)</li>
            <li>Toplam Lojistik Maliyet: <span class="warning">$${toplamMaliyet.toLocaleString('tr-TR')}</span></li>
        </ul>
        
        <p><strong>💡 Sezon Önerileri:</strong></p>
        <ul>
            ${ozelOneri}
        </ul>
        
        <p><strong>🎯 Aksiyon:</strong></p>
        <p>
            ${ayIsimleri[ay-1]} ayında Türkiye'ye <span class="success">${aylikTalep} ton</span> 
            <span class="highlight">${urunTipi.toLowerCase()}</span> çilek sevkiyatı planlanmalıdır.
            Deniz yolu ile 4 günde teslim edilecektir.
        </p>
    `;
}
