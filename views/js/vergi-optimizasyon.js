/**
 * Vergi Optimizasyonu Modülü JavaScript
 */

let maliyetChart = null;
let karChart = null;
let comboChart = null;
let waterfallChart = null;
let karsilastirmaChart = null;
let mevcutVergiOranlari = [];
let vergiTipleri = [];

/**
 * Sayfa yüklendiğinde
 */
document.addEventListener('DOMContentLoaded', async () => {
    console.log('Vergi optimizasyon sayfası yüklendi');
    await vergiTipleriYukle();
    await mevcutOranlariYukle();
    mevcutVergiKartlariniGoster();
});

/**
 * Vergi tiplerini yükle
 */
async function vergiTipleriYukle() {
    try {
        const response = await fetch('/api/vergi/tipleri');
        const result = await response.json();
        
        if (result.success && result.data) {
            vergiTipleri = result.data;
            
            // Dropdown'ları doldur
            const select = document.getElementById('vergi-tipi-select');
            const senaryo1Select = document.getElementById('senaryo1-vergi');
            const senaryo2Select = document.getElementById('senaryo2-vergi');
            
            const selectOptions = '<option value="">Vergi Tipi Seçiniz</option>';
            select.innerHTML = selectOptions;
            senaryo1Select.innerHTML = selectOptions;
            senaryo2Select.innerHTML = selectOptions;
            
            result.data.forEach(vergi => {
                const option = document.createElement('option');
                option.value = vergi.VergiTipID;
                option.textContent = vergi.TipAdi;
                select.appendChild(option.cloneNode(true));
                senaryo1Select.appendChild(option.cloneNode(true));
                senaryo2Select.appendChild(option);
            });
        }
    } catch (error) {
        console.error('Vergi tipleri yükleme hatası:', error);
    }
}

/**
 * Mevcut vergi oranlarını yükle
 */
async function mevcutOranlariYukle() {
    try {
        const response = await fetch('/api/vergi/mevcut-oranlar');
        const result = await response.json();
        
        if (result.success && result.data) {
            mevcutVergiOranlari = result.data;
            console.log('Mevcut vergi oranları:', mevcutVergiOranlari);
        }
    } catch (error) {
        console.error('Mevcut vergi oranları yükleme hatası:', error);
    }
}

/**
 * Simülasyon çalıştır
 */
async function simulasyonCalistir() {
    const vergiTipID = document.getElementById('vergi-tipi-select').value;
    const yeniOranInput = document.getElementById('yeni-oran-input');
    const yeniOran = parseFloat(yeniOranInput.value);
    
    // Validasyon
    if (!vergiTipID) {
        alert('Lütfen bir vergi tipi seçiniz');
        return;
    }
    
    if (isNaN(yeniOran) || yeniOran < 0 || yeniOran > 100) {
        alert('Lütfen geçerli bir oran giriniz (0-100 arası)');
        return;
    }
    
    // Oranı ondalık formata çevir (örn: 25 -> 0.25)
    const yeniOranDecimal = yeniOran / 100;
    
    // Loading göster
    const loading = document.getElementById('loading');
    const kpiKartlari = document.getElementById('kpi-kartlari');
    const grafikContainer = document.getElementById('grafik-container');
    
    loading.style.display = 'block';
    if (kpiKartlari) kpiKartlari.style.display = 'none';
    grafikContainer.style.display = 'none';
    
    try {
        const response = await fetch('/api/vergi/simulasyon', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                vergiTipID: parseInt(vergiTipID),
                yeniOran: yeniOranDecimal
            })
        });
        
        const result = await response.json();
        
        if (result.success) {
            sonuclariGoster(result.data);
        } else {
            alert('Simülasyon hatası: ' + result.message);
        }
    } catch (error) {
        console.error('Simülasyon hatası:', error);
        alert('Bağlantı hatası: ' + error.message);
    } finally {
        loading.style.display = 'none';
    }
}

/**
 * Sonuçları göster
 */
