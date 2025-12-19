/**
 * Sertifikasyon ve Kalite Yatırımı ROI Dashboard
 */

// Global değişkenler
let karsilastirmaData = null;
let karKarsilastirmaChart = null;
let maliyetGetiriChart = null;
let roiEgrisiChart = null;

/**
 * Sayfa yüklendiğinde
 */
document.addEventListener('DOMContentLoaded', () => {
    console.log('Sertifikasyon dashboard yüklendi');
    
    // Sertifika listesini yükle (ROI dropdown için)
    sertifikaListesiYukle();
    
    // İlk analizi çalıştır
    analiziGuncelle();
    
    // Event listeners
    document.getElementById('hesapla-btn').addEventListener('click', analiziGuncelle);
    document.getElementById('roi-sertifika-select').addEventListener('change', roiEgrisiGuncelle);
    
    // Enter tuşu ile de hesaplama yap
    document.getElementById('yillik-satis').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') analiziGuncelle();
    });
    document.getElementById('birim-fiyat').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') analiziGuncelle();
    });
});

/**
 * Sertifika listesini yükle (dropdown için)
 */
async function sertifikaListesiYukle() {
    try {
        const response = await fetch('/api/sertifika/liste');
        const result = await response.json();
        
        if (result.success && result.data) {
            const select = document.getElementById('roi-sertifika-select');
            select.innerHTML = result.data.map(s => 
                `<option value="${s.SertifikaID}">${s.StandartAdi}</option>`
            ).join('');
            
            // İlk sertifika seçili olarak ROI eğrisini yükle
            if (result.data.length > 0) {
                roiEgrisiGuncelle();
            }
        }
    } catch (error) {
        console.error('Sertifika listesi yükleme hatası:', error);
    }
}

/**
 * Ana analizi güncelle
 */
async function analiziGuncelle() {
    const yillikSatis = parseFloat(document.getElementById('yillik-satis').value) || 500;
    const birimFiyat = parseFloat(document.getElementById('birim-fiyat').value) || 2000;
    
    // Düz çilek gelirini göster
    const duzCilekGelir = yillikSatis * birimFiyat;
    document.getElementById('duz-cilek-gelir').textContent = 
        duzCilekGelir.toLocaleString('tr-TR', {maximumFractionDigits: 0}) + ' USD';
    
    try {
        const response = await fetch(`/api/sertifika/karsilastirma?yillikSatisTon=${yillikSatis}&birimFiyatUSD=${birimFiyat}`);
        
        if (!response.ok) {
            const errorText = await response.text();
            console.error('API hatası:', response.status, errorText);
            alert(`API hatası: ${response.status} - ${errorText}`);
            return;
        }
        
        const result = await response.json();
        
        if (!result.success) {
            console.error('API başarısız:', result.message || result.error);
            alert(`Hata: ${result.message || result.error || 'Bilinmeyen hata'}`);
            return;
        }
        
        if (result.data) {
            karsilastirmaData = result.data;
            
            // KPI'ları güncelle
            kpiGuncelle(result.data);
            
            // Tabloyu güncelle
            tabloGuncelle(result.data.karsilastirma);
            
            // Grafikleri güncelle
            karKarsilastirmaGrafigiOlustur(result.data.karsilastirma);
            maliyetGetiriGrafigiOlustur(result.data.karsilastirma);
            
            // Karar özetini oluştur
            kararOzetiOlustur(result.data);
            
            // Güncelleme zamanı
            const updateTimeEl = document.getElementById('update-time');
            if (updateTimeEl) {
                updateTimeEl.textContent = 
                    'Son güncelleme: ' + new Date().toLocaleTimeString('tr-TR');
            }
        } else {
            console.error('Veri bulunamadı:', result);
            alert('Analiz verisi alınamadı');
        }
    } catch (error) {
        console.error('Analiz hatası:', error);
        alert(`Analiz yapılırken hata oluştu: ${error.message}`);
    }
    
    // ROI eğrisini de güncelle
    roiEgrisiGuncelle();
}

/**
 * KPI kartlarını güncelle
 */
function kpiGuncelle(data) {
    const enKarli = data.enKarliSertifika;
    
    document.getElementById('en-karli-sertifika').textContent = enKarli ? enKarli.sertifikaAdi : '-';
    document.getElementById('max-ek-kar').textContent = enKarli 
        ? enKarli.netKar.toLocaleString('tr-TR', {maximumFractionDigits: 0}) + ' USD'
        : '-';
    document.getElementById('en-iyi-roi').textContent = enKarli 
        ? '%' + enKarli.roi.toFixed(1)
        : '-';
    document.getElementById('karli-sayi').textContent = 
        data.ozet.karliSertifikaSayisi + ' / ' + data.ozet.toplamSertifika;
}

