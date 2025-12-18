/**
 * Fiyatlandırma Stratejisi JavaScript
 */

let fiyatChart = null;
let talepTrendChart = null;
let ilVerileri = [];
let harita = null;
let haritaMarkers = [];
// Mevcut filtreler
let aktifMevsim = '';
let aktifAy = '';

/**
 * Harita verilerini yükle
 */
async function haritaYukle() {
    const wrapper = document.getElementById('harita-wrapper');
    
    if (!wrapper) {
        console.error('harita-wrapper elementi bulunamadı!');
        return;
    }
    
    try {
        // Loading göster
        const loadingDiv = wrapper.querySelector('.harita-loading');
        if (loadingDiv) {
            loadingDiv.style.display = 'block';
        } else {
            wrapper.innerHTML = `
                <div class="harita-loading" style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); z-index: 1000; background: white; padding: 20px; border-radius: 10px; box-shadow: 0 4px 12px rgba(0,0,0,0.15);">
                    <div class="loading-spinner"></div>
                    <p>Harita verileri yükleniyor...</p>
                </div>
            `;
        }
        
        // Filtre parametrelerini hazırla
        const params = new URLSearchParams();
        if (aktifMevsim) params.append('mevsim', aktifMevsim);
        if (aktifAy) params.append('ay', aktifAy);
        
        const url = '/api/fiyat/talep-harita' + (params.toString() ? '?' + params.toString() : '');
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        const result = await response.json();
        
        console.log('API yanıtı:', result);
        
        if (result.success && result.data && result.data.length > 0) {
            ilVerileri = result.data;
            console.log('İl verileri alındı:', ilVerileri.length, 'adet');
            console.log('Filtre bilgisi:', result.filtre);
            
            // Filtre bilgisini güncelle
            const filtreBilgi = document.getElementById('filtre-bilgi');
            if (filtreBilgi && result.filtre) {
                let bilgi = '<strong>Mevcut:</strong> ';
                if (result.filtre.mevsim || result.filtre.ay) {
                    bilgi += result.filtre.aciklama;
                } else {
                    bilgi += 'Tüm ayların ortalaması';
                }
                filtreBilgi.innerHTML = bilgi;
            }
            
            // Harita oluşturmayı biraz geciktir (DOM'un hazır olması için)
            setTimeout(() => {
                haritaOlustur();
            }, 100);
        } else {
            console.error('Harita verisi alınamadı:', result);
            wrapper.innerHTML = 
                '<div style="text-align: center; padding: 40px; color: #718096;">Harita verisi yüklenemedi: ' + (result.message || 'Veri bulunamadı') + '</div>';
        }
    } catch (error) {
        console.error('Harita yükleme hatası:', error);
        wrapper.innerHTML = 
            '<div style="text-align: center; padding: 40px; color: #e53e3e;">Bağlantı hatası: ' + error.message + '<br><button onclick="haritaYukle()" style="margin-top: 20px; padding: 10px 20px; background: #667eea; color: white; border: none; border-radius: 8px; cursor: pointer;">Tekrar Dene</button></div>';
    }
}

// Sayfa yüklendiğinde
document.addEventListener('DOMContentLoaded', () => {
    console.log('Sayfa yüklendi, harita yükleniyor...');
    haritaYukle();
});

/**
 * Harita oluştur (Leaflet ile interaktif harita)
 */
