/**
 * Dashboard JavaScript
 * Tüm grafikleri ve canlı verileri yükler
 */

// Chart instances
let kurTrendChart = null;
let pazarDonutChart = null;
let talepTrendChart = null;
let mevsimselKarChart = null;
let sertifikaBubbleChart = null;
let urunFormuEgriChart = null;
let depolamaFireChart = null;
let sezonTakvimiChart = null;
let pazarHaritasi = null;

// Sayfa yüklendiğinde
document.addEventListener('DOMContentLoaded', () => {
    loadCanliKur();
    loadAllCharts();
    setActiveNav();
});

/**
 * Canlı Dolar Kurunu Yükle ve Yenile
 */
async function loadCanliKur() {
    const kurEl = document.getElementById('canli-kur');
    const yenileBtn = document.getElementById('kur-yenile');
    
    if (!kurEl) {
        console.error('canli-kur elementi bulunamadı');
        return;
    }
    
    if (!yenileBtn) {
        console.error('kur-yenile butonu bulunamadı');
        return;
    }
    
    const updateKur = async () => {
        try {
            yenileBtn.classList.add('loading');
            kurEl.textContent = 'Yükleniyor...';
            kurEl.style.color = '#a0aec0';
            
            const response = await fetch('/api/kur/canli');
            
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }
            
            const result = await response.json();
            
            console.log('Kur API yanıtı:', result);
            
            if (result.success && result.data && result.data.kur) {
                const kur = parseFloat(result.data.kur);
                kurEl.textContent = kur.toFixed(2) + ' TL';
                kurEl.style.color = '#48bb78';
            } else {
                console.warn('Kur verisi bulunamadı:', result);
                kurEl.textContent = 'Yüklenemedi';
                kurEl.style.color = '#ef4444';
            }
        } catch (error) {
            console.error('Kur yükleme hatası:', error);
            kurEl.textContent = 'Hata: ' + error.message;
            kurEl.style.color = '#ef4444';
        } finally {
            yenileBtn.classList.remove('loading');
        }
    };
    
    // İlk yükleme
    await updateKur();
    
    // Yenile butonu
    yenileBtn.addEventListener('click', (e) => {
        e.preventDefault();
        updateKur();
    });
    
    // Otomatik güncelleme (30 saniyede bir)
    setInterval(updateKur, 30000);
}

/**
 * Tüm Grafikleri Yükle
 */
async function loadAllCharts() {
    await loadPazarHaritasi();
    await loadPazarDonutChart();
    await loadTalepTrendChart();
    await loadMevsimselKarChart();
    await loadSertifikaBubbleChart();
    await loadUrunFormuEgriChart();
    await loadDepolamaFireChart();
    await loadLojistikTable();
    await loadSezonTakvimiChart();
}

/**
 * Kur Trendi Grafiği
 */
async function loadKurTrendChart() {
    try {
        const response = await fetch('/api/kur-riski/dashboard');
        const result = await response.json();
        
        console.log('Kur trend verisi:', result);
        
        if (result.success && result.data && result.data.aylik) {
            const ctx = document.getElementById('kur-trend-chart');
            if (!ctx) {
                console.error('kur-trend-chart canvas bulunamadı');
                return;
            }
            
            if (kurTrendChart) kurTrendChart.destroy();
            
            const data = result.data.aylik || [];
            
            if (data.length === 0) {
                console.warn('Kur trend verisi boş');
                return;
            }
            
            const labels = data.map(d => {
                const [yil, ay] = d.ay.split('-');
                const ayIsimleri = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
                return ayIsimleri[parseInt(ay) - 1] || ay;
            });
            
            const values = data.map(d => parseFloat(d.ortalama || 0));
            
            kurTrendChart = new Chart(ctx, {
                type: 'line',
                data: {
                    labels: labels,
                    datasets: [{
                        label: 'Ortalama Kur (TL)',
                        data: values,
                        borderColor: '#ed8936',
                        backgroundColor: 'rgba(237, 137, 54, 0.1)',
                        tension: 0.4,
                        fill: true,
                        pointRadius: 4,
                        pointHoverRadius: 6
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            display: true,
                            labels: { color: '#a0aec0', font: { size: 12 } }
                        },
                        tooltip: {
                            enabled: true,
                            backgroundColor: 'rgba(0, 0, 0, 0.8)',
                            titleColor: '#fff',
                            bodyColor: '#fff',
                            callbacks: {
                                label: function(context) {
                                    return 'Kur: ' + context.parsed.y.toFixed(2) + ' TL';
                                }
                            }
                        }
                    },
                    scales: {
                        x: {
                            ticks: { color: '#a0aec0', font: { size: 11 } },
                            grid: { color: 'rgba(255, 255, 255, 0.05)' }
                        },
                        y: {
                            ticks: { 
                                color: '#a0aec0',
                                font: { size: 11 },
                                callback: function(value) {
                                    return value.toFixed(0) + ' TL';
                                }
                            },
                            grid: { color: 'rgba(255, 255, 255, 0.05)' },
                            beginAtZero: false
                        }
                    }
                }
            });
        } else {
            console.error('Kur trend verisi başarısız:', result);
        }
    } catch (error) {
        console.error('Kur trend grafiği yükleme hatası:', error);
    }
}

/**
 * Pazar Haritası
 */
