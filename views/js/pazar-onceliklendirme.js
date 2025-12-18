/**
 * Pazar Önceliklendirme JavaScript
 * Power BI Tarzı Dashboard
 */

let harita = null;
let haritaMarkers = [];
let pazarVerileri = [];
let bubbleChart = null;
let barChart = null;
let radarChart = null;
let seciliUlke = null;

/**
 * Sayfa yüklendiğinde
 */
document.addEventListener('DOMContentLoaded', async () => {
    console.log('Pazar önceliklendirme sayfası yüklendi');
    await pazarVerileriniYukle();
});

/**
 * Pazar verilerini yükle
 */
async function pazarVerileriniYukle() {
    const loading = document.querySelector('.harita-loading');
    if (loading) loading.style.display = 'block';
    
    try {
        const response = await fetch('/api/pazar/onceliklendirme');
        const result = await response.json();
        
        if (result.success && result.data) {
            pazarVerileri = result.data;
            
            // KPI'ları güncelle
            kpiGuncelle(result.istatistikler);
            
            // Haritayı oluştur
            haritaOlustur();
            
            // Grafikleri oluştur
            grafikleriOlustur();
            
            // Tabloyu doldur
            tabloyuDoldur();
            
            // Karar özeti oluştur
            pazarKararOzetiOlustur(result.data, result.istatistikler);
        } else {
            console.error('Veri yüklenemedi:', result);
            alert('Pazar verileri yüklenemedi');
        }
    } catch (error) {
        console.error('Hata:', error);
        alert('Bağlantı hatası: ' + error.message);
    } finally {
        if (loading) loading.style.display = 'none';
    }
}

/**
 * KPI kartlarını güncelle
 */
function kpiGuncelle(istatistikler) {
    document.getElementById('kpi-toplam-talep').textContent = 
        istatistikler.toplamTalep.toLocaleString('tr-TR', {minimumFractionDigits: 0, maximumFractionDigits: 0});
    
    document.getElementById('kpi-ortalama-risk').textContent = 
        istatistikler.ortalamaRisk.toFixed(2);
    
    document.getElementById('kpi-ortalama-lojistik').textContent = 
        istatistikler.ortalamaLojistik.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
    
    document.getElementById('kpi-yuksek-oncelik').textContent = 
        istatistikler.yuksekOncelikSayisi;
}

/**
 * Dünya haritasını oluştur
 */
function haritaOlustur() {
    const haritaDiv = document.getElementById('dunya-haritasi');
    if (!haritaDiv) {
        console.error('dunya-haritasi elementi bulunamadı');
        return;
    }
    
    // Haritayı oluştur (dünya merkez)
    if (harita) {
        harita.remove();
    }
    
    harita = L.map('dunya-haritasi').setView([20, 0], 2);
    
    // OpenStreetMap tile layer
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 18
    }).addTo(harita);
    
    // Önceki marker'ları temizle
    haritaMarkers.forEach(marker => harita.removeLayer(marker));
    haritaMarkers = [];
    
    // Her ülke için marker ekle
    pazarVerileri.forEach(ulke => {
        if (!ulke.koordinat || !ulke.koordinat.lat || !ulke.koordinat.lon) {
            return;
        }
        
        // Marker boyutu (talep hacmine göre)
        const markerSize = Math.max(10, Math.min(30, ulke.talep / 20));
        
        // Özel icon oluştur
        const icon = L.divIcon({
            className: 'custom-marker',
            html: `<div style="
                width: ${markerSize}px;
                height: ${markerSize}px;
                background: ${ulke.oncelikRenk};
                border: 3px solid white;
                border-radius: 50%;
                box-shadow: 0 2px 8px rgba(0,0,0,0.3);
                cursor: pointer;
            "></div>`,
            iconSize: [markerSize, markerSize],
            iconAnchor: [markerSize / 2, markerSize / 2]
        });
        
        const marker = L.marker([ulke.koordinat.lat, ulke.koordinat.lon], { icon: icon })
            .addTo(harita)
            .bindPopup(`
                <div style="min-width: 200px;">
                    <h4 style="margin: 0 0 8px 0; color: #2d3748;">${ulke.ulkeAdi}</h4>
                    <p style="margin: 4px 0;"><strong>Öncelik:</strong> <span style="color: ${ulke.oncelikRenk};">${ulke.oncelikSeviyesi}</span></p>
                    <p style="margin: 4px 0;"><strong>Pazar Skoru:</strong> ${ulke.pazarCazibesiSkoru.toFixed(2)}</p>
                    <p style="margin: 4px 0;"><strong>Talep:</strong> ${ulke.talep.toLocaleString('tr-TR')} Ton</p>
                    <p style="margin: 4px 0;"><strong>Risk:</strong> ${ulke.riskSkoru.toFixed(2)}</p>
                    <p style="margin: 4px 0;"><strong>İthalat Hacmi:</strong> ${ulke.ithalatHacmi ? ulke.ithalatHacmi.toLocaleString('tr-TR') + ' Ton' : '-'}</p>
                </div>
            `);
        
        haritaMarkers.push(marker);
    });
}