function haritaOlustur() {
    const haritaDiv = document.getElementById('turkiye-haritasi');
    const loadingDiv = document.querySelector('.harita-loading');
    
    if (!haritaDiv) {
        console.error('turkiye-haritasi elementi bulunamadı!');
        console.error('Mevcut elementler:', document.querySelectorAll('[id*="harita"]'));
        // Alternatif olarak harita-wrapper içine harita div'i oluştur
        const wrapper = document.getElementById('harita-wrapper');
        if (wrapper) {
            const newDiv = document.createElement('div');
            newDiv.id = 'turkiye-haritasi';
            newDiv.style.width = '100%';
            newDiv.style.height = '100%';
            newDiv.style.borderRadius = '16px';
            newDiv.style.overflow = 'hidden';
            newDiv.style.position = 'absolute';
            newDiv.style.top = '0';
            newDiv.style.left = '0';
            wrapper.appendChild(newDiv);
            console.log('turkiye-haritasi elementi oluşturuldu');
            // Tekrar dene
            setTimeout(() => haritaOlustur(), 50);
            return;
        }
        return;
    }
    
    if (!ilVerileri || ilVerileri.length === 0) {
        console.error('İl verileri boş!');
        if (loadingDiv) loadingDiv.style.display = 'none';
        haritaDiv.innerHTML = '<div style="text-align: center; padding: 40px; color: #718096;">İl verisi bulunamadı</div>';
        return;
    }
    
    console.log('İl verileri:', ilVerileri.length, 'adet');
    
    // Loading'i gizle
    if (loadingDiv) {
        loadingDiv.style.display = 'none';
    }
    
    // Haritayı oluştur (Türkiye merkez)
    if (harita) {
        harita.remove();
    }
    
    harita = L.map('turkiye-haritasi').setView([39.0, 35.0], 6);
    
    // OpenStreetMap tile layer ekle
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 18
    }).addTo(harita);
    
    // Önceki marker'ları temizle
    haritaMarkers.forEach(marker => harita.removeLayer(marker));
    haritaMarkers = [];
    
    // Her il için marker ekle
    ilVerileri.forEach(il => {
        const talepYogunlugu = il.TalepYogunlugu || 'DÜŞÜK';
        const talepSkoru = parseFloat(il.TalepSkoru) || 0;
        const ilAdi = il.IlAdi || 'Bilinmeyen';
        const ilId = il.IlID || 0;
        // Mevsimsel view'da Talep_Ton, normal view'da OrtalamaTalep_Ton
        const ortalamaTalep = parseFloat(il.OrtalamaTalep_Ton || il.Talep_Ton) || 0;
        const mevsim = il.Mevsim || '';
        const ay = il.Ay || '';
        
        // Koordinatları al
        let lat, lon;
        if (il.CografiKonum) {
            if (typeof il.CografiKonum === 'object') {
                // Object formatı: {x: lon, y: lat}
                lon = parseFloat(il.CografiKonum.x) || parseFloat(il.CografiKonum.lon) || 0;
                lat = parseFloat(il.CografiKonum.y) || parseFloat(il.CografiKonum.lat) || 0;
            } else if (typeof il.CografiKonum === 'string') {
                // String formatı: "lat,lon" veya "lon,lat"
                const coords = il.CografiKonum.split(',');
                if (coords.length === 2) {
                    lat = parseFloat(coords[0]);
                    lon = parseFloat(coords[1]);
                }
            }
        }
        
        // Koordinat yoksa atla
        if (!lat || !lon || isNaN(lat) || isNaN(lon)) {
            console.warn(`${ilAdi} için koordinat bulunamadı`);
            return;
        }
        
        // Talep yoğunluğuna göre renk belirle
        let markerColor = '#68d391'; // Düşük - Yeşil
        if (talepYogunlugu === 'YÜKSEK') {
            markerColor = '#e53e3e'; // Yüksek - Kırmızı
        } else if (talepYogunlugu === 'ORTA') {
            markerColor = '#f6ad55'; // Orta - Turuncu
        }
        
        // Marker boyutunu talep skoruna göre ayarla
        const markerRadius = Math.max(8, Math.min(20, (talepSkoru / 5)));
        
        // Özel icon oluştur
        const customIcon = L.divIcon({
            className: 'custom-marker',
            html: `<div style="
                width: ${markerRadius}px;
                height: ${markerRadius}px;
                background-color: ${markerColor};
                border: 2px solid white;
                border-radius: 50%;
                box-shadow: 0 2px 8px rgba(0,0,0,0.3);
                cursor: pointer;
            "></div>`,
            iconSize: [markerRadius, markerRadius],
            iconAnchor: [markerRadius / 2, markerRadius / 2]
        });
        
        // Marker oluştur
        const marker = L.marker([lat, lon], { icon: customIcon }).addTo(harita);
        
        // Popup içeriği
        let popupContent = `
            <div style="min-width: 200px; font-family: 'Source Sans Pro', sans-serif;">
                <h3 style="margin: 0 0 10px 0; color: #1a202c; font-size: 18px; font-weight: 600;">${ilAdi}</h3>
                ${mevsim ? `<div style="margin: 5px 0; padding: 4px 8px; background: #edf2f7; border-radius: 4px; font-size: 12px;">
                    <strong>Mevsim:</strong> ${mevsim}${ay ? ` (Ay: ${ay})` : ''}
                </div>` : ''}
                <div style="margin: 5px 0;">
                    <strong>Talep Yoğunluğu:</strong> 
                    <span style="color: ${markerColor}; font-weight: 600;">${talepYogunlugu}</span>
                </div>
                <div style="margin: 5px 0;">
                    <strong>Talep Skoru:</strong> ${talepSkoru.toFixed(0)}/100
                </div>
                <div style="margin: 5px 0;">
                    <strong>Ortalama Talep:</strong> ${ortalamaTalep.toFixed(1)} Ton
                </div>
                <button onclick="ilSecildi(${ilId}, '${ilAdi.replace(/'/g, "\\'")}'); harita.closePopup();" 
                        style="margin-top: 10px; padding: 8px 16px; background: #667eea; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 14px; width: 100%;">
                    Fiyat Analizi Yap
                </button>
            </div>
        `;
        
        marker.bindPopup(popupContent);
        
        // Marker'a tıklama eventi
        marker.on('click', () => {
            ilSecildi(ilId, ilAdi);
        });
        
        haritaMarkers.push(marker);
    });
    
    console.log('Harita oluşturuldu:', haritaMarkers.length, 'il marker\'ı eklendi');
}