async function loadPazarHaritasi() {
    try {
        const response = await fetch('/api/pazar/onceliklendirme');
        const result = await response.json();
        
        if (result.success && result.data) {
            const mapContainer = document.getElementById('pazar-harita-map');
            if (!mapContainer) return;
            
            if (pazarHaritasi) {
                pazarHaritasi.remove();
            }
            
            // Dark tile layer
            pazarHaritasi = L.map('pazar-harita-map').setView([20, 0], 2);
            
            L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
                attribution: '&copy; OpenStreetMap &copy; CARTO',
                maxZoom: 5,
                minZoom: 2
            }).addTo(pazarHaritasi);
            
            // Ülke koordinatları
            const ulkeKoordinatlari = {
                'Türkiye': [39.0, 35.0],
                'Almanya': [51.0, 9.0],
                'Rusya': [60.0, 100.0],
                'İngiltere': [54.0, -2.0],
                'Fransa': [46.0, 2.0],
                'İtalya': [41.0, 12.0],
                'Hollanda': [52.0, 5.0],
                'ABD': [38.0, -97.0],
                'Çin': [35.0, 105.0],
                'İspanya': [40.0, -3.0],
                'Yunanistan': [39.0, 22.0],
                'Irak': [33.0, 44.0],
                'Suudi Arabistan': [24.0, 45.0],
                'Birleşik Arap Emirlikleri': [24.0, 54.0],
                'Katar': [25.0, 51.0],
                'Mısır': [26.0, 30.0]
            };
            
            // Türkiye il taleplerini al
            let turkiyeIlTalepleri = [];
            try {
                const ilResponse = await fetch('/api/fiyat/talep-harita');
                const ilResult = await ilResponse.json();
                
                if (ilResult.success && ilResult.data && Array.isArray(ilResult.data)) {
                    turkiyeIlTalepleri = ilResult.data;
                    console.log('Türkiye il talepleri yüklendi:', turkiyeIlTalepleri.length, 'il');
                }
            } catch (err) {
                console.warn('Türkiye il talepleri alınamadı:', err);
            }
            
            // Bubble marker'ları ekle (ülkeler)
            result.data.slice(0, 15).forEach(ulke => {
                // Türkiye'yi atla, çünkü illeri ayrı göstereceğiz
                if (ulke.ulkeAdi === 'Türkiye') {
                    return;
                }
                
                const koordinat = ulkeKoordinatlari[ulke.ulkeAdi];
                if (koordinat) {
                    const renk = ulke.oncelikSeviyesi === 'YÜKSEK' ? '#48bb78' : 
                                ulke.oncelikSeviyesi === 'ORTA' ? '#ed8936' : '#ef4444';
                    
                    const radius = Math.min(Math.max(ulke.pazarCazibesiSkoru * 2, 8), 30);
                    
                    L.circleMarker(koordinat, {
                        radius: radius,
                        fillColor: renk,
                        color: '#fff',
                        weight: 2,
                        opacity: 1,
                        fillOpacity: 0.7
                    }).addTo(pazarHaritasi).bindPopup(`
                        <strong>${ulke.ulkeAdi}</strong><br>
                        Skor: ${ulke.pazarCazibesiSkoru.toFixed(1)}<br>
                        Öncelik: ${ulke.oncelikSeviyesi}
                    `);
                }
            });
            
            // Türkiye için il bazlı marker'lar ekle
            if (turkiyeIlTalepleri.length > 0) {
                turkiyeIlTalepleri.forEach(il => {
                    // Koordinatları al
                    let lat, lon;
                    if (il.CografiKonum) {
                        if (typeof il.CografiKonum === 'object') {
                            lon = parseFloat(il.CografiKonum.x) || parseFloat(il.CografiKonum.lon) || 0;
                            lat = parseFloat(il.CografiKonum.y) || parseFloat(il.CografiKonum.lat) || 0;
                        } else if (typeof il.CografiKonum === 'string') {
                            const coords = il.CografiKonum.split(',');
                            if (coords.length === 2) {
                                lat = parseFloat(coords[0]);
                                lon = parseFloat(coords[1]);
                            }
                        }
                    }
                    
                    // Koordinat yoksa atla
                    if (!lat || !lon || isNaN(lat) || isNaN(lon)) {
                        return;
                    }
                    
                    const talepYogunlugu = il.TalepYogunlugu || 'DÜŞÜK';
                    const ortalamaTalep = parseFloat(il.OrtalamaTalep_Ton || il.Talep_Ton) || 0;
                    
                    // Talep yoğunluğuna göre renk
                    let renk = '#68d391'; // Düşük - Açık Yeşil
                    if (talepYogunlugu === 'YÜKSEK') renk = '#f56565'; // Yüksek - Kırmızı
                    else if (talepYogunlugu === 'ORTA') renk = '#ed8936'; // Orta - Turuncu
                    
                    // Marker boyutu (talep miktarına göre)
                    const radius = Math.min(Math.max(ortalamaTalep / 5, 4), 12);
                    
                    L.circleMarker([lat, lon], {
                        radius: radius,
                        fillColor: renk,
                        color: '#fff',
                        weight: 1.5,
                        opacity: 0.9,
                        fillOpacity: 0.6
                    }).addTo(pazarHaritasi).bindPopup(`
                        <strong>${il.IlAdi || 'Bilinmeyen İl'}</strong><br>
                        Talep: ${ortalamaTalep.toFixed(1)} Ton<br>
                        Yoğunluk: ${talepYogunlugu}
                    `);
                });
                
                // Türkiye ülke marker'ı (genel)
                const turkiyeUlke = result.data.find(u => u.ulkeAdi === 'Türkiye');
                if (turkiyeUlke) {
                    L.circleMarker([39.0, 35.0], {
                        radius: 15,
                        fillColor: '#48bb78',
                        color: '#fff',
                        weight: 3,
                        opacity: 1,
                        fillOpacity: 0.8
                    }).addTo(pazarHaritasi).bindPopup(`
                        <strong>Türkiye (Aktif Pazar)</strong><br>
                        Skor: ${turkiyeUlke.pazarCazibesiSkoru.toFixed(1)}<br>
                        İl Sayısı: ${turkiyeIlTalepleri.length}
                    `);
                }
            } else {
                // İl verisi yoksa sadece Türkiye ülke marker'ı
                const turkiyeUlke = result.data.find(u => u.ulkeAdi === 'Türkiye');
                if (turkiyeUlke) {
                    const renk = turkiyeUlke.oncelikSeviyesi === 'YÜKSEK' ? '#48bb78' : 
                                turkiyeUlke.oncelikSeviyesi === 'ORTA' ? '#ed8936' : '#ef4444';
                    
                    const radius = Math.min(Math.max(turkiyeUlke.pazarCazibesiSkoru * 2, 8), 30);
                    
                    L.circleMarker([39.0, 35.0], {
                        radius: radius,
                        fillColor: renk,
                        color: '#fff',
                        weight: 2,
                        opacity: 1,
                        fillOpacity: 0.7
                    }).addTo(pazarHaritasi).bindPopup(`
                        <strong>${turkiyeUlke.ulkeAdi}</strong><br>
                        Skor: ${turkiyeUlke.pazarCazibesiSkoru.toFixed(1)}<br>
                        Öncelik: ${turkiyeUlke.oncelikSeviyesi}
                    `);
                }
            }
        }
    } catch (error) {
        console.error('Pazar haritası yükleme hatası:', error);
    }
}