function sonuclariGoster(data) {
    // Güvenlik kontrolü
    if (!data || !data.eskiDurum || !data.yeniDurum || !data.fark) {
        console.error('Geçersiz veri yapısı:', data);
        alert('Simülasyon sonuçları alınamadı');
        return;
    }
    
    // Değerleri güvenli şekilde al
    const eskiMaliyet = data.eskiDurum.toplamMaliyet || 0;
    const yeniMaliyet = data.yeniDurum.toplamMaliyet || 0;
    const eskiKar = data.eskiDurum.netKar || 0;
    const yeniKar = data.yeniDurum.netKar || 0;
    const karMarjiDegisim = data.fark.karMarjiDegisimi || 0;
    
    // Mevcut vergi bilgisini göster
    if (data.vergiTipi) {
        const mevcutVergi = mevcutVergiOranlari.find(v => v.VergiTipID === data.vergiTipi.VergiTipID);
        if (mevcutVergi) {
            const mevcutBilgi = document.getElementById('mevcut-vergi-bilgi');
            const mevcutIcerik = document.getElementById('mevcut-vergi-icerik');
            const tarih = new Date(mevcutVergi.Tarih);
            const yil = mevcutVergi.Yil || tarih.getFullYear();
            const bugun = new Date();
            const guncelMi = yil >= 2025 && tarih <= bugun;
            
            mevcutIcerik.innerHTML = `
                <p><strong>Vergi Tipi:</strong> ${data.vergiTipi.TipAdi || 'Bilinmiyor'}</p>
                <p><strong>Mevcut Oran:</strong> ${(mevcutVergi.Oran * 100).toFixed(2)}%</p>
                <p><strong>Son Güncelleme:</strong> ${tarih.toLocaleDateString('tr-TR', {year: 'numeric', month: 'long', day: 'numeric'})}</p>
                <p><strong>Yıl:</strong> ${yil} ${guncelMi ? '<span style="color: #38a169; font-weight: 600;">✓ Güncel</span>' : '<span style="color: #e53e3e;">⚠ Eski Veri</span>'}</p>
            `;
            mevcutBilgi.style.display = 'block';
        }
    }
    
    // Sonuç kartlarını güncelle
    document.getElementById('eski-maliyet').textContent = 
        eskiMaliyet.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
    document.getElementById('yeni-maliyet').textContent = 
        yeniMaliyet.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
    document.getElementById('eski-kar').textContent = 
        eskiKar.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
    document.getElementById('yeni-kar').textContent = 
        yeniKar.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
    
    const karMarjiElement = document.getElementById('kar-marji-degisim');
    karMarjiElement.textContent = (karMarjiDegisim >= 0 ? '+' : '') + 
        karMarjiDegisim.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
    
    // Renk kodlaması
    if (karMarjiDegisim < 0) {
        karMarjiElement.style.color = '#e53e3e';
    } else {
        karMarjiElement.style.color = '#38a169';
    }
    
    // KPI kartlarını göster
    document.getElementById('kpi-kartlari').style.display = 'grid';
    
    // Trend göstergelerini ekle
    trendGostergeleriEkle(data);
    
    // Grafikleri oluştur
    grafikleriOlustur(data);
    document.getElementById('grafik-container').style.display = 'grid';
    
    // Karar özeti oluştur
    vergiKararOzetiOlustur(data);
}

/**
 * Vergi Karar Özeti Oluştur
 */
function vergiKararOzetiOlustur(data) {
    const ozetDiv = document.getElementById('karar-ozeti');
    const ozetIcerik = document.getElementById('karar-ozeti-icerik');
    
    if (!ozetDiv || !ozetIcerik) return;
    
    // Güvenlik kontrolleri
    if (!data || !data.eskiDurum || !data.yeniDurum || !data.fark) {
        ozetDiv.style.display = 'none';
        return;
    }
    
    const eskiKar = data.eskiDurum.netKar || 0;
    const yeniKar = data.yeniDurum.netKar || 0;
    const karFarki = data.fark.karFarki || data.fark.netKarFarki || 0;
    const karMarjiDegisim = data.fark.karMarjiDegisimi || 0;
    const vergiAdi = data.vergiTipi ? data.vergiTipi.TipAdi : 'Bilinmiyor';
    const eskiOran = data.eskiDurum.vergiOrani ? (data.eskiDurum.vergiOrani * 100).toFixed(2) : '0.00';
    const yeniOran = data.yeniDurum.vergiOrani ? (data.yeniDurum.vergiOrani * 100).toFixed(2) : '0.00';
    
    let durumClass = '';
    let durumText = '';
    let oneriText = '';
    
    if (karFarki > 0) {
        durumClass = 'success';
        durumText = 'OLUMLU';
        oneriText = `Bu vergi değişikliği karlılığı artırmaktadır. Yeni oran uygulanabilir.`;
    } else if (karFarki < 0) {
        durumClass = 'danger';
        durumText = 'OLUMSUZ';
        oneriText = `Bu vergi değişikliği karlılığı düşürmektedir. Alternatif stratejiler değerlendirilmelidir.`;
    } else {
        durumClass = 'neutral';
        durumText = 'NÖTR';
        oneriText = `Bu vergi değişikliği karlılığı etkilememektedir.`;
    }
    
    ozetIcerik.innerHTML = `
        <p><strong>📊 Analiz Özeti:</strong></p>
        <ul style="margin: 10px 0 15px 20px; line-height: 1.8;">
            <li><strong>${vergiAdi}</strong> oranı %${eskiOran} → %${yeniOran} olarak değiştirildiğinde:</li>
            <li>Mevcut Net Kâr: <span class="highlight-text">${eskiKar.toLocaleString('tr-TR', {minimumFractionDigits: 2})} USD</span></li>
            <li>Yeni Net Kâr: <span class="highlight-text">${yeniKar.toLocaleString('tr-TR', {minimumFractionDigits: 2})} USD</span></li>
            <li>Kâr Farkı: <span class="${durumClass}-text">${karFarki >= 0 ? '+' : ''}${karFarki.toLocaleString('tr-TR', {minimumFractionDigits: 2})} USD</span></li>
            <li>Kâr Marjı Değişimi: <span class="${durumClass}-text">${karMarjiDegisim >= 0 ? '+' : ''}${karMarjiDegisim.toFixed(2)}%</span></li>
        </ul>
        
        <p><strong>📈 Durum:</strong> <span class="${durumClass}-text">${durumText}</span></p>
        <p style="margin-top: 10px;"><strong>💡 Öneri:</strong> ${oneriText}</p>
    `;
    
    ozetDiv.style.display = 'block';
}