/**
 * Grafikleri oluştur
 */
function grafikleriOlustur() {
    // Bubble Chart
    bubbleChartOlustur();
    
    // Bar Chart (Top 10)
    barChartOlustur();
    
    // Radar Chart (ilk ülke için)
    if (pazarVerileri.length > 0) {
        radarChartOlustur(pazarVerileri[0]);
    }
}

/**
 * Bubble Chart oluştur
 */
function bubbleChartOlustur() {
    const ctx = document.getElementById('bubble-chart');
    if (!ctx) return;
    
    if (bubbleChart) {
        bubbleChart.destroy();
    }
    
    const data = pazarVerileri.map(ulke => ({
        x: ulke.lojistikMaliyet,
        y: ulke.riskSkoru,
        r: Math.max(5, Math.min(30, ulke.talep / 15))
    }));
    
    const labels = pazarVerileri.map(ulke => ulke.ulkeAdi);
    const colors = pazarVerileri.map(ulke => ulke.oncelikRenk);
    
    bubbleChart = new Chart(ctx, {
        type: 'bubble',
        data: {
            datasets: [{
                label: 'Ülkeler',
                data: data.map((d, i) => ({
                    x: d.x,
                    y: d.y,
                    r: d.r,
                    label: labels[i]
                })),
                backgroundColor: colors.map(c => c + '80'),
                borderColor: colors,
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const index = context.dataIndex;
                            const ulke = pazarVerileri[index];
                            return [
                                `Ülke: ${ulke.ulkeAdi}`,
                                `Lojistik: ${ulke.lojistikMaliyet.toFixed(2)} USD`,
                                `Risk: ${ulke.riskSkoru.toFixed(2)}`,
                                `Talep: ${ulke.talep.toFixed(0)} Ton`,
                                `Skor: ${ulke.pazarCazibesiSkoru.toFixed(2)}`
                            ];
                        }
                    }
                }
            },
            scales: {
                x: {
                    title: {
                        display: true,
                        text: 'Lojistik Maliyeti (USD)',
                        font: {
                            family: 'Source Sans Pro',
                            size: 12,
                            weight: '600'
                        }
                    },
                    grid: {
                        color: 'rgba(0, 0, 0, 0.05)'
                    }
                },
                y: {
                    title: {
                        display: true,
                        text: 'Risk Skoru',
                        font: {
                            family: 'Source Sans Pro',
                            size: 12,
                            weight: '600'
                        }
                    },
                    grid: {
                        color: 'rgba(0, 0, 0, 0.05)'
                    }
                }
            }
        }
    });
}

/**
 * Bar Chart oluştur (Top 10)
 */