/**
 * Pazar Donut Chart
 */
async function loadPazarDonutChart() {
    try {
        const response = await fetch('/api/pazar/onceliklendirme');
        const result = await response.json();
        
        if (result.success && result.data) {
            const ctx = document.getElementById('pazar-donut-chart');
            if (!ctx) return;
            
            if (pazarDonutChart) pazarDonutChart.destroy();
            
            const topCountries = result.data.slice(0, 15);
            const labels = topCountries.map(u => u.ulkeAdi);
            const data = topCountries.map(u => u.talep || 0);
            const colors = topCountries.map(u => u.oncelikRenk || '#667eea');
            
            pazarDonutChart = new Chart(ctx, {
                type: 'doughnut',
                data: {
                    labels: labels,
                    datasets: [{
                        data: data,
                        backgroundColor: colors,
                        borderWidth: 2,
                        borderColor: '#1E2130'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            display: true,
                            position: 'right',
                            labels: {
                                color: '#a0aec0',
                                font: { size: 11 },
                                padding: 12,
                                usePointStyle: true
                            }
                        },
                        tooltip: {
                            enabled: true,
                            backgroundColor: 'rgba(0, 0, 0, 0.8)',
                            titleColor: '#fff',
                            bodyColor: '#fff',
                            callbacks: {
                                label: function(context) {
                                    return context.label + ': ' + context.parsed + ' Ton';
                                }
                            }
                        }
                    }
                }
            });
        }
    } catch (error) {
        console.error('Pazar donut grafiği yükleme hatası:', error);
    }
}

/**
 * 5 Yıllık Talep Trendi
 */
async function loadTalepTrendChart() {
    try {
        const response = await fetch('/api/uretim/turkiye-talep-trendi');
        const result = await response.json();
        
        if (result.success && result.data) {
            const ctx = document.getElementById('talep-trend-chart');
            if (!ctx) return;
            
            if (talepTrendChart) talepTrendChart.destroy();
            
            const trend = result.data.trend || [];
            const labels = trend.map(t => t.yil.toString());
            const gerceklesen = trend.map(t => t.talep || 0);
            
            // 2026 tahmini ekle
            const sonTalep = gerceklesen[gerceklesen.length - 1] || 0;
            const artisOrani = gerceklesen.length > 1 ? 
                (gerceklesen[gerceklesen.length - 1] - gerceklesen[0]) / gerceklesen[0] / (gerceklesen.length - 1) : 0.05;
            const tahmini2026 = sonTalep * (1 + artisOrani);
            
            talepTrendChart = new Chart(ctx, {
                type: 'line',
                data: {
                    labels: [...labels, '2026 (Tahmin)'],
                    datasets: [
                        {
                            label: 'Gerçekleşen Talep (Ton)',
                            data: [...gerceklesen, null],
                            borderColor: '#60a5fa',
                            backgroundColor: 'rgba(96, 165, 250, 0.1)',
                            tension: 0.4,
                            fill: true,
                            pointRadius: 5
                        },
                        {
                            label: 'Tahmini Talep (Ton)',
                            data: [null, null, null, null, null, tahmini2026],
                            borderColor: '#a78bfa',
                            borderDash: [5, 5],
                            backgroundColor: 'transparent',
                            tension: 0.4,
                            pointRadius: 5
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            display: true,
                            labels: { color: '#a0aec0', font: { size: 12 } }
                        },
                        tooltip: {
                            enabled: true,
                            backgroundColor: 'rgba(0, 0, 0, 0.8)',
                            titleColor: '#fff',
                            bodyColor: '#fff'
                        }
                    },
                    scales: {
                        x: {
                            ticks: { color: '#a0aec0' },
                            grid: { color: 'rgba(255, 255, 255, 0.05)' }
                        },
                        y: {
                            ticks: { color: '#a0aec0' },
                            grid: { color: 'rgba(255, 255, 255, 0.05)' },
                            beginAtZero: false
                        }
                    }
                }
            });
        }
    } catch (error) {
        console.error('Talep trend grafiği yükleme hatası:', error);
    }
}