/**
 * Trend göstergelerini ekle
 */
function trendGostergeleriEkle(data) {
    // Güvenlik kontrolleri
    if (!data || !data.yeniDurum || !data.eskiDurum) return;
    
    // Maliyet trendi
    const eskiMaliyet = data.eskiDurum.toplamMaliyet || 0;
    const yeniMaliyetVal = data.yeniDurum.toplamMaliyet || 0;
    const maliyetFarki = yeniMaliyetVal - eskiMaliyet;
    const maliyetTrend = document.getElementById('maliyet-trend');
    if (maliyetTrend) {
        if (maliyetFarki > 0) {
            maliyetTrend.innerHTML = `<span style="color: #e53e3e;">↑ ${maliyetFarki.toLocaleString('tr-TR', {minimumFractionDigits: 2})} USD artış</span>`;
            maliyetTrend.className = 'kpi-trend down';
        } else {
            maliyetTrend.innerHTML = `<span style="color: #38a169;">↓ ${Math.abs(maliyetFarki).toLocaleString('tr-TR', {minimumFractionDigits: 2})} USD azalış</span>`;
            maliyetTrend.className = 'kpi-trend up';
        }
    }
    
    // Kâr trendi
    const eskiKarVal = data.eskiDurum.netKar || 0;
    const yeniKarVal = data.yeniDurum.netKar || 0;
    const karFarki = yeniKarVal - eskiKarVal;
    const karTrend = document.getElementById('kar-trend');
    const yeniKarKart = document.getElementById('yeni-kar-kart');
    
    if (karTrend) {
        if (karFarki > 0) {
            karTrend.innerHTML = `<span style="color: #38a169;">↑ ${karFarki.toLocaleString('tr-TR', {minimumFractionDigits: 2})} USD artış</span>`;
            karTrend.className = 'kpi-trend up';
            if (yeniKarKart) yeniKarKart.classList.add('success');
        } else {
            karTrend.innerHTML = `<span style="color: #e53e3e;">↓ ${Math.abs(karFarki).toLocaleString('tr-TR', {minimumFractionDigits: 2})} USD azalış</span>`;
            karTrend.className = 'kpi-trend down';
            if (yeniKarKart) yeniKarKart.classList.remove('success');
        }
    }
    
    // Kâr marjı trendi
    const marjDegisim = data.fark.karMarjiDegisimi;
    const marjTrend = document.getElementById('marj-trend');
    if (marjDegisim > 0) {
        marjTrend.innerHTML = `<span>↑ ${marjDegisim.toFixed(2)}% artış</span>`;
        marjTrend.className = 'kpi-trend up';
    } else {
        marjTrend.innerHTML = `<span>↓ ${Math.abs(marjDegisim).toFixed(2)}% azalış</span>`;
        marjTrend.className = 'kpi-trend down';
    }
}

/**
 * Grafikleri oluştur (Power BI tarzı profesyonel)
 */