function barChartOlustur() {
    const ctx = document.getElementById('bar-chart');
    if (!ctx) return;
    
    if (barChart) {
        barChart.destroy();
    }
    
    const top10 = pazarVerileri.slice(0, 10);
    
    barChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: top10.map(u => u.ulkeAdi),
            datasets: [{
                label: 'Pazar Cazibesi Skoru',
                data: top10.map(u => u.pazarCazibesiSkoru),
                backgroundColor: top10.map(u => u.oncelikRenk + '80'),
                borderColor: top10.map(u => u.oncelikRenk),
                borderWidth: 2,
                borderRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            indexAxis: 'y',
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `Skor: ${context.parsed.x.toFixed(2)}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    beginAtZero: true,
                    title: {
                        display: true,
                        text: 'Pazar Cazibesi Skoru',
                        font: {
                            family: 'Source Sans Pro',
                            size: 12,
                            weight: '600'
                        }
                    },
                    grid: {
                        color: 'rgba(0, 0, 0, 0.05)'
                    }
                },
                y: {
                    grid: {
                        display: false
                    }
                }
            }
        }
    });
}

/**
 * Radar Chart oluştur
 */
function radarChartOlustur(ulke) {
    const ctx = document.getElementById('radar-chart');
    if (!ctx) return;
    
    if (radarChart) {
        radarChart.destroy();
    }
    
    // Ortalama değerleri hesapla
    const ortalamaTalep = pazarVerileri.reduce((sum, u) => sum + u.talep, 0) / pazarVerileri.length;
    const ortalamaRisk = pazarVerileri.reduce((sum, u) => sum + u.riskSkoru, 0) / pazarVerileri.length;
    const ortalamaLojistik = pazarVerileri.reduce((sum, u) => sum + u.lojistikMaliyet, 0) / pazarVerileri.length;
    const ortalamaIthalat = pazarVerileri.reduce((sum, u) => sum + u.ithalatHacmi, 0) / pazarVerileri.length;
    
    // Normalize et (0-100 arası)
    const normalize = (value, max) => Math.min(100, (value / max) * 100);
    const maxTalep = Math.max(...pazarVerileri.map(u => u.talep));
    const maxIthalat = Math.max(...pazarVerileri.map(u => u.ithalatHacmi));
    const maxLojistik = Math.max(...pazarVerileri.map(u => u.lojistikMaliyet));
    
    radarChart = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: ['Talep Hacmi', 'Risk (Ters)', 'Lojistik (Ters)', 'İthalat Hacmi'],
            datasets: [
                {
                    label: ulke.ulkeAdi,
                    data: [
                        normalize(ulke.talep, maxTalep),
                        normalize(10 - ulke.riskSkoru, 10),
                        normalize(1000 - ulke.lojistikMaliyet, 1000),
                        normalize(ulke.ithalatHacmi, maxIthalat)
                    ],
                    backgroundColor: ulke.oncelikRenk + '40',
                    borderColor: ulke.oncelikRenk,
                    borderWidth: 2,
                    pointBackgroundColor: ulke.oncelikRenk,
                    pointBorderColor: '#fff',
                    pointBorderWidth: 2
                },
                {
                    label: 'Ortalama',
                    data: [
                        normalize(ortalamaTalep, maxTalep),
                        normalize(10 - ortalamaRisk, 10),
                        normalize(1000 - ortalamaLojistik, 1000),
                        normalize(ortalamaIthalat, maxIthalat)
                    ],
                    backgroundColor: 'rgba(102, 126, 234, 0.2)',
                    borderColor: 'rgba(102, 126, 234, 1)',
                    borderWidth: 2,
                    pointBackgroundColor: 'rgba(102, 126, 234, 1)',
                    pointBorderColor: '#fff',
                    pointBorderWidth: 2
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                r: {
                    beginAtZero: true,
                    max: 100,
                    grid: {
                        color: 'rgba(0, 0, 0, 0.1)'
                    },
                    ticks: {
                        display: false
                    }
                }
            },
            plugins: {
                legend: {
                    position: 'top',
                    labels: {
                        font: {
                            family: 'Source Sans Pro',
                            size: 12,
                            weight: '600'
                        }
                    }
                }
            }
        }
    });
}

/**
 * Tabloyu doldur
 */
function tabloyuDoldur() {
    const tbody = document.getElementById('tablo-body');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    
    pazarVerileri.forEach(ulke => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong>${ulke.ulkeAdi}</strong></td>
            <td><span class="oncelik-badge ${ulke.oncelikSeviyesi.toLowerCase()}">${ulke.oncelikSeviyesi}</span></td>
            <td><strong>${ulke.pazarCazibesiSkoru.toFixed(2)}</strong></td>
            <td>${ulke.talep.toLocaleString('tr-TR', {minimumFractionDigits: 0})} Ton</td>
            <td>${ulke.riskSkoru.toFixed(2)}</td>
            <td>${ulke.lojistikMaliyet.toLocaleString('tr-TR', {minimumFractionDigits: 2})} USD</td>
            <td>${ulke.ithalatHacmi.toLocaleString('tr-TR')} Ton</td>
        `;
        tbody.appendChild(tr);
    });
    
    // Filtre event listener
    const oncelikFiltre = document.getElementById('oncelik-filtre');
    if (oncelikFiltre) {
        oncelikFiltre.addEventListener('change', (e) => {
            const filtre = e.target.value;
            const rows = tbody.querySelectorAll('tr');
            rows.forEach(row => {
                const badge = row.querySelector('.oncelik-badge');
                if (!filtre || (badge && badge.textContent === filtre)) {
                    row.style.display = '';
                } else {
                    row.style.display = 'none';
                }
            });
        });
    }
}