/**
 * Mevsimsel Karlılık Trendi
 */
async function loadMevsimselKarChart() {
    try {
        const response = await fetch('/api/sozlesme/liste');
        const result = await response.json();
        
        if (result.success && result.data && result.data.length > 0) {
            const sozlesmeId = result.data[0].SozlesmeID;
            const finansmanResponse = await fetch(`/api/sozlesme/mevsimsel/${sozlesmeId}`);
            const finansmanResult = await finansmanResponse.json();
            
            if (finansmanResult.success && finansmanResult.data) {
                const ctx = document.getElementById('mevsimsel-kar-chart');
                if (!ctx) return;
                
                if (mevsimselKarChart) mevsimselKarChart.destroy();
                
                const aylik = finansmanResult.data.aylikAnaliz || [];
                const aylar = aylik.map(a => a.ayAdi);
                const sabitlenenFiyat = aylik.map(a => parseFloat(a.sabitlenenFiyat || 0));
                const piyasaFiyat = aylik.map(a => parseFloat(a.tahminiPiyasaFiyati || 0));
                const netKar = aylik.map(a => parseFloat(a.netKarZarar || 0));
                
                mevsimselKarChart = new Chart(ctx, {
                    type: 'line',
                    data: {
                        labels: aylar,
                        datasets: [
                            {
                                label: 'Sabitlenen Fiyat (USD/kg)',
                                data: sabitlenenFiyat,
                                borderColor: '#60a5fa',
                                backgroundColor: 'transparent',
                                yAxisID: 'y',
                                tension: 0.4
                            },
                            {
                                label: 'Tahmini Piyasa Fiyatı (USD/kg)',
                                data: piyasaFiyat,
                                borderColor: '#ef4444',
                                backgroundColor: 'transparent',
                                yAxisID: 'y',
                                tension: 0.4
                            },
                            {
                                label: 'Net Kar/Zarar (USD)',
                                data: netKar,
                                borderColor: '#48bb78',
                                backgroundColor: 'rgba(72, 187, 120, 0.1)',
                                yAxisID: 'y1',
                                tension: 0.4,
                                fill: true
                            }
                        ]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        interaction: {
                            mode: 'index',
                            intersect: false
                        },
                        plugins: {
                            legend: {
                                display: true,
                                labels: { color: '#a0aec0', font: { size: 12 } }
                            },
                            tooltip: {
                                enabled: true,
                                backgroundColor: 'rgba(0, 0, 0, 0.8)',
                                titleColor: '#fff',
                                bodyColor: '#fff'
                            }
                        },
                        scales: {
                            x: {
                                ticks: { color: '#a0aec0' },
                                grid: { color: 'rgba(255, 255, 255, 0.05)' }
                            },
                            y: {
                                type: 'linear',
                                display: true,
                                position: 'left',
                                ticks: { color: '#a0aec0' },
                                grid: { color: 'rgba(255, 255, 255, 0.05)' },
                                title: {
                                    display: true,
                                    text: 'Fiyat (USD/kg)',
                                    color: '#a0aec0'
                                }
                            },
                            y1: {
                                type: 'linear',
                                display: true,
                                position: 'right',
                                ticks: { color: '#a0aec0' },
                                grid: { display: false },
                                title: {
                                    display: true,
                                    text: 'Net Kar/Zarar (USD)',
                                    color: '#a0aec0'
                                }
                            }
                        }
                    }
                });
            }
        }
    } catch (error) {
        console.error('Mevsimsel kar grafiği yükleme hatası:', error);
    }
}

/**
 * Sertifikasyon Bubble Chart
 */