function grafikleriOlustur(data) {
    // Combo Chart (Maliyet + Kâr birlikte)
    const comboCtx = document.getElementById('combo-grafik');
    if (comboChart) {
        comboChart.destroy();
    }
    
    comboChart = new Chart(comboCtx, {
        type: 'bar',
        data: {
            labels: ['Mevcut Durum', 'Yeni Durum'],
            datasets: [
                {
                    label: 'Toplam Maliyet (USD)',
                    data: [data.eskiDurum.toplamMaliyet, data.yeniDurum.toplamMaliyet],
                    backgroundColor: 'rgba(102, 126, 234, 0.7)',
                    borderColor: 'rgba(102, 126, 234, 1)',
                    borderWidth: 2,
                    borderRadius: 6,
                    yAxisID: 'y-cost'
                },
                {
                    label: 'Net Kâr (USD)',
                    data: [data.eskiDurum.netKar, data.yeniDurum.netKar],
                    type: 'line',
                    borderColor: data.fark.karFarki >= 0 ? 'rgba(56, 161, 105, 1)' : 'rgba(229, 62, 62, 1)',
                    backgroundColor: 'transparent',
                    borderWidth: 3,
                    pointRadius: 8,
                    pointBackgroundColor: data.fark.karFarki >= 0 ? 'rgba(56, 161, 105, 1)' : 'rgba(229, 62, 62, 1)',
                    pointBorderColor: '#fff',
                    pointBorderWidth: 2,
                    tension: 0.4,
                    yAxisID: 'y-profit'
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
                    position: 'top',
                    labels: {
                        font: {
                            family: 'Source Sans Pro',
                            size: 13,
                            weight: '600'
                        },
                        padding: 15,
                        usePointStyle: true
                    }
                },
                tooltip: {
                    backgroundColor: 'rgba(0, 0, 0, 0.85)',
                    padding: 15,
                    titleFont: {
                        family: 'Source Sans Pro',
                        size: 14,
                        weight: '600'
                    },
                    bodyFont: {
                        family: 'Source Sans Pro',
                        size: 13
                    },
                    callbacks: {
                        label: function(context) {
                            let label = context.dataset.label || '';
                            if (label) {
                                label += ': ';
                            }
                            label += context.parsed.y.toLocaleString('tr-TR', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2
                            }) + ' USD';
                            return label;
                        }
                    }
                }
            },
            scales: {
                'y-cost': {
                    type: 'linear',
                    position: 'left',
                    beginAtZero: false,
                    title: {
                        display: true,
                        text: 'Maliyet (USD)',
                        font: {
                            family: 'Source Sans Pro',
                            size: 12,
                            weight: '600'
                        },
                        color: 'rgba(102, 126, 234, 1)'
                    },
                    grid: {
                        color: 'rgba(0, 0, 0, 0.05)'
                    },
                    ticks: {
                        font: {
                            family: 'Source Sans Pro',
                            size: 11
                        },
                        color: 'rgba(102, 126, 234, 1)',
                        callback: function(value) {
                            return value.toLocaleString('tr-TR') + ' USD';
                        }
                    }
                },
                'y-profit': {
                    type: 'linear',
                    position: 'right',
                    beginAtZero: false,
                    title: {
                        display: true,
                        text: 'Kâr (USD)',
                        font: {
                            family: 'Source Sans Pro',
                            size: 12,
                            weight: '600'
                        },
                        color: data.fark.karFarki >= 0 ? 'rgba(56, 161, 105, 1)' : 'rgba(229, 62, 62, 1)'
                    },
                    grid: {
                        drawOnChartArea: false
                    },
                    ticks: {
                        font: {
                            family: 'Source Sans Pro',
                            size: 11
                        },
                        color: data.fark.karFarki >= 0 ? 'rgba(56, 161, 105, 1)' : 'rgba(229, 62, 62, 1)',
                        callback: function(value) {
                            return value.toLocaleString('tr-TR') + ' USD';
                        }
                    }
                },
                x: {
                    grid: {
                        display: false
                    },
                    ticks: {
                        font: {
                            family: 'Source Sans Pro',
                            size: 12,
                            weight: '600'
                        },
                        color: '#2d3748'
                    }
                }
            }
        }
    });
    
    // Waterfall Chart (Kademeli etki) - Basitleştirilmiş versiyon
    const waterfallCtx = document.getElementById('waterfall-grafik');
    if (waterfallChart) {
        waterfallChart.destroy();
    }
    
    const maliyetFarki = data.yeniDurum.toplamMaliyet - data.eskiDurum.toplamMaliyet;
    const karFarki = data.yeniDurum.netKar - data.eskiDurum.netKar;
    
    waterfallChart = new Chart(waterfallCtx, {
        type: 'bar',
        data: {
            labels: ['Mevcut\nMaliyet', 'Vergi\nDeğişimi', 'Yeni\nMaliyet', 'Mevcut\nKâr', 'Kâr\nDeğişimi', 'Yeni\nKâr'],
            datasets: [
                {
                    label: 'Maliyet (USD)',
                    data: [
                        data.eskiDurum.toplamMaliyet,
                        maliyetFarki,
                        data.yeniDurum.toplamMaliyet,
                        null,
                        null,
                        null
                    ],
                    backgroundColor: [
                        'rgba(102, 126, 234, 0.8)',
                        maliyetFarki > 0 ? 'rgba(229, 62, 62, 0.8)' : 'rgba(56, 161, 105, 0.8)',
                        'rgba(102, 126, 234, 0.8)',
                        'transparent',
                        'transparent',
                        'transparent'
                    ],
                    borderColor: [
                        'rgba(102, 126, 234, 1)',
                        maliyetFarki > 0 ? 'rgba(229, 62, 62, 1)' : 'rgba(56, 161, 105, 1)',
                        'rgba(102, 126, 234, 1)',
                        'transparent',
                        'transparent',
                        'transparent'
                    ],
                    borderWidth: 2,
                    borderRadius: 6,
                    yAxisID: 'y'
                },
                {
                    label: 'Kâr (USD)',
                    data: [
                        null,
                        null,
                        null,
                        data.eskiDurum.netKar,
                        karFarki,
                        data.yeniDurum.netKar
                    ],
                    backgroundColor: [
                        'transparent',
                        'transparent',
                        'transparent',
                        'rgba(56, 161, 105, 0.8)',
                        karFarki > 0 ? 'rgba(56, 161, 105, 0.8)' : 'rgba(229, 62, 62, 0.8)',
                        'rgba(56, 161, 105, 0.8)'
                    ],
                    borderColor: [
                        'transparent',
                        'transparent',
                        'transparent',
                        'rgba(56, 161, 105, 1)',
                        karFarki > 0 ? 'rgba(56, 161, 105, 1)' : 'rgba(229, 62, 62, 1)',
                        'rgba(56, 161, 105, 1)'
                    ],
                    borderWidth: 2,
                    borderRadius: 6,
                    yAxisID: 'y'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true,
                    position: 'top',
                    labels: {
                        font: {
                            family: 'Source Sans Pro',
                            size: 12,
                            weight: '600'
                        },
                        padding: 12,
                        usePointStyle: true
                    }
                },
                tooltip: {
                    backgroundColor: 'rgba(0, 0, 0, 0.85)',
                    padding: 15,
                    callbacks: {
                        label: function(context) {
                            if (context.parsed.y === null) return '';
                            return context.dataset.label + ': ' + context.parsed.y.toLocaleString('tr-TR', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2
                            }) + ' USD';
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
                            family: 'Source Sans Pro',
                            size: 11
                        },
                        callback: function(value) {
                            return value.toLocaleString('tr-TR') + ' USD';
                        }
                    }
                },
                x: {
                    grid: {
                        display: false
                    },
                    ticks: {
                        font: {
                            family: 'Source Sans Pro',
                            size: 11,
                            weight: '500'
                        },
                        color: '#2d3748'
                    }
                }
            }
        }
    });
    
    // Kâr grafiği (basit bar chart)
    const karCtx = document.getElementById('kar-grafik');
    if (karChart) {
        karChart.destroy();
    }
    
    karChart = new Chart(karCtx, {
        type: 'bar',
        data: {
            labels: ['Mevcut Durum', 'Yeni Durum'],
            datasets: [{
                label: 'Net Kâr (USD)',
                data: [data.eskiDurum.netKar, data.yeniDurum.netKar],
                backgroundColor: [
                    'rgba(56, 161, 105, 0.8)',
                    data.fark.karFarki >= 0 ? 'rgba(56, 161, 105, 0.8)' : 'rgba(229, 62, 62, 0.8)'
                ],
                borderColor: [
                    'rgba(56, 161, 105, 1)',
                    data.fark.karFarki >= 0 ? 'rgba(56, 161, 105, 1)' : 'rgba(229, 62, 62, 1)'
                ],
                borderWidth: 2,
                borderRadius: 8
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
                    backgroundColor: 'rgba(0, 0, 0, 0.85)',
                    padding: 15,
                    callbacks: {
                        label: function(context) {
                            return 'Net Kâr: ' + context.parsed.y.toLocaleString('tr-TR', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2
                            }) + ' USD';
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
                            family: 'Source Sans Pro',
                            size: 11
                        },
                        callback: function(value) {
                            return value.toLocaleString('tr-TR') + ' USD';
                        }
                    }
                },
                x: {
                    grid: {
                        display: false
                    },
                    ticks: {
                        font: {
                            family: 'Source Sans Pro',
                            size: 12,
                            weight: '600'
                        },
                        color: '#2d3748'
                    }
                }
            }
        }
    });
}