/**
 * Tabloyu güncelle
 */
function tabloGuncelle(karsilastirma) {
    const tbody = document.getElementById('tablo-body');
    
    tbody.innerHTML = karsilastirma.map(s => `
        <tr>
            <td><strong>${s.sertifikaAdi}</strong></td>
            <td>${s.maliyet.toLocaleString('tr-TR')} USD</td>
            <td>%${s.fiyatPrimi.toFixed(0)}</td>
            <td>${s.ekGelirPerTon.toLocaleString('tr-TR')} USD</td>
            <td class="${s.netKar >= 0 ? 'kar-pozitif' : 'kar-negatif'}">
                ${s.netKar >= 0 ? '+' : ''}${s.netKar.toLocaleString('tr-TR')} USD
            </td>
            <td>${s.basaBasTon.toFixed(1)} ton</td>
            <td class="${s.roi >= 0 ? 'kar-pozitif' : 'kar-negatif'}">
                %${s.roi.toFixed(1)}
            </td>
            <td>
                <span class="oneri-badge ${s.oneriSeviyesi.toLowerCase()}">${s.oneriSeviyesi}</span>
            </td>
        </tr>
    `).join('');
}

/**
 * Net Kâr Karşılaştırma Grafiği
 */
function karKarsilastirmaGrafigiOlustur(karsilastirma) {
    const ctx = document.getElementById('kar-karsilastirma-chart');
    
    if (karKarsilastirmaChart) {
        karKarsilastirmaChart.destroy();
    }
    
    const labels = karsilastirma.map(s => s.sertifikaAdi);
    const netKarlar = karsilastirma.map(s => s.netKar);
    const renkler = netKarlar.map(k => k >= 0 ? 'rgba(72, 187, 120, 0.8)' : 'rgba(252, 129, 129, 0.8)');
    
    karKarsilastirmaChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Net Kâr (USD)',
                data: netKarlar,
                backgroundColor: renkler,
                borderColor: renkler.map(r => r.replace('0.8', '1')),
                borderWidth: 2,
                borderRadius: 6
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
                        label: (context) => {
                            const value = context.parsed.y;
                            return (value >= 0 ? '+' : '') + value.toLocaleString('tr-TR') + ' USD';
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    grid: {
                        color: 'rgba(255, 255, 255, 0.1)'
                    },
                    ticks: {
                        color: '#a0aec0',
                        callback: (value) => value.toLocaleString('tr-TR') + ' USD'
                    }
                },
                x: {
                    grid: {
                        display: false
                    },
                    ticks: {
                        color: '#a0aec0',
                        font: {
                            size: 10
                        }
                    }
                }
            }
        }
    });
}

/**
 * Maliyet vs Getiri Bubble Chart
 */
function maliyetGetiriGrafigiOlustur(karsilastirma) {
    const ctx = document.getElementById('maliyet-getiri-chart');
    
    if (maliyetGetiriChart) {
        maliyetGetiriChart.destroy();
    }
    
    const bubbleData = karsilastirma.map(s => ({
        x: s.maliyet,
        y: s.fiyatPrimi,
        r: Math.max(5, Math.min(25, Math.abs(s.roi) / 5)),
        label: s.sertifikaAdi,
        netKar: s.netKar
    }));
    
    maliyetGetiriChart = new Chart(ctx, {
        type: 'bubble',
        data: {
            datasets: [{
                label: 'Sertifikalar',
                data: bubbleData,
                backgroundColor: bubbleData.map(d => 
                    d.netKar >= 0 ? 'rgba(72, 187, 120, 0.6)' : 'rgba(252, 129, 129, 0.6)'
                ),
                borderColor: bubbleData.map(d => 
                    d.netKar >= 0 ? 'rgba(72, 187, 120, 1)' : 'rgba(252, 129, 129, 1)'
                ),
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
                        label: (context) => {
                            const d = context.raw;
                            return [
                                d.label,
                                `Maliyet: ${d.x.toLocaleString('tr-TR')} USD`,
                                `Fiyat Primi: %${d.y.toFixed(0)}`,
                                `Net Kâr: ${d.netKar >= 0 ? '+' : ''}${d.netKar.toLocaleString('tr-TR')} USD`
                            ];
                        }
                    }
                }
            },
            scales: {
                y: {
                    title: {
                        display: true,
                        text: 'Fiyat Primi (%)',
                        color: '#a0aec0'
                    },
                    grid: {
                        color: 'rgba(255, 255, 255, 0.1)'
                    },
                    ticks: {
                        color: '#a0aec0',
                        callback: (value) => '%' + value
                    }
                },
                x: {
                    title: {
                        display: true,
                        text: 'Sertifika Maliyeti (USD)',
                        color: '#a0aec0'
                    },
                    grid: {
                        color: 'rgba(255, 255, 255, 0.1)'
                    },
                    ticks: {
                        color: '#a0aec0',
                        callback: (value) => value.toLocaleString('tr-TR')
                    }
                }
            }
        }
    });
}