/**
 * Ülke detayını göster
 */
async function ulkeDetayGoster(ulkeId, ulkeAdi) {
    const panel = document.getElementById('ulke-detay-panel');
    const panelBody = document.getElementById('panel-body');
    const panelUlkeAdi = document.getElementById('panel-ulke-adi');
    
    if (!panel || !panelBody) return;
    
    panel.style.display = 'block';
    panelUlkeAdi.textContent = ulkeAdi;
    panelBody.innerHTML = '<div class="loading"><div class="loading-spinner"></div><p>Yükleniyor...</p></div>';
    
    try {
        const response = await fetch(`/api/pazar/detay/${ulkeId}`);
        const result = await response.json();
        
        if (result.success && result.data) {
            const data = result.data;
            const karar = data.karar;
            
            panelBody.innerHTML = `
                <div class="detay-kartlar">
                    <div class="detay-kart">
                        <h4>📊 Karar Önerisi</h4>
                        <div class="karar-badge ${karar.girisOnerisi.includes('YÜKSEK') ? 'yuksek' : (karar.girisOnerisi.includes('ORTA') ? 'orta' : 'dusuk')}">
                            ${karar.girisOnerisi}
                        </div>
                        <p><strong>Pazar Skoru:</strong> ${(parseFloat(karar.girisSkoru) || 0).toFixed(2)}</p>
                        <p><strong>Gerekçe:</strong> ${karar.gerekce || 'Bilinmiyor'}</p>
                    </div>
                    
                    <div class="detay-kart">
                        <h4>📈 Talep Verileri</h4>
                        <div class="talep-listesi">
                            ${data.talepVerileri.map(t => {
                                const talep = parseInt(t.Talep_Ton) || 0;
                                return `
                                <div class="talep-item">
                                    <span>${t.Yil || 'Bilinmiyor'}:</span>
                                    <strong>${talep.toLocaleString('tr-TR')} Ton</strong>
                                </div>
                            `;
                            }).join('')}
                        </div>
                    </div>
                    
                    <div class="detay-kart">
                        <h4>⚠️ Risk ve Ekonomi</h4>
                        ${data.ekonomiVerileri.map(e => {
                            const risk = parseFloat(e.RiskSkoru) || 0;
                            const ithalat = parseInt(e.IthalatHacmi_Ton) || 0;
                            return `
                            <div class="ekonomi-item">
                                <span>${e.Yil || 'Bilinmiyor'}:</span>
                                <span>Risk: ${risk.toFixed(2)}</span>
                                <span>İthalat: ${ithalat.toLocaleString('tr-TR')} Ton</span>
                            </div>
                        `;
                        }).join('')}
                    </div>
                    
                    <div class="detay-kart">
                        <h4>🚚 Lojistik Seçenekleri</h4>
                        <div class="lojistik-listesi">
                            ${data.lojistikVerileri.map(l => {
                                const maliyet = parseFloat(l.BirimMaliyet_USD) || 0;
                                const sure = parseInt(l.Sure_Gun) || 0;
                                return `
                                <div class="lojistik-item">
                                    <span><strong>${l.SirketAdi || 'Bilinmiyor'}</strong> - ${l.TasimaTuru || 'Bilinmiyor'}</span>
                                    <span>${maliyet.toFixed(2)} USD</span>
                                    <span>${sure} gün</span>
                                </div>
                            `;
                            }).join('')}
                        </div>
                    </div>
                </div>
            `;
            
            // Radar chart'ı güncelle
            const ulkeVerisi = pazarVerileri.find(u => u.ulkeID === ulkeId);
            if (ulkeVerisi) {
                radarChartOlustur(ulkeVerisi);
            }
        } else {
            panelBody.innerHTML = '<p style="color: #e53e3e;">Veri yüklenemedi</p>';
        }
    } catch (error) {
        console.error('Detay yükleme hatası:', error);
        panelBody.innerHTML = `<p style="color: #e53e3e;">Hata: ${error.message}</p>`;
    }
}

/**
 * Ülke detay panelini kapat
 */