/**
 * Mevcut vergi kartlarını göster (Power BI tarzı)
 */
function mevcutVergiKartlariniGoster() {
    const container = document.getElementById('mevcut-vergi-kartlari');
    
    if (mevcutVergiOranlari.length === 0 || vergiTipleri.length === 0) {
        container.innerHTML = '<div class="loading-kart">Vergi verileri yükleniyor...</div>';
        return;
    }
    
    container.innerHTML = '';
    
    // Her vergi tipi için sadece bir kart göster (duplicate'leri önle)
    const gosterilenVergiTipleri = new Set();
    
    mevcutVergiOranlari.forEach(vergi => {
        // Eğer bu vergi tipi daha önce gösterildiyse, atla
        if (gosterilenVergiTipleri.has(vergi.VergiTipID)) {
            return;
        }
        
        const vergiTipi = vergiTipleri.find(vt => vt.VergiTipID === vergi.VergiTipID);
        if (!vergiTipi) return;
        
        gosterilenVergiTipleri.add(vergi.VergiTipID);
        
        const tarih = new Date(vergi.Tarih);
        const yil = vergi.Yil || tarih.getFullYear();
        const bugun = new Date();
        const guncelMi = yil >= 2025 && tarih <= bugun;
        
        const kart = document.createElement('div');
        kart.className = 'vergi-kart';
        kart.dataset.vergiTipId = vergi.VergiTipID;
        kart.onclick = () => vergiKartSecildi(vergi.VergiTipID, vergi.Oran);
        
        kart.innerHTML = `
            <div class="vergi-kart-header">
                <h3 class="vergi-kart-title">${vergiTipi.TipAdi}</h3>
                ${guncelMi ? '<span class="vergi-kart-badge">✓ Güncel</span>' : '<span class="vergi-kart-badge" style="background: #e53e3e;">⚠ Eski</span>'}
            </div>
            <div class="vergi-kart-oran">${(vergi.Oran * 100).toFixed(2)}%</div>
            <div class="vergi-kart-meta">
                <div>Son Güncelleme: ${tarih.toLocaleDateString('tr-TR', {year: 'numeric', month: 'short', day: 'numeric'})}</div>
                <div class="vergi-kart-tarih">Yıl: ${yil}</div>
            </div>
        `;
        
        container.appendChild(kart);
    });
}