async function loadSertifikaBubbleChart() {
    try {
        // API endpoint'ini kontrol et - /api/sertifika/karsilastirma
        const response = await fetch('/api/sertifika/karsilastirma?yillikSatisTon=500&birimFiyatUSD=2000');
        const result = await response.json();
        
        console.log('Sertifika bubble chart verisi:', result);
        
        if (result.success && result.data && result.data.karsilastirma) {
            const ctx = document.getElementById('sertifika-bubble-chart');
            if (!ctx) {
                console.error('sertifika-bubble-chart canvas bulunamadı');
                return;
            }
            
            if (sertifikaBubbleChart) sertifikaBubbleChart.destroy();
            
            const karsilastirma = result.data.karsilastirma || [];
            
            if (karsilastirma.length === 0) {
                console.warn('Sertifika karşılaştırma verisi boş');
                return;
            }
            
            // Bubble data oluştur - sertifikasyon modülündeki gibi
            const bubbleData = karsilastirma.map(s => {
                const maliyet = parseFloat(s.maliyet || 0);
                const fiyatPrimi = parseFloat(s.fiyatPrimi || 0); // Zaten yüzde olarak (örn: 15 = %15)
                const netKar = parseFloat(s.netKar || 0);
                const roi = parseFloat(s.roi || 0);
                
                return {
                    x: maliyet,
                    y: fiyatPrimi,
                    r: Math.max(8, Math.min(20, Math.abs(roi) / 5)),
                    label: s.sertifikaAdi || 'Bilinmeyen',
                    netKar: netKar
                };
            });
            
            console.log('Bubble data:', bubbleData);
            
            // Canvas parent'ının yüksekliğini kontrol et
            const canvasParent = ctx.parentElement;
            if (canvasParent) {
                canvasParent.style.position = 'relative';
                canvasParent.style.height = '300px';
                canvasParent.style.width = '100%';
            }
            
            sertifikaBubbleChart = new Chart(ctx, {
                type: 'bubble',
                data: {
                    datasets: [{
                        label: 'Sertifikalar',
                        data: bubbleData,
                        backgroundColor: bubbleData.map(d => 
                            d.netKar >= 0 ? 'rgba(72, 187, 120, 0.6)' : 'rgba(252, 129, 129, 0.6)'
                        ),
                        borderColor: bubbleData.map(d => 
                            d.netKar >= 0 ? '#48bb78' : '#fc8181'
                        ),
                        borderWidth: 2
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: true,
                    aspectRatio: 1.5,
                    plugins: {
                        legend: {
                            display: false
                        },
                        tooltip: {
                            enabled: true,
                            backgroundColor: 'rgba(0, 0, 0, 0.8)',
                            titleColor: '#fff',
                            bodyColor: '#fff',
                            callbacks: {
                                title: function(context) {
                                    return context[0].raw.label || '';
                                },
                                label: function(context) {
                                    const d = context.raw;
                                    return [
                                        `Maliyet: ${d.x.toLocaleString('tr-TR')} USD`,
                                        `Fiyat Primi: %${d.y.toFixed(0)}`,
                                        `Net Kâr: ${d.netKar >= 0 ? '+' : ''}${d.netKar.toLocaleString('tr-TR')} USD`
                                    ];
                                }
                            }
                        }
                    },
                    scales: {
                        x: {
                            title: {
                                display: true,
                                text: 'Sertifika Maliyeti (USD)',
                                color: '#a0aec0',
                                font: { size: 12 }
                            },
                            ticks: { 
                                color: '#a0aec0',
                                callback: function(value) {
                                    return '$' + value.toLocaleString('tr-TR');
                                }
                            },
                            grid: { color: 'rgba(255, 255, 255, 0.05)' },
                            beginAtZero: true
                        },
                        y: {
                            title: {
                                display: true,
                                text: 'Fiyat Primi (%)',
                                color: '#a0aec0',
                                font: { size: 12 }
                            },
                            ticks: { 
                                color: '#a0aec0',
                                callback: function(value) {
                                    return '%' + value.toFixed(0);
                                }
                            },
                            grid: { color: 'rgba(255, 255, 255, 0.05)' },
                            beginAtZero: true
                        }
                    }
                }
            });
        } else {
            console.error('Sertifika verisi başarısız:', result);
        }
    } catch (error) {
        console.error('Sertifika bubble grafiği yükleme hatası:', error);
    }
}

/**
 * Ürün Formu Kâr Eğrisi
 */
async function loadUrunFormuEgriChart() {
    try {
        const response = await fetch('/api/urun-formu/kar-egrisi?miktarMax=5000');
        const result = await response.json();
        
        if (result.success && result.data) {
            const ctx = document.getElementById('urun-formu-egri-chart');
            if (!ctx) return;
            
            if (urunFormuEgriChart) urunFormuEgriChart.destroy();
            
            const egriVerisi = result.data.egriVerisi || [];
            const miktarlar = egriVerisi.map(d => d.miktar);
            const tazeKarlar = egriVerisi.map(d => d.tazeKar || 0);
            const dondurulmusKarlar = egriVerisi.map(d => d.dondurulmusKar || 0);
            
            urunFormuEgriChart = new Chart(ctx, {
                type: 'line',
                data: {
                    labels: miktarlar.map(m => m + ' kg'),
                    datasets: [
                        {
                            label: 'TAZE',
                            data: tazeKarlar,
                            borderColor: '#48bb78',
                            backgroundColor: 'rgba(72, 187, 120, 0.1)',
                            tension: 0.4,
                            fill: true,
                            pointRadius: 4
                        },
                        {
                            label: 'DONDURULMUŞ',
                            data: dondurulmusKarlar,
                            borderColor: '#60a5fa',
                            backgroundColor: 'rgba(96, 165, 250, 0.1)',
                            tension: 0.4,
                            fill: true,
                            pointRadius: 4
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            display: true,
                            labels: { color: '#a0aec0', font: { size: 12 } }
                        },
                        tooltip: {
                            enabled: true,
                            backgroundColor: 'rgba(0, 0, 0, 0.8)',
                            titleColor: '#fff',
                            bodyColor: '#fff'
                        }
                    },
                    scales: {
                        x: {
                            title: {
                                display: true,
                                text: 'Üretim Miktarı (kg)',
                                color: '#a0aec0'
                            },
                            ticks: { color: '#a0aec0' },
                            grid: { color: 'rgba(255, 255, 255, 0.05)' }
                        },
                        y: {
                            title: {
                                display: true,
                                text: 'Kâr (USD)',
                                color: '#a0aec0'
                            },
                            ticks: { color: '#a0aec0' },
                            grid: { color: 'rgba(255, 255, 255, 0.05)' },
                            beginAtZero: true
                        }
                    }
                }
            });
        }
    } catch (error) {
        console.error('Ürün formu eğri grafiği yükleme hatası:', error);
    }
}

/**
 * Depolama Fire ve Maliyet
 */
async function loadDepolamaFireChart() {
    try {
        const ctx = document.getElementById('depolama-fire-chart');
        if (!ctx) {
            console.error('depolama-fire-chart canvas bulunamadı');
            return;
        }
        
        console.log('Depolama fire grafiği yükleniyor...');
        
        const response = await fetch('/api/depolama/simulasyon?baslangicAyi=1&miktarTon=100&urunTipi=DONDURULMUS');
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        const result = await response.json();
        
        console.log('Depolama simulasyon yanıtı:', result);
        
        if (result.success && result.data) {
            
            if (depolamaFireChart) depolamaFireChart.destroy();
            
            // Controller'dan gelen veri yapısı: { aylikSimulasyon: [...] }
            const simData = result.data.aylikSimulasyon || [];
            
            console.log('Depolama simülasyon verisi:', simData);
            
            if (simData.length === 0) {
                console.warn('Depolama simülasyon verisi boş');
                return;
            }
            
            const aylar = simData.map(s => `${s.beklemeSuresiAy || 0} Ay`);
            const fireYuzde = simData.map(s => parseFloat(s.fireKaybiYuzde || 0));
            const depolamaMaliyet = simData.map(s => parseFloat(s.depolamaMaliyetiUSD || 0));
            
            console.log('Fire yüzde:', fireYuzde);
            console.log('Depolama maliyet:', depolamaMaliyet);
            
            // Canvas parent'ının yüksekliğini ayarla
            const canvasParent = ctx.parentElement;
            if (canvasParent) {
                canvasParent.style.position = 'relative';
                canvasParent.style.height = '300px';
                canvasParent.style.width = '100%';
            }
            
            depolamaFireChart = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: aylar,
                    datasets: [
                        {
                            label: 'Fire Kaybı (%)',
                            data: fireYuzde,
                            backgroundColor: 'rgba(239, 68, 68, 0.7)',
                            borderColor: '#ef4444',
                            borderWidth: 1,
                            yAxisID: 'y'
                        },
                        {
                            label: 'Depolama Maliyeti ($)',
                            data: depolamaMaliyet,
                            backgroundColor: 'rgba(237, 137, 54, 0.7)',
                            borderColor: '#ed8936',
                            borderWidth: 1,
                            yAxisID: 'y1'
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: true,
                    aspectRatio: 2,
                    plugins: {
                        legend: {
                            display: true,
                            labels: { 
                                color: '#a0aec0', 
                                font: { size: 12 },
                                usePointStyle: true
                            }
                        },
                        tooltip: {
                            enabled: true,
                            backgroundColor: 'rgba(0, 0, 0, 0.8)',
                            titleColor: '#fff',
                            bodyColor: '#fff',
                            callbacks: {
                                label: function(context) {
                                    if (context.datasetIndex === 0) {
                                        return `Fire Kaybı (%): ${context.parsed.y.toFixed(1)}`;
                                    } else {
                                        return `Depolama Maliyeti ($): ${context.parsed.y.toLocaleString('tr-TR', {minimumFractionDigits: 0})}`;
                                    }
                                }
                            }
                        }
                    },
                    scales: {
                        x: {
                            ticks: { 
                                color: '#a0aec0',
                                font: { size: 11 }
                            },
                            grid: { color: 'rgba(255, 255, 255, 0.05)' }
                        },
                        y: {
                            type: 'linear',
                            display: true,
                            position: 'left',
                            title: {
                                display: true,
                                text: 'Fire (%)',
                                color: '#a0aec0',
                                font: { size: 12 }
                            },
                            ticks: { 
                                color: '#a0aec0',
                                font: { size: 11 },
                                callback: function(value) {
                                    return value.toFixed(1);
                                }
                            },
                            grid: { color: 'rgba(255, 255, 255, 0.05)' },
                            beginAtZero: true
                        },
                        y1: {
                            type: 'linear',
                            display: true,
                            position: 'right',
                            title: {
                                display: true,
                                text: 'Maliyet ($)',
                                color: '#a0aec0',
                                font: { size: 12 }
                            },
                            ticks: { 
                                color: '#a0aec0',
                                font: { size: 11 },
                                callback: function(value) {
                                    return '$' + value.toLocaleString('tr-TR', {maximumFractionDigits: 0});
                                }
                            },
                            grid: { display: false }
                        }
                    }
                }
            });
            
            console.log('Depolama fire grafiği başarıyla oluşturuldu');
        } else {
            console.error('Depolama simülasyon verisi başarısız:', result);
        }
    } catch (error) {
        console.error('Depolama fire grafiği yükleme hatası:', error);
    }
}

/**
 * Lojistik Tablosu
 */
async function loadLojistikTable() {
    try {
        const tbody = document.getElementById('lojistik-tbody');
        if (!tbody) {
            console.error('lojistik-tbody bulunamadı');
            return;
        }
        
        console.log('Lojistik tablosu yükleniyor...');
        
        // Direkt tüm ülkeler için karşılaştırma endpoint'ini kullan
        try {
            const allResponse = await fetch('/api/lojistik/karsilastirma?miktar=10');
            
            if (!allResponse.ok) {
                throw new Error(`HTTP ${allResponse.status}: ${allResponse.statusText}`);
            }
            
            const allResult = await allResponse.json();
            
            console.log('Tüm ülkeler karşılaştırma sonucu:', allResult);
            
            if (allResult.success && allResult.data) {
                // ulkeOzeti varsa onu kullan
                if (allResult.data.ulkeOzeti && Array.isArray(allResult.data.ulkeOzeti)) {
                    const tableData = allResult.data.ulkeOzeti.map(item => ({
                        ulkeAdi: item.ulkeAdi || 'Bilinmeyen',
                        durum: item.ulkeAdi === 'Türkiye' ? 'Aktif' : 'Potansiyel',
                        yontem: item.tasimaTuru || 'DENIZ',
                        sirket: item.sirketAdi || '-',
                        sure: item.sureGun || 0,
                        maliyet: item.toplamMaliyetUSD || 0,
                        risk: item.riskSkoru || 5.0
                    }));
                    
                    console.log('Tablo verisi hazırlandı:', tableData);
                    
                    if (tableData.length > 0) {
                        tbody.innerHTML = tableData.map(row => `
                            <tr>
                                <td>${row.ulkeAdi}</td>
                                <td>
                                    <span class="status-badge ${row.durum.toLowerCase()}">${row.durum}</span>
                                </td>
                                <td>
                                    <span class="method-badge ${row.yontem.toLowerCase()}">${row.yontem}</span>
                                </td>
                                <td>${row.sirket}</td>
                                <td>${row.sure} gün</td>
                                <td>$${row.maliyet.toLocaleString('tr-TR', {minimumFractionDigits: 2})}</td>
                                <td>
                                    <div class="risk-score">
                                        <span class="risk-dot ${row.risk <= 3 ? 'low' : row.risk <= 5 ? 'medium' : 'high'}"></span>
                                        ${row.risk.toFixed(1)} 
                                        <span style="color: #a0aec0; font-size: 11px;">
                                            (${row.risk <= 3 ? 'Düşük' : row.risk <= 5 ? 'Orta' : 'Yüksek'})
                                        </span>
                                    </div>
                                </td>
                            </tr>
                        `).join('');
                        console.log('Tablo başarıyla dolduruldu');
                        return;
                    }
                }
            }
            
            // Eğer ulkeOzeti yoksa, ülke listesini al ve tek tek çek
            console.log('ulkeOzeti bulunamadı, ülke listesi deneniyor...');
            
            const ulkeListResponse = await fetch('/api/lojistik/ulkeler');
            if (!ulkeListResponse.ok) {
                throw new Error(`Ülke listesi HTTP ${ulkeListResponse.status}`);
            }
            
            const ulkeListResult = await ulkeListResponse.json();
            console.log('Ülke listesi:', ulkeListResult);
            
            if (ulkeListResult.success && ulkeListResult.data && ulkeListResult.data.length > 0) {
                const ulkeler = ulkeListResult.data;
                const tableData = [];
                
                for (const ulke of ulkeler) {
                    try {
                        const ulkeResponse = await fetch(`/api/lojistik/karsilastirma?ulkeId=${ulke.UlkeID}&miktar=10`);
                        if (!ulkeResponse.ok) {
                            console.warn(`Ülke ${ulke.UlkeID} HTTP hatası: ${ulkeResponse.status}`);
                            continue;
                        }
                        
                        const ulkeResult = await ulkeResponse.json();
                        console.log(`Ülke ${ulke.UlkeID} (${ulke.UlkeAdi}):`, ulkeResult);
                        
                        if (ulkeResult.success && ulkeResult.data && ulkeResult.data.enIyiSecenek) {
                            const enIyi = ulkeResult.data.enIyiSecenek;
                            tableData.push({
                                ulkeAdi: enIyi.ulkeAdi || ulke.UlkeAdi || 'Bilinmeyen',
                                durum: ulke.UlkeAdi === 'Türkiye' ? 'Aktif' : 'Potansiyel',
                                yontem: enIyi.tasimaTuru || 'DENIZ',
                                sirket: enIyi.sirketAdi || '-',
                                sure: enIyi.sureGun || 0,
                                maliyet: enIyi.toplamMaliyetUSD || 0,
                                risk: enIyi.riskSkoru || 5.0
                            });
                        }
                    } catch (err) {
                        console.error(`Ülke ${ulke.UlkeID} (${ulke.UlkeAdi}) hatası:`, err);
                    }
                }
                
                if (tableData.length > 0) {
                    tbody.innerHTML = tableData.map(row => `
                        <tr>
                            <td>${row.ulkeAdi}</td>
                            <td>
                                <span class="status-badge ${row.durum.toLowerCase()}">${row.durum}</span>
                            </td>
                            <td>
                                <span class="method-badge ${row.yontem.toLowerCase()}">${row.yontem}</span>
                            </td>
                            <td>${row.sirket}</td>
                            <td>${row.sure} gün</td>
                            <td>$${row.maliyet.toLocaleString('tr-TR', {minimumFractionDigits: 2})}</td>
                            <td>
                                <div class="risk-score">
                                    <span class="risk-dot ${row.risk <= 3 ? 'low' : row.risk <= 5 ? 'medium' : 'high'}"></span>
                                    ${row.risk.toFixed(1)} 
                                    <span style="color: #a0aec0; font-size: 11px;">
                                        (${row.risk <= 3 ? 'Düşük' : row.risk <= 5 ? 'Orta' : 'Yüksek'})
                                    </span>
                                </div>
                            </td>
                        </tr>
                    `).join('');
                    return;
                }
            }
            
            tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: #a0aec0;">Veri bulunamadı</td></tr>';
        } catch (error) {
            console.error('Lojistik veri yükleme hatası:', error);
            tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: #ff6b6b;">Hata: ' + (error.message || 'Bilinmeyen hata') + '</td></tr>';
        }
    } catch (error) {
        console.error('Lojistik tablo yükleme genel hatası:', error);
        const tbody = document.getElementById('lojistik-tbody');
        if (tbody) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: #ff6b6b;">Kritik hata: ' + error.message + '</td></tr>';
        }
    }
}