/**
 * İl seçildiğinde
 */
async function ilSecildi(ilId, ilAdi) {
    // Seçili il bilgisini kaydet
    seciliIlId = ilId;
    seciliIlAdi = ilAdi;
    
    try {
        // Mevcut filtreleri de gönder
        const params = new URLSearchParams();
        if (aktifMevsim) params.append('mevsim', aktifMevsim);
        if (aktifAy) params.append('ay', aktifAy);
        
        const url = `/api/fiyat/optimizasyon/${ilId}` + (params.toString() ? '?' + params.toString() : '');
        console.log('İl detay isteği:', url);
        const response = await fetch(url);
        const result = await response.json();
        
        console.log('İl detay yanıtı:', result);
        
        if (result.success) {
            ilDetayGoster(result.data, ilAdi);
        } else {
            alert('Fiyat optimizasyonu alınamadı: ' + result.message);
        }
    } catch (error) {
        console.error('İl detay hatası:', error);
        alert('Bağlantı hatası: ' + error.message);
    }
}

/**
 * İl detaylarını göster
 */
function ilDetayGoster(data, ilAdi) {
    console.log('ilDetayGoster çağrıldı:', data);
    
    const section = document.getElementById('il-detay-section');
    const baslik = document.getElementById('il-detay-baslik');
    const kartlar = document.getElementById('il-detay-kartlari');
    
    // Filtre bilgisini başlığa ekle
    let baslikMetni = ilAdi + ' - Fiyat Analizi';
    if (data.filtre) {
        if (data.filtre.mevsim) {
            baslikMetni += ` (${data.filtre.mevsim})`;
        }
        if (data.filtre.ay) {
            const ayIsimleri = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 
                                'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
            baslikMetni += ` - ${ayIsimleri[parseInt(data.filtre.ay) - 1] || data.filtre.ay}`;
        }
    }
    baslik.textContent = baslikMetni;
    
    // Sayısal değerleri güvenli şekilde parse et
    const talepSkoru = parseFloat(data.il.talepSkoru) || 0;
    const ortalamaTalep = parseFloat(data.il.ortalamaTalep) || 0;
    const onerilenFiyat = parseFloat(data.fiyatAnalizi.onerilenFiyat) || 0;
    const optimalFiyatMin = parseFloat(data.fiyatAnalizi.optimalFiyatMin) || 0;
    const optimalFiyatMax = parseFloat(data.fiyatAnalizi.optimalFiyatMax) || 0;
    
    // Filtre açıklaması
    let filtreAciklama = 'Tüm ayların ortalaması';
    if (data.filtre) {
        if (data.filtre.ay) {
            const ayIsimleri = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 
                                'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
            filtreAciklama = `${ayIsimleri[parseInt(data.filtre.ay) - 1] || data.filtre.ay} ayı`;
        } else if (data.filtre.mevsim) {
            filtreAciklama = `${data.filtre.mevsim} mevsimi`;
        }
    }
    
    // Kartları oluştur
    kartlar.innerHTML = `
        <div class="il-detay-kart">
            <div class="kart-label">Talep Yoğunluğu</div>
            <div class="kart-deger">${data.il.talepYogunlugu || 'Bilinmiyor'}</div>
            <div class="kart-meta">Talep Skoru: ${talepSkoru.toFixed(0)}/100</div>
        </div>
        
        <div class="il-detay-kart">
            <div class="kart-label">${data.filtre && data.filtre.ay ? 'Talep' : 'Ortalama Talep'}</div>
            <div class="kart-deger">${ortalamaTalep.toFixed(1)} Ton</div>
            <div class="kart-meta">${filtreAciklama}</div>
        </div>
        
        <div class="il-detay-kart">
            <div class="kart-label">Önerilen Fiyat</div>
            <div class="kart-deger" style="color: #667eea;">${onerilenFiyat.toFixed(2)} TL</div>
            <div class="kart-meta">Optimal fiyat aralığı içinde</div>
        </div>
        
        <div class="il-detay-kart">
            <div class="kart-label">Fiyat Aralığı</div>
            <div class="kart-deger" style="font-size: 24px;">
                ${optimalFiyatMin.toFixed(2)} - ${optimalFiyatMax.toFixed(2)} TL
            </div>
            <div class="kart-meta">Minimum - Maksimum</div>
        </div>
    `;
    
    // Grafikleri oluştur
    fiyatGrafikOlustur(data);
    talepTrendGrafikOlustur(data);
    
    // Karar özeti oluştur
    fiyatKararOzetiOlustur(data, ilAdi);
    
    // Section'ı göster
    section.style.display = 'block';
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/**
 * Fiyat grafiği oluştur
 */
function fiyatGrafikOlustur(data) {
    const ctx = document.getElementById('fiyat-grafik').getContext('2d');
    
    if (fiyatChart) {
        fiyatChart.destroy();
    }
    
    // Sayısal değerleri güvenli şekilde parse et
    const optimalFiyatMin = parseFloat(data.fiyatAnalizi.optimalFiyatMin) || 0;
    const onerilenFiyat = parseFloat(data.fiyatAnalizi.onerilenFiyat) || 0;
    const optimalFiyatMax = parseFloat(data.fiyatAnalizi.optimalFiyatMax) || 0;
    const ortalamaHalFiyat = parseFloat(data.il.ortalamaHalFiyat) || 0;
    
    fiyatChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Minimum Fiyat', 'Önerilen Fiyat', 'Maksimum Fiyat', 'Ortalama Hal Fiyatı'],
            datasets: [{
                label: 'Fiyat (TL)',
                data: [
                    optimalFiyatMin,
                    onerilenFiyat,
                    optimalFiyatMax,
                    ortalamaHalFiyat
                ],
                backgroundColor: [
                    'rgba(229, 62, 62, 0.8)',
                    'rgba(102, 126, 234, 0.8)',
                    'rgba(39, 174, 96, 0.8)',
                    'rgba(160, 174, 192, 0.8)'
                ],
                borderColor: [
                    'rgba(229, 62, 62, 1)',
                    'rgba(102, 126, 234, 1)',
                    'rgba(39, 174, 96, 1)',
                    'rgba(160, 174, 192, 1)'
                ],
                borderWidth: 2,
                borderRadius: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            animation: {
                duration: 1500,
                easing: 'easeInOutQuart'
            },
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    backgroundColor: 'rgba(0, 0, 0, 0.8)',
                    padding: 15,
                    titleFont: {
                        family: 'Source Sans Pro, sans-serif',
                        size: 14,
                        weight: '600'
                    },
                    bodyFont: {
                        family: 'Source Sans Pro, sans-serif',
                        size: 13
                    },
                    callbacks: {
                        label: function(context) {
                            return `Fiyat: ${context.parsed.y.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2})} TL`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: false,
                    grid: {
                        color: 'rgba(0, 0, 0, 0.05)'
                    },
                    ticks: {
                        font: {
                            family: 'Source Sans Pro, sans-serif',
                            size: 12
                        },
                        color: '#718096',
                        callback: function(value) {
                            return value.toLocaleString('tr-TR') + ' TL';
                        }
                    }
                },
                x: {
                    grid: {
                        display: false
                    },
                    ticks: {
                        font: {
                            family: 'Source Sans Pro, sans-serif',
                            size: 12,
                            weight: '500'
                        },
                        color: '#2d3748'
                    }
                }
            }
        }
    });
}