/**
 * Vergi kartı seçildiğinde
 */
function vergiKartSecildi(vergiTipID, mevcutOran) {
    // Tüm kartları pasif yap
    document.querySelectorAll('.vergi-kart').forEach(kart => {
        kart.classList.remove('active');
    });
    
    // Seçili kartı aktif yap
    const seciliKart = document.querySelector(`[data-vergi-tip-id="${vergiTipID}"]`);
    if (seciliKart) {
        seciliKart.classList.add('active');
    }
    
    // Dropdown'ı güncelle
    document.getElementById('vergi-tipi-select').value = vergiTipID;
    
    // Mevcut oranı göster (opsiyonel: input'a yazabiliriz)
    // document.getElementById('yeni-oran-input').value = (mevcutOran * 100).toFixed(2);
    
    // Simülasyon tab'ına geç
    tabDegistir('simulasyon');
}

/**
 * Tab değiştir (Power BI tarzı)
 */
function tabDegistir(tabAdi) {
    // Tüm tab butonlarını pasif yap
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    
    // Tüm tab içeriklerini gizle
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.remove('active');
    });
    
    // Seçili tab'ı aktif yap
    const seciliBtn = document.querySelector(`[data-tab="${tabAdi}"]`);
    const seciliContent = document.getElementById(`tab-${tabAdi}`);
    
    if (seciliBtn) seciliBtn.classList.add('active');
    if (seciliContent) seciliContent.classList.add('active');
}

/**
 * Karşılaştırma çalıştır
 */
async function karsilastirmaCalistir() {
    const senaryo1Vergi = document.getElementById('senaryo1-vergi').value;
    const senaryo1Oran = parseFloat(document.getElementById('senaryo1-oran').value);
    const senaryo2Vergi = document.getElementById('senaryo2-vergi').value;
    const senaryo2Oran = parseFloat(document.getElementById('senaryo2-oran').value);
    
    if (!senaryo1Vergi || !senaryo2Vergi || isNaN(senaryo1Oran) || isNaN(senaryo2Oran)) {
        alert('Lütfen her iki senaryo için de vergi tipi ve oran giriniz');
        return;
    }
    
    // Loading göster
    const container = document.getElementById('karsilastirma-sonuclari');
    container.innerHTML = '<div class="loading"><div class="loading-spinner"></div><p>Karşılaştırma hesaplanıyor...</p></div>';
    container.style.display = 'block';
    
    try {
        // İki simülasyonu paralel çalıştır
        const [sonuc1, sonuc2] = await Promise.all([
            fetch('/api/vergi/simulasyon', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    vergiTipID: parseInt(senaryo1Vergi),
                    yeniOran: senaryo1Oran / 100
                })
            }).then(r => r.json()),
            fetch('/api/vergi/simulasyon', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    vergiTipID: parseInt(senaryo2Vergi),
                    yeniOran: senaryo2Oran / 100
                })
            }).then(r => r.json())
        ]);
        
        if (sonuc1.success && sonuc2.success) {
            // Vergi tipi bilgilerini ekle
            const senaryo1Data = {
                ...sonuc1.data,
                yeniOran: senaryo1Oran / 100
            };
            const senaryo2Data = {
                ...sonuc2.data,
                yeniOran: senaryo2Oran / 100
            };
            karsilastirmaSonuclariGoster(senaryo1Data, senaryo2Data);
        } else {
            alert('Karşılaştırma hatası');
            container.style.display = 'none';
        }
    } catch (error) {
        console.error('Karşılaştırma hatası:', error);
        alert('Bağlantı hatası: ' + error.message);
        container.style.display = 'none';
    }
}

/**
 * Karşılaştırma sonuçlarını göster (Power BI tarzı profesyonel)
 */