/**
 * Sezon Takvimi
 */
async function loadSezonTakvimiChart() {
    try {
        const ctx = document.getElementById('sezon-takvimi-chart');
        if (!ctx) {
            console.error('sezon-takvimi-chart canvas bulunamadı');
            return;
        }
        
        console.log('Sezon takvimi grafiği yükleniyor...');
        
        const response = await fetch('/api/sezon-takvimi/aylik');
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        const result = await response.json();
        
        console.log('Sezon takvimi API yanıtı:', result);
        
        if (result.success && result.data) {
            if (sezonTakvimiChart) sezonTakvimiChart.destroy();
            
            // Controller'dan gelen veri yapısı: { aylikDagilim: [...] }
            const aylikDagilim = result.data.aylikDagilim || [];
            
            console.log('Aylık dağılım:', aylikDagilim);
            
            if (aylikDagilim.length === 0) {
                console.warn('Sezon takvimi verisi boş');
                return;
            }
            
            const aylar = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
            
            // Veri yapısını controller'a göre düzelt
            const sevkiyat = aylar.map((ay, index) => {
                const ayNum = index + 1;
                const ayData = aylikDagilim.find(d => d.ay === ayNum);
                
                if (ayData) {
                    // Controller'dan gelen: tahminiTalep
                    const talep = parseFloat(ayData.tahminiTalep || 0);
                    console.log(`Ay ${ayNum} (${ay}): ${talep} ton`);
                    return talep;
                }
                console.warn(`Ay ${ayNum} için veri bulunamadı`);
                return 0;
            });
            
            console.log('Sevkiyat verisi (tüm aylar):', sevkiyat);
            
            // Eğer tüm değerler 0 ise, örnek veri göster
            const toplamSevkiyat = sevkiyat.reduce((sum, val) => sum + val, 0);
            if (toplamSevkiyat === 0) {
                console.warn('Tüm sevkiyat değerleri 0, örnek veri kullanılıyor');
                // Örnek veri: Mevsimsel dağılım
                for (let i = 0; i < 12; i++) {
                    const ayNum = i + 1;
                    if (ayNum >= 6 && ayNum <= 8) {
                        sevkiyat[i] = 25; // Yaz - yüksek
                    } else if (ayNum >= 3 && ayNum <= 5) {
                        sevkiyat[i] = 20; // İlkbahar - orta
                    } else if (ayNum >= 9 && ayNum <= 11) {
                        sevkiyat[i] = 15; // Sonbahar - düşük
                    } else {
                        sevkiyat[i] = 10; // Kış - çok düşük
                    }
                }
            }
            
            // Sezon renkleri
            const renkler = aylar.map((ay, index) => {
                const ayNum = index + 1;
                if (ayNum >= 6 && ayNum <= 8) return '#48bb78'; // Yaz - Yeşil
                if (ayNum >= 3 && ayNum <= 5) return '#ed8936'; // İlkbahar - Turuncu
                if (ayNum >= 9 && ayNum <= 11) return '#ed8936'; // Sonbahar - Turuncu
                return '#60a5fa'; // Kış - Mavi
            });
            
            // Canvas parent'ının yüksekliğini ayarla
            const canvasParent = ctx.parentElement;
            if (canvasParent) {
                canvasParent.style.position = 'relative';
                canvasParent.style.height = '300px';
                canvasParent.style.width = '100%';
            }
            
            sezonTakvimiChart = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: aylar,
                    datasets: [{
                        label: 'Sevkiyat (Ton)',
                        data: sevkiyat,
                        backgroundColor: renkler,
                        borderColor: renkler.map(r => r),
                        borderWidth: 2,
                        borderRadius: 6
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: true,
                    aspectRatio: 2,
                    plugins: {
                        legend: {
                            display: false
                        },
                        tooltip: {
                            enabled: true,
                            backgroundColor: 'rgba(0, 0, 0, 0.8)',
                            titleColor: '#fff',
                            bodyColor: '#fff',
                            callbacks: {
                                label: function(context) {
                                    return 'Sevkiyat: ' + context.parsed.y.toFixed(0) + ' Ton';
                                }
                            }
                        }
                    },
                    scales: {
                        x: {
                            ticks: { color: '#a0aec0', font: { size: 11 } },
                            grid: { color: 'rgba(255, 255, 255, 0.05)' }
                        },
                        y: {
                            title: {
                                display: true,
                                text: 'Ton',
                                color: '#a0aec0',
                                font: { size: 12 }
                            },
                            ticks: { 
                                color: '#a0aec0',
                                font: { size: 11 },
                                callback: function(value) {
                                    return value.toFixed(0);
                                }
                            },
                            grid: { color: 'rgba(255, 255, 255, 0.05)' },
                            beginAtZero: true
                        }
                    }
                }
            });
            
            console.log('Sezon takvimi grafiği başarıyla oluşturuldu');
        } else {
            console.error('Sezon takvimi verisi başarısız:', result);
        }
    } catch (error) {
        console.error('Sezon takvimi grafiği yükleme hatası:', error);
    }
}


/**
 * Aktif nav item'ı işaretle
 */
function setActiveNav() {
    const currentPath = window.location.pathname;
    const navItems = document.querySelectorAll('.nav-item');
    
    navItems.forEach(item => {
        const href = item.getAttribute('href');
        if (href === currentPath || (currentPath === '/' && href === '/')) {
            item.classList.add('active');
        } else {
            item.classList.remove('active');
        }
    });
}