/**
 * ROI Eğrisini güncelle
 */
async function roiEgrisiGuncelle() {
    const sertifikaId = document.getElementById('roi-sertifika-select').value;
    const birimFiyat = parseFloat(document.getElementById('birim-fiyat').value) || 2000;
    
    if (!sertifikaId) return;
    
    try {
        const response = await fetch(`/api/sertifika/roi-egrisi?sertifikaId=${sertifikaId}&birimFiyatUSD=${birimFiyat}`);
        const result = await response.json();
        
        if (result.success && result.data) {
            roiEgrisiGrafigiOlustur(result.data);
            
            // Bilgileri güncelle
            document.getElementById('basa-bas-ton').textContent = result.data.basaBasTon.toFixed(1) + ' ton';
            document.getElementById('sertifika-maliyet').textContent = result.data.sertifika.maliyet.toLocaleString('tr-TR') + ' USD';
            
            const tonEkGelir = birimFiyat * (result.data.sertifika.fiyatPrimi / 100);
            document.getElementById('ton-ek-gelir').textContent = tonEkGelir.toLocaleString('tr-TR') + ' USD';
        }
    } catch (error) {
        console.error('ROI eğrisi hatası:', error);
    }
}

/**
 * ROI Eğrisi Grafiği
 */
function roiEgrisiGrafigiOlustur(data) {
    const ctx = document.getElementById('roi-egrisi-chart');
    
    if (roiEgrisiChart) {
        roiEgrisiChart.destroy();
    }
    
    const tonlar = data.egriVerisi.map(d => d.ton);
    const netKarlar = data.egriVerisi.map(d => d.netKar);
    
    // Başa baş noktası için gradient
    const gradientColors = netKarlar.map(k => k >= 0 ? 'rgba(72, 187, 120, 1)' : 'rgba(252, 129, 129, 1)');
    
    roiEgrisiChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: tonlar,
            datasets: [{
                label: 'Net Kâr (USD)',
                data: netKarlar,
                borderColor: '#f6ad55',
                backgroundColor: 'rgba(246, 173, 85, 0.1)',
                borderWidth: 3,
                fill: true,
                tension: 0.4,
                pointRadius: 5,
                pointBackgroundColor: gradientColors,
                pointBorderColor: '#fff',
                pointBorderWidth: 2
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
                        label: (context) => {
                            const value = context.parsed.y;
                            return `Net Kâr: ${value >= 0 ? '+' : ''}${value.toLocaleString('tr-TR')} USD`;
                        },
                        title: (context) => {
                            return `Satış: ${context[0].label} ton`;
                        }
                    }
                },
                annotation: {
                    annotations: {
                        line1: {
                            type: 'line',
                            yMin: 0,
                            yMax: 0,
                            borderColor: 'rgba(255, 255, 255, 0.5)',
                            borderWidth: 2,
                            borderDash: [5, 5],
                            label: {
                                content: 'Başa Baş Noktası',
                                enabled: true
                            }
                        }
                    }
                }
            },
            scales: {
                y: {
                    grid: {
                        color: 'rgba(255, 255, 255, 0.1)'
                    },
                    ticks: {
                        color: '#a0aec0',
                        callback: (value) => value.toLocaleString('tr-TR') + ' USD'
                    }
                },
                x: {
                    title: {
                        display: true,
                        text: 'Yıllık Satış (Ton)',
                        color: '#a0aec0'
                    },
                    grid: {
                        color: 'rgba(255, 255, 255, 0.1)'
                    },
                    ticks: {
                        color: '#a0aec0'
                    }
                }
            }
        }
    });
}