/**
 * Talep trendi grafiği oluştur (çizgi grafik)
 */
function talepTrendGrafikOlustur(data) {
    const ctx = document.getElementById('talep-trend-grafik');
    if (!ctx) {
        console.warn('talep-trend-grafik canvas bulunamadı');
        return;
    }
    
    if (talepTrendChart) {
        talepTrendChart.destroy();
    }
    
    // Talep trendi verileri
    let talepTrendi = data.talepTrendi || [];
    
    console.log('Talep trendi verileri (ham):', talepTrendi);
    console.log('Filtre:', data.filtre);
    
    // Filtreye göre verileri filtrele (frontend'de)
    if (data.filtre && talepTrendi.length > 0) {
        if (data.filtre.ay) {
            // Sadece seçilen ay
            const secilenAy = parseInt(data.filtre.ay);
            talepTrendi = talepTrendi.filter(v => parseInt(v.ay) === secilenAy);
        } else if (data.filtre.mevsim) {
            // Seçilen mevsimin ayları
            let mevsimAylari = [];
            if (data.filtre.mevsim === 'KIŞ') {
                mevsimAylari = [12, 1, 2];
            } else if (data.filtre.mevsim === 'İLKBAHAR') {
                mevsimAylari = [3, 4, 5];
            } else if (data.filtre.mevsim === 'YAZ') {
                mevsimAylari = [6, 7, 8];
            } else if (data.filtre.mevsim === 'SONBAHAR') {
                mevsimAylari = [9, 10, 11];
            }
            talepTrendi = talepTrendi.filter(v => mevsimAylari.includes(parseInt(v.ay)));
        }
    }
    
    console.log('Talep trendi verileri (filtrelenmiş):', talepTrendi);
    
    if (talepTrendi.length === 0) {
        const context = ctx.getContext('2d');
        context.clearRect(0, 0, ctx.width, ctx.height);
        // Mesaj göster
        context.font = '14px Source Sans Pro';
        context.fillStyle = '#718096';
        context.textAlign = 'center';
        context.fillText('Veri bulunamadı', ctx.width / 2, ctx.height / 2);
        return;
    }
    
    // Ay isimleri
    const ayIsimleri = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 
                        'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    
    // Verileri sırala ve hazırla
    const sortedData = talepTrendi
        .filter(v => v.ay && parseInt(v.ay) > 0 && parseInt(v.ay) <= 12) // Geçerli ay kontrolü
        .sort((a, b) => {
            const ayA = parseInt(a.ay) || 0;
            const ayB = parseInt(b.ay) || 0;
            // 12'den sonra 1 gelmeli (Aralık -> Ocak)
            if (ayA === 12 && ayB === 1) return 1;
            if (ayA === 1 && ayB === 12) return -1;
            return ayA - ayB;
        });
    
    console.log('Sıralanmış veriler:', sortedData);
    
    if (sortedData.length === 0) {
        const context = ctx.getContext('2d');
        context.clearRect(0, 0, ctx.width, ctx.height);
        context.font = '14px Source Sans Pro';
        context.fillStyle = '#718096';
        context.textAlign = 'center';
        context.fillText('Veri bulunamadı', ctx.width / 2, ctx.height / 2);
        return;
    }
    
    const labels = sortedData.map(v => {
        const ayNum = parseInt(v.ay);
        return ayNum > 0 && ayNum <= 12 ? ayIsimleri[ayNum - 1] : `Ay ${ayNum}`;
    });
    const talepVerileri = sortedData.map(v => parseFloat(v.talep || 0));
    const fiyatVerileri = sortedData.map(v => parseFloat(v.fiyat || 0));
    
    // Mevsim renkleri
    const mevsimRenkleri = sortedData.map(v => {
        if (v.ay >= 12 || v.ay <= 2) return 'rgba(229, 62, 62, 0.8)'; // Kış - Kırmızı
        if (v.ay >= 6 && v.ay <= 8) return 'rgba(39, 174, 96, 0.8)'; // Yaz - Yeşil
        if (v.ay >= 3 && v.ay <= 5) return 'rgba(102, 126, 234, 0.8)'; // İlkbahar - Mavi
        return 'rgba(246, 173, 85, 0.8)'; // Sonbahar - Turuncu
    });
    
    talepTrendChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Talep (Ton)',
                    data: talepVerileri,
                    borderColor: 'rgba(102, 126, 234, 1)',
                    backgroundColor: 'rgba(102, 126, 234, 0.1)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.4,
                    pointRadius: 5,
                    pointHoverRadius: 7,
                    pointBackgroundColor: mevsimRenkleri,
                    pointBorderColor: '#fff',
                    pointBorderWidth: 2,
                    yAxisID: 'y'
                },
                {
                    label: 'Hal Fiyatı (TL)',
                    data: fiyatVerileri,
                    borderColor: 'rgba(246, 173, 85, 1)',
                    backgroundColor: 'rgba(246, 173, 85, 0.1)',
                    borderWidth: 2,
                    borderDash: [5, 5],
                    fill: false,
                    tension: 0.4,
                    pointRadius: 4,
                    pointHoverRadius: 6,
                    yAxisID: 'y1'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            interaction: {
                mode: 'index',
                intersect: false,
            },
            plugins: {
                legend: {
                    display: true,
                    position: 'top',
                    labels: {
                        font: {
                            family: 'Source Sans Pro, sans-serif',
                            size: 13,
                            weight: '600'
                        },
                        padding: 15,
                        usePointStyle: true
                    }
                },
                tooltip: {
                    backgroundColor: 'rgba(0, 0, 0, 0.8)',
                    padding: 15,
                    titleFont: {
                        family: 'Source Sans Pro, sans-serif',
                        size: 14,
                        weight: '600'
                    },
                    bodyFont: {
                        family: 'Source Sans Pro, sans-serif',
                        size: 13
                    },
                    callbacks: {
                        label: function(context) {
                            if (context.datasetIndex === 0) {
                                return `Talep: ${context.parsed.y.toLocaleString('tr-TR', {minimumFractionDigits: 1, maximumFractionDigits: 1})} Ton`;
                            } else {
                                return `Fiyat: ${context.parsed.y.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2})} TL`;
                            }
                        }
                    }
                }
            },
            scales: {
                y: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                    title: {
                        display: true,
                        text: 'Talep (Ton)',
                        font: {
                            family: 'Source Sans Pro, sans-serif',
                            size: 12,
                            weight: '600'
                        },
                        color: '#667eea'
                    },
                    grid: {
                        color: 'rgba(0, 0, 0, 0.05)'
                    },
                    ticks: {
                        font: {
                            family: 'Source Sans Pro, sans-serif',
                            size: 11
                        },
                        color: '#667eea',
                        callback: function(value) {
                            return value.toLocaleString('tr-TR') + ' T';
                        }
                    }
                },
                y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    title: {
                        display: true,
                        text: 'Fiyat (TL)',
                        font: {
                            family: 'Source Sans Pro, sans-serif',
                            size: 12,
                            weight: '600'
                        },
                        color: '#f6ad55'
                    },
                    grid: {
                        drawOnChartArea: false,
                    },
                    ticks: {
                        font: {
                            family: 'Source Sans Pro, sans-serif',
                            size: 11
                        },
                        color: '#f6ad55',
                        callback: function(value) {
                            return value.toLocaleString('tr-TR') + ' TL';
                        }
                    }
                },
                x: {
                    grid: {
                        display: false
                    },
                    ticks: {
                        font: {
                            family: 'Source Sans Pro, sans-serif',
                            size: 11,
                            weight: '500'
                        },
                        color: '#2d3748'
                    }
                }
            }
        }
    });
}