function karsilastirmaSonuclariGoster(senaryo1, senaryo2) {
    const container = document.getElementById('karsilastirma-sonuclari');
    
    // Güvenlik kontrolleri
    if (!senaryo1 || !senaryo1.yeniDurum || !senaryo2 || !senaryo2.yeniDurum) {
        console.error('Senaryo verileri eksik:', { senaryo1, senaryo2 });
        container.innerHTML = '<div class="hata-mesaj">Senaryo verileri alınamadı</div>';
        return;
    }
    
    const senaryo1Kar = senaryo1.yeniDurum.netKar || 0;
    const senaryo2Kar = senaryo2.yeniDurum.netKar || 0;
    const senaryo1Maliyet = senaryo1.yeniDurum.toplamMaliyet || 0;
    const senaryo2Maliyet = senaryo2.yeniDurum.toplamMaliyet || 0;
    
    const karFarki = senaryo1Kar - senaryo2Kar;
    const maliyetFarki = senaryo1Maliyet - senaryo2Maliyet;
    const enIyiSenaryo = karFarki > 0 ? 1 : 2;
    const karFarkiYuzde = senaryo2Kar > 0 
        ? ((karFarki / senaryo2Kar) * 100).toFixed(2)
        : 0;
    
    const senaryo1VergiTipi = senaryo1.vergiTipi ? senaryo1.vergiTipi.TipAdi : 'Bilinmiyor';
    const senaryo2VergiTipi = senaryo2.vergiTipi ? senaryo2.vergiTipi.TipAdi : 'Bilinmiyor';
    
    container.innerHTML = `
        <!-- Senaryo Detayları -->
        <div class="senaryo-detaylari">
            <div class="senaryo-detay-kart ${enIyiSenaryo === 1 ? 'kazanan' : ''}">
                ${enIyiSenaryo === 1 ? '<div class="senaryo-badge">🏆 Önerilen Senaryo</div>' : ''}
                <h4>Senaryo 1</h4>
                <div class="senaryo-bilgi">
                    <p><strong>Vergi Tipi:</strong> ${senaryo1VergiTipi}</p>
                    <p><strong>Vergi Oranı:</strong> ${((senaryo1.yeniOran || 0) * 100).toFixed(2)}%</p>
                </div>
            </div>
            <div class="senaryo-detay-kart ${enIyiSenaryo === 2 ? 'kazanan' : ''}">
                ${enIyiSenaryo === 2 ? '<div class="senaryo-badge">🏆 Önerilen Senaryo</div>' : ''}
                <h4>Senaryo 2</h4>
                <div class="senaryo-bilgi">
                    <p><strong>Vergi Tipi:</strong> ${senaryo2VergiTipi}</p>
                    <p><strong>Vergi Oranı:</strong> ${((senaryo2.yeniOran || 0) * 100).toFixed(2)}%</p>
                </div>
            </div>
        </div>
        
        <!-- KPI Kartları -->
        <div class="kpi-kartlari">
            <div class="kpi-kart ${enIyiSenaryo === 1 ? 'success' : ''}">
                <div class="kpi-header">
                    <span class="kpi-icon">💰</span>
                    <span class="kpi-label">Senaryo 1 - Net Kâr</span>
                </div>
                <div class="kpi-deger">${senaryo1Kar.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</div>
                <div class="kpi-meta">USD</div>
            </div>
            
            <div class="kpi-kart ${enIyiSenaryo === 2 ? 'success' : ''}">
                <div class="kpi-header">
                    <span class="kpi-icon">💰</span>
                    <span class="kpi-label">Senaryo 2 - Net Kâr</span>
                </div>
                <div class="kpi-deger">${senaryo2Kar.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</div>
                <div class="kpi-meta">USD</div>
            </div>
            
            <div class="kpi-kart">
                <div class="kpi-header">
                    <span class="kpi-icon">📊</span>
                    <span class="kpi-label">Senaryo 1 - Toplam Maliyet</span>
                </div>
                <div class="kpi-deger">${senaryo1Maliyet.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</div>
                <div class="kpi-meta">USD</div>
            </div>
            
            <div class="kpi-kart">
                <div class="kpi-header">
                    <span class="kpi-icon">📊</span>
                    <span class="kpi-label">Senaryo 2 - Toplam Maliyet</span>
                </div>
                <div class="kpi-deger">${senaryo2Maliyet.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</div>
                <div class="kpi-meta">USD</div>
            </div>
            
            <div class="kpi-kart highlight">
                <div class="kpi-header">
                    <span class="kpi-icon">${karFarki > 0 ? '📈' : '📉'}</span>
                    <span class="kpi-label">Kâr Farkı</span>
                </div>
                <div class="kpi-deger" style="color: ${karFarki > 0 ? '#38a169' : '#e53e3e'};">
                    ${karFarki > 0 ? '+' : ''}${karFarki.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}
                </div>
                <div class="kpi-meta">USD (${karFarki > 0 ? '+' : ''}${karFarkiYuzde}%)</div>
                <div class="kpi-trend ${karFarki > 0 ? 'up' : 'down'}">
                    ${karFarki > 0 ? '↑ Senaryo 1 daha karlı' : '↓ Senaryo 2 daha karlı'}
                </div>
            </div>
        </div>
        
        <!-- Karşılaştırma Grafiği -->
        <div class="grafik-kart full-width" style="margin-top: 24px;">
            <div class="grafik-header">
                <h3>📊 Senaryo Karşılaştırması</h3>
                <p class="grafik-subtitle">Maliyet ve Kâr analizi - Mısır → Türkiye İhracat</p>
            </div>
            <canvas id="karsilastirma-grafik"></canvas>
        </div>
    `;
    
    container.style.display = 'block';
    
    // Grafik oluştur
    setTimeout(() => {
        karsilastirmaGrafikleriOlustur(senaryo1, senaryo2);
    }, 100);
}

/**
 * Karşılaştırma grafiklerini oluştur
 */