function ulkeDetayKapat() {
    const panel = document.getElementById('ulke-detay-panel');
    if (panel) {
        panel.style.display = 'none';
    }
}

/**
 * Tabloyu CSV olarak indir
 */
function exportTable() {
    const headers = ['Ülke', 'Öncelik', 'Pazar Skoru', 'Talep (Ton)', 'Risk Skoru', 'Lojistik (USD)', 'İthalat Hacmi'];
    const rows = pazarVerileri.map(u => [
        u.ulkeAdi,
        u.oncelikSeviyesi,
        u.pazarCazibesiSkoru.toFixed(2),
        u.talep.toFixed(0),
        u.riskSkoru.toFixed(2),
        u.lojistikMaliyet.toFixed(2),
        u.ithalatHacmi.toString()
    ]);
    
    const csv = [
        headers.join(','),
        ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');
    
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `pazar-onceliklendirme-${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
}

/**
 * Pazar Karar Özeti Oluştur
 */
function pazarKararOzetiOlustur(veriler, istatistikler) {
    const ozetDiv = document.getElementById('karar-ozeti');
    const ozetIcerik = document.getElementById('karar-ozeti-icerik');
    
    if (!ozetDiv || !ozetIcerik || !veriler || veriler.length === 0) return;
    
    // En yüksek öncelikli ülkeleri bul
    const yuksekOncelikli = veriler
        .filter(u => u.oncelikSeviyesi === 'YÜKSEK')
        .sort((a, b) => b.pazarCazibesiSkoru - a.pazarCazibesiSkoru);
    
    const enIyiUlke = yuksekOncelikli[0] || veriler[0];
    const enDusukRiskli = [...veriler].sort((a, b) => a.riskSkoru - b.riskSkoru)[0];
    const enYuksekTalep = [...veriler].sort((a, b) => b.talep - a.talep)[0];
    
    let oneriText = '';
    if (yuksekOncelikli.length >= 3) {
        oneriText = `Portföyünüzde ${yuksekOncelikli.length} adet yüksek öncelikli pazar bulunmaktadır. Kaynak dağılımında bu pazarlara öncelik verin.`;
    } else if (yuksekOncelikli.length > 0) {
        oneriText = `${enIyiUlke.ulkeAdi} en yüksek potansiyele sahip pazardır. Bu pazara odaklanmanız önerilir.`;
    } else {
        oneriText = `Yüksek öncelikli pazar bulunmamaktadır. Orta öncelikli pazarları değerlendirin veya yeni pazar araştırması yapın.`;
    }
    
    ozetIcerik.innerHTML = `
        <p><strong>📊 Pazar Analizi Özeti:</strong></p>
        <ul style="margin: 10px 0 15px 20px; line-height: 1.8;">
            <li>Toplam analiz edilen pazar: <span class="highlight-text">${veriler.length} ülke</span></li>
            <li>Yüksek öncelikli pazar sayısı: <span class="success-text">${yuksekOncelikli.length} ülke</span></li>
            <li>Toplam pazar hacmi: <span class="highlight-text">${istatistikler.toplamTalep.toLocaleString('tr-TR')} Ton</span></li>
            <li>Ortalama risk skoru: <span class="${istatistikler.ortalamaRisk > 5 ? 'warning-text' : 'success-text'}">${istatistikler.ortalamaRisk.toFixed(2)} / 10</span></li>
        </ul>
        
        <p><strong>🏆 Öne Çıkan Pazarlar:</strong></p>
        <ul style="margin: 10px 0 15px 20px; line-height: 1.8;">
            <li>En yüksek pazar skoru: <span class="success-text">${enIyiUlke.ulkeAdi}</span> (${enIyiUlke.pazarCazibesiSkoru.toFixed(2)} puan)</li>
            <li>En düşük riskli pazar: <span class="success-text">${enDusukRiskli.ulkeAdi}</span> (Risk: ${enDusukRiskli.riskSkoru.toFixed(2)})</li>
            <li>En yüksek talep: <span class="highlight-text">${enYuksekTalep.ulkeAdi}</span> (${enYuksekTalep.talep.toLocaleString('tr-TR')} Ton)</li>
        </ul>
        
        <p><strong>💡 Öneri:</strong> ${oneriText}</p>
    `;
}

// Global fonksiyonlar
window.ulkeDetayGoster = ulkeDetayGoster;
window.ulkeDetayKapat = ulkeDetayKapat;
window.exportTable = exportTable;