/**
 * İl detayını kapat
 */
function ilDetayKapat() {
    document.getElementById('il-detay-section').style.display = 'none';
}

// Seçili il bilgisi (güncelleme için)
let seciliIlId = null;
let seciliIlAdi = null;

/**
 * Haritayı filtrelerle yenile
 */
function haritayiYenile() {
    const mevsimSelect = document.getElementById('mevsim-select');
    const aySelect = document.getElementById('ay-select');
    
    aktifMevsim = mevsimSelect ? mevsimSelect.value : '';
    aktifAy = aySelect ? aySelect.value : '';
    
    console.log('Filtreler güncellendi:', { mevsim: aktifMevsim, ay: aktifAy });
    
    // Eğer bir il seçiliyse, onu da güncelle
    if (seciliIlId && seciliIlAdi) {
        console.log('Seçili il güncelleniyor:', seciliIlId, seciliIlAdi);
        // İl detaylarını yeniden yükle
        ilSecildi(seciliIlId, seciliIlAdi);
    }
    
    // Haritayı yeniden yükle
    haritaYukle();
}

/**
 * Fiyat Karar Özeti Oluştur
 */
function fiyatKararOzetiOlustur(data, ilAdi) {
    const ozetDiv = document.getElementById('karar-ozeti');
    const ozetIcerik = document.getElementById('karar-ozeti-icerik');
    
    if (!ozetDiv || !ozetIcerik || !data) return;
    
    const talepYogunlugu = data.il.talepYogunlugu || 'Bilinmiyor';
    const talepSkoru = parseFloat(data.il.talepSkoru) || 0;
    const ortalamaTalep = parseFloat(data.il.ortalamaTalep) || 0;
    const onerilenFiyat = parseFloat(data.fiyatAnalizi.onerilenFiyat) || 0;
    const optimalFiyatMin = parseFloat(data.fiyatAnalizi.optimalFiyatMin) || 0;
    const optimalFiyatMax = parseFloat(data.fiyatAnalizi.optimalFiyatMax) || 0;
    
    let stratejiClass = '';
    let stratejiText = '';
    let oneriText = '';
    
    if (talepYogunlugu === 'YÜKSEK') {
        stratejiClass = 'success';
        stratejiText = 'PRİMLİ FİYATLANDIRMA';
        oneriText = `${ilAdi} yüksek talep bölgesidir. Premium fiyat stratejisi uygulanabilir.`;
    } else if (talepYogunlugu === 'ORTA') {
        stratejiClass = 'highlight';
        stratejiText = 'REKABETÇI FİYATLANDIRMA';
        oneriText = `${ilAdi} orta talep bölgesidir. Rekabetçi fiyatlarla pazar payı artırılabilir.`;
    } else {
        stratejiClass = 'warning';
        stratejiText = 'HACİM ODAKLI FİYATLANDIRMA';
        oneriText = `${ilAdi} düşük talep bölgesidir. Hacim artışı için indirimli fiyatlar değerlendirilebilir.`;
    }
    
    ozetIcerik.innerHTML = `
        <p><strong>📊 Bölge Analizi:</strong></p>
        <ul style="margin: 10px 0 15px 20px; line-height: 1.8;">
            <li>Seçilen İl: <span class="highlight-text">${ilAdi}</span></li>
            <li>Talep Yoğunluğu: <span class="${stratejiClass}-text">${talepYogunlugu}</span> (Skor: ${talepSkoru.toFixed(0)}/100)</li>
            <li>Ortalama Talep: <span class="highlight-text">${ortalamaTalep.toFixed(1)} Ton</span></li>
        </ul>
        
        <p><strong>💰 Fiyat Önerisi:</strong></p>
        <ul style="margin: 10px 0 15px 20px; line-height: 1.8;">
            <li>Optimal Fiyat Aralığı: <span class="success-text">${optimalFiyatMin.toFixed(2)} - ${optimalFiyatMax.toFixed(2)} TL/kg</span></li>
            <li>Önerilen Fiyat: <span class="highlight-text">${onerilenFiyat.toFixed(2)} TL/kg</span></li>
        </ul>
        
        <p><strong>📈 Strateji:</strong> <span class="${stratejiClass}-text">${stratejiText}</span></p>
        <p style="margin-top: 10px;"><strong>💡 Öneri:</strong> ${oneriText}</p>
    `;
}

// Global fonksiyonlar (onclick için window objesine ekle)
window.haritaYukle = haritaYukle;
window.haritayiYenile = haritayiYenile;
window.ilSecildi = ilSecildi;
window.ilDetayKapat = ilDetayKapat;