function karsilastirmaGrafikleriOlustur(senaryo1, senaryo2) {
    const ctx = document.getElementById('karsilastirma-grafik');
    if (!ctx) {
        console.warn('karsilastirma-grafik canvas bulunamadı');
        return;
    }
    
    // Güvenlik kontrolleri
    if (!senaryo1 || !senaryo1.yeniDurum || !senaryo2 || !senaryo2.yeniDurum) {
        console.warn('Senaryo verileri eksik, grafik oluşturulamadı');
        return;
    }
    
    if (karsilastirmaChart) {
        karsilastirmaChart.destroy();
    }
    
    const senaryo1Kar = senaryo1.yeniDurum.netKar || 0;
    const senaryo2Kar = senaryo2.yeniDurum.netKar || 0;
    const senaryo1Maliyet = senaryo1.yeniDurum.toplamMaliyet || 0;
    const senaryo2Maliyet = senaryo2.yeniDurum.toplamMaliyet || 0;
    const karFarki = senaryo1Kar - senaryo2Kar;
    
    karsilastirmaChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Senaryo 1', 'Senaryo 2'],
            datasets: [
                {
                    label: 'Toplam Maliyet (USD)',
                    data: [senaryo1Maliyet, senaryo2Maliyet],
                    backgroundColor: 'rgba(102, 126, 234, 0.7)',
                    borderColor: 'rgba(102, 126, 234, 1)',
                    borderWidth: 2,
                    borderRadius: 6,
                    yAxisID: 'y-cost'
                },
                {
                    label: 'Net Kâr (USD)',
                    data: [senaryo1Kar, senaryo2Kar],
                    backgroundColor: [
                        karFarki > 0 ? 'rgba(56, 161, 105, 0.8)' : 'rgba(229, 62, 62, 0.8)',
                        karFarki > 0 ? 'rgba(229, 62, 62, 0.8)' : 'rgba(56, 161, 105, 0.8)'
                    ],
                    borderColor: [
                        karFarki > 0 ? 'rgba(56, 161, 105, 1)' : 'rgba(229, 62, 62, 1)',
                        karFarki > 0 ? 'rgba(229, 62, 62, 1)' : 'rgba(56, 161, 105, 1)'
                    ],
                    borderWidth: 2,
                    borderRadius: 6,
                    yAxisID: 'y-profit'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true,
                    position: 'top',
                    labels: {
                        font: {
                            family: 'Source Sans Pro',
                            size: 13,
                            weight: '600'
                        },
                        padding: 15,
                        usePointStyle: true
                    }
                },
                tooltip: {
                    backgroundColor: 'rgba(0, 0, 0, 0.85)',
                    padding: 15,
                    titleFont: {
                        family: 'Source Sans Pro',
                        size: 14,
                        weight: '600'
                    },
                    bodyFont: {
                        family: 'Source Sans Pro',
                        size: 13
                    },
                    callbacks: {
                        label: function(context) {
                            let label = context.dataset.label || '';
                            if (label) {
                                label += ': ';
                            }
                            label += context.parsed.y.toLocaleString('tr-TR', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2
                            }) + ' USD';
                            return label;
                        }
                    }
                }
            },
            scales: {
                'y-cost': {
                    type: 'linear',
                    position: 'left',
                    beginAtZero: false,
                    title: {
                        display: true,
                        text: 'Maliyet (USD)',
                        font: {
                            family: 'Source Sans Pro',
                            size: 12,
                            weight: '600'
                        },
                        color: 'rgba(102, 126, 234, 1)'
                    },
                    grid: {
                        color: 'rgba(0, 0, 0, 0.05)'
                    },
                    ticks: {
                        font: {
                            family: 'Source Sans Pro',
                            size: 11
                        },
                        color: 'rgba(102, 126, 234, 1)',
                        callback: function(value) {
                            return value.toLocaleString('tr-TR') + ' USD';
                        }
                    }
                },
                'y-profit': {
                    type: 'linear',
                    position: 'right',
                    beginAtZero: false,
                    title: {
                        display: true,
                        text: 'Kâr (USD)',
                        font: {
                            family: 'Source Sans Pro',
                            size: 12,
                            weight: '600'
                        },
                        color: karFarki > 0 ? 'rgba(56, 161, 105, 1)' : 'rgba(229, 62, 62, 1)'
                    },
                    grid: {
                        drawOnChartArea: false
                    },
                    ticks: {
                        font: {
                            family: 'Source Sans Pro',
                            size: 11
                        },
                        color: karFarki > 0 ? 'rgba(56, 161, 105, 1)' : 'rgba(229, 62, 62, 1)',
                        callback: function(value) {
                            return value.toLocaleString('tr-TR') + ' USD';
                        }
                    }
                },
                x: {
                    grid: {
                        display: false
                    },
                    ticks: {
                        font: {
                            family: 'Source Sans Pro',
                            size: 12,
                            weight: '600'
                        },
                        color: '#2d3748'
                    }
                }
            }
        }
    });
}

// Global fonksiyonlar
window.simulasyonCalistir = simulasyonCalistir;
window.tabDegistir = tabDegistir;
window.karsilastirmaCalistir = karsilastirmaCalistir;