/**
 * Karar özeti oluştur
 */
function kararOzetiOlustur(data) {
    const ozetIcerik = document.getElementById('karar-ozeti-icerik');
    const yillikSatis = data.girisVerileri.yillikSatisTon;
    const enKarli = data.enKarliSertifika;
    const karlilar = data.karsilastirma.filter(s => s.karliMi);
    const zararlilar = data.karsilastirma.filter(s => !s.karliMi);
    
    let oneriHTML = '';
    
    if (karlilar.length === 0) {
        oneriHTML = `
            <p><strong>⚠️ Analiz Sonucu:</strong> Mevcut satış hacminizle (<span class="highlight-text">${yillikSatis} ton</span>) hiçbir sertifika karlı değildir.</p>
            <p>Sertifika yatırımı yapmadan önce satış hacminizi artırmanız önerilir.</p>
            <ul>
                ${data.karsilastirma.map(s => `
                    <li><strong>${s.sertifikaAdi}:</strong> Karlı olmak için en az <span class="danger-text">${s.basaBasTon.toFixed(0)} ton</span> satış gerekli</li>
                `).join('')}
            </ul>
            <div class="oneri-kutusu">
                <strong>💡 Öneri:</strong> Şu an için sertifika yatırımı yapmamanız, 
                önce pazar geliştirme ve satış hacmi artırma çalışmalarına odaklanmanız önerilir.
            </div>
        `;
    } else if (karlilar.length === data.karsilastirma.length) {
        oneriHTML = `
            <p><strong>✅ Analiz Sonucu:</strong> Mükemmel! Mevcut satış hacminizle (<span class="highlight-text">${yillikSatis} ton</span>) <span class="success-text">tüm sertifikalar karlıdır</span>.</p>
            <ul>
                ${karlilar.sort((a, b) => b.netKar - a.netKar).map((s, i) => `
                    <li>${i === 0 ? '🏆 ' : ''}<strong>${s.sertifikaAdi}:</strong> 
                        <span class="success-text">+${s.netKar.toLocaleString('tr-TR')} USD</span> net kâr, 
                        ROI: %${s.roi.toFixed(1)}</li>
                `).join('')}
            </ul>
            <div class="oneri-kutusu">
                <strong>💡 Öneri:</strong> <span class="highlight-text">${enKarli.sertifikaAdi}</span> sertifikası 
                en yüksek getiri sağlamaktadır. Bu sertifikayı alarak yıllık 
                <span class="success-text">+${enKarli.netKar.toLocaleString('tr-TR')} USD</span> ek kâr elde edebilirsiniz.
            </div>
        `;
    } else {
        oneriHTML = `
            <p><strong>📊 Analiz Sonucu:</strong> Mevcut satış hacminizle (<span class="highlight-text">${yillikSatis} ton</span>) 
            <span class="success-text">${karlilar.length} sertifika karlı</span>, 
            <span class="danger-text">${zararlilar.length} sertifika zararlıdır</span>.</p>
            
            <p><strong>✅ Karlı Sertifikalar:</strong></p>
            <ul>
                ${karlilar.sort((a, b) => b.netKar - a.netKar).map((s, i) => `
                    <li>${i === 0 ? '🏆 ' : ''}<strong>${s.sertifikaAdi}:</strong> 
                        <span class="success-text">+${s.netKar.toLocaleString('tr-TR')} USD</span> net kâr</li>
                `).join('')}
            </ul>
            
            <p><strong>❌ Zararlı Sertifikalar:</strong></p>
            <ul>
                ${zararlilar.map(s => `
                    <li><strong>${s.sertifikaAdi}:</strong> 
                        <span class="danger-text">${s.netKar.toLocaleString('tr-TR')} USD</span> zarar 
                        (karlı olmak için ${s.basaBasTon.toFixed(0)} ton gerekli)</li>
                `).join('')}
            </ul>
            
            <div class="oneri-kutusu">
                <strong>💡 Öneri:</strong> <span class="highlight-text">${enKarli.sertifikaAdi}</span> sertifikası 
                şu anki satış hacminiz için en uygun seçenektir. Bu sertifikayı alarak yıllık 
                <span class="success-text">+${enKarli.netKar.toLocaleString('tr-TR')} USD</span> ek kâr elde edebilirsiniz.
            </div>
        `;
    }
    
    ozetIcerik.innerHTML = oneriHTML;
}

