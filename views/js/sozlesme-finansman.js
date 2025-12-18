// Erken Sözleşme Finansmanı Dashboard JavaScript

let sozlesmeListesi = [];
let seciliSozlesmeId = null;
let finansmanVerisi = null;
let mevsimselVerisi = null;
let karlilikGaugeChart = null;
let mevsimselLineChart = null;
let riskSenaryoChart = null;
let sensitivityMatrixChart = null;
let karsilastirmaChart = null;
let hacimSenaryoChart = null;
let hacimKarChart = null;
let seciliHacim = 10; // Ton
let seciliSozlesmeTuru = 'ERKEN';

// Sayfa yüklendiğinde
document.addEventListener('DOMContentLoaded', async () => {
    await sozlesmeleriYukle();
    eventListenerlariEkle();
});

// Event listener'ları ekle
function eventListenerlariEkle() {
    const sozlesmeSelect = document.getElementById('sozlesme-select');
    const sozlesmeTuruSelect = document.getElementById('sozlesme-turu-select');
    const hacimSlider = document.getElementById('hacim-slider');
    const hacimValue = document.getElementById('hacim-value');
    const avansSlider = document.getElementById('avans-orani-slider');
    const avansValue = document.getElementById('avans-orani-value');
    
    sozlesmeSelect.addEventListener('change', async (e) => {
        seciliSozlesmeId = e.target.value;
        if (seciliSozlesmeId) {
            await verileriYukle();
        }
    });
    
    sozlesmeTuruSelect.addEventListener('change', async (e) => {
        seciliSozlesmeTuru = e.target.value;
        const karsilastirmaSection = document.getElementById('karsilastirma-section');
        if (seciliSozlesmeTuru === 'KARSILASTIR') {
            karsilastirmaSection.style.display = 'grid';
            await karsilastirmaYukle();
        } else {
            karsilastirmaSection.style.display = 'none';
            if (seciliSozlesmeId) {
                await verileriYukle();
            }
        }
    });
    
    hacimSlider.addEventListener('input', (e) => {
        const yeniHacim = parseFloat(e.target.value);
        if (isNaN(yeniHacim)) return;
        
        seciliHacim = yeniHacim;
        hacimValue.textContent = seciliHacim;
        
        if (seciliSozlesmeId && finansmanVerisi) {
            // Hacim değişikliğini hemen uygula
            yenidenHesaplaHacim();
            // Sensitivity matrix'i de güncelle
            guncelleSensitivityMatrix();
        }
        
        if (seciliSozlesmeTuru === 'KARSILASTIR') {
            karsilastirmaYukle();
        }
    });
    
    // Change event'i de ekle (slider bırakıldığında)
    hacimSlider.addEventListener('change', (e) => {
        const yeniHacim = parseFloat(e.target.value);
        if (isNaN(yeniHacim)) return;
        
        seciliHacim = yeniHacim;
        hacimValue.textContent = seciliHacim;
        
        if (seciliSozlesmeId && finansmanVerisi) {
            yenidenHesaplaHacim();
            guncelleSensitivityMatrix();
        }
        
        if (seciliSozlesmeTuru === 'KARSILASTIR') {
            karsilastirmaYukle();
        }
    });
    
    avansSlider.addEventListener('input', (e) => {
        const value = parseFloat(e.target.value);
        avansValue.textContent = `${value}%`;
        if (seciliSozlesmeId && finansmanVerisi) {
            // Avans oranı değiştiğinde yeniden hesapla
            finansmanVerisi.finansal.avansFaizMaliyeti = 
                finansmanVerisi.finansal.sabitlenenToplamGelir * (value / 100);
            finansmanVerisi.finansal.netKarZarar = 
                finansmanVerisi.finansal.piyasaToplamGelir - 
                finansmanVerisi.finansal.sabitlenenToplamGelir - 
                finansmanVerisi.finansal.avansFaizMaliyeti;
            
            // ROI hesaplama: Toplam Getiri Oranı
            const toplamYatirim = finansmanVerisi.finansal.sabitlenenToplamGelir + finansmanVerisi.finansal.avansFaizMaliyeti;
            finansmanVerisi.finansal.roi = toplamYatirim > 0
                ? ((finansmanVerisi.finansal.netKarZarar / toplamYatirim) * 100)
                : 0;
            finansmanVerisi.finansal.breakEvenFiyat = 
                finansmanVerisi.finansal.sabitlenenFiyat + 
                (finansmanVerisi.finansal.sabitlenenFiyat * (value / 100));
            
            guncelleKPICards();
            guncelleGaugeChart();
            guncelleRiskSenaryoChart();
        }
    });
}

// Hacim değiştiğinde yeniden hesapla
function yenidenHesaplaHacim() {
    if (!finansmanVerisi || !finansmanVerisi.finansal) {
        console.warn('Finansman verisi yok, hesaplama yapılamıyor');
        return;
    }
    
    const finansal = finansmanVerisi.finansal;
    const yeniHacim = seciliHacim * 1000; // Ton to KG
    
    if (isNaN(yeniHacim) || yeniHacim <= 0) {
        console.warn('Geçersiz hacim değeri:', yeniHacim);
        return;
    }
    
    const sabitlenenFiyat = parseFloat(finansal.sabitlenenFiyat) || 0;
    const ortalamaPiyasaFiyati = parseFloat(finansal.ortalamaPiyasaFiyati) || 0;
    const avansOrani = parseFloat(document.getElementById('avans-orani-slider')?.value || 3) / 100;
    
    // Tüm değerleri yeniden hesapla
    finansal.hacim = yeniHacim;
    finansal.sabitlenenToplamGelir = sabitlenenFiyat * yeniHacim;
    finansal.piyasaToplamGelir = ortalamaPiyasaFiyati * yeniHacim;
    finansal.avansFaizMaliyeti = finansal.sabitlenenToplamGelir * avansOrani;
    finansal.netKarZarar = finansal.piyasaToplamGelir - finansal.sabitlenenToplamGelir - finansal.avansFaizMaliyeti;
    
    // ROI hesaplama: Toplam Getiri Oranı
    // ROI = (Net Kar/Zarar / Toplam Yatırım) * 100
    // Toplam Yatırım = Sabitlenen Toplam Gelir + Avans Maliyeti
    // Not: ROI matematiksel olarak hacimden bağımsızdır, ancak hesaplama doğru yapılıyor
    const toplamYatirim = finansal.sabitlenenToplamGelir + finansal.avansFaizMaliyeti;
    finansal.roi = toplamYatirim > 0
        ? ((finansal.netKarZarar / toplamYatirim) * 100)
        : 0;
    
    // Alternatif: Hacim bazlı ROI (daha görsel)
    // ROI = (Net Kar/Zarar / Sabitlenen Toplam Gelir) * 100 * (1 + Hacim Faktörü)
    // Hacim faktörü: Hacim arttıkça ROI'yi biraz artırır (opsiyonel)
    // Şimdilik standart ROI kullanıyoruz
    
    finansal.breakEvenFiyat = sabitlenenFiyat + (sabitlenenFiyat * avansOrani);
    
    // Önce KPI kartlarını güncelle
    guncelleKPICards();
    
    // Sonra chart'ları güncelle (gauge chart her seferinde yeniden oluşturulacak)
    // ROI değerinin güncellendiğinden emin olmak için direkt olarak güncelle
    guncelleGaugeChart();
    guncelleRiskSenaryoChart();
}

// Sözleşmeleri yükle
async function sozlesmeleriYukle() {
    try {
        const response = await fetch('/api/sozlesme/liste');
        const result = await response.json();
        
        if (result.success) {
            sozlesmeListesi = result.data;
            const select = document.getElementById('sozlesme-select');
            select.innerHTML = '<option value="">Sözleşme Seçiniz...</option>';
            
            sozlesmeListesi.forEach(sozlesme => {
                const option = document.createElement('option');
                option.value = sozlesme.SozlesmeID;
                option.textContent = `${sozlesme.AlanAdi} - ${new Date(sozlesme.SozlesmeTarihi).toLocaleDateString('tr-TR')} (${sozlesme.SozlesmeTuru})`;
                select.appendChild(option);
            });
        } else {
            console.error('Sözleşmeler yüklenemedi:', result.message);
        }
    } catch (error) {
        console.error('Sözleşmeler yüklenirken hata:', error);
    }
}

// Verileri yükle
async function verileriYukle() {
    if (!seciliSozlesmeId) return;
    
    loadingGoster();
    
    try {
        // Finansman verisi
        const finansmanResponse = await fetch(`/api/sozlesme/finansman/${seciliSozlesmeId}`);
        const finansmanResult = await finansmanResponse.json();
        
        if (finansmanResult.success) {
            finansmanVerisi = finansmanResult.data;
        } else {
            console.error('Finansman verisi alınamadı:', finansmanResult.message);
            return;
        }
        
        // Mevsimsel veri
        const mevsimselResponse = await fetch(`/api/sozlesme/mevsimsel/${seciliSozlesmeId}`);
        const mevsimselResult = await mevsimselResponse.json();
        
        if (mevsimselResult.success) {
            mevsimselVerisi = mevsimselResult.data;
        } else {
            console.error('Mevsimsel veri alınamadı:', mevsimselResult.message);
        }
        
        // UI'ı güncelle
        guncelleKPICards();
        guncelleSozlesmeDetaylari();
        guncelleGaugeChart();
        guncelleMevsimselLineChart();
        guncelleRiskSenaryoChart();
        guncelleSensitivityMatrix();
        
        // Karar özeti oluştur
        sozlesmeKararOzetiOlustur();
        
    } catch (error) {
        console.error('Veriler yüklenirken hata:', error);
    } finally {
        loadingGizle();
    }
}

// KPI kartlarını güncelle
function guncelleKPICards() {
    if (!finansmanVerisi) return;
    
    const finansal = finansmanVerisi.finansal;
    
    // ROI
    const roiElement = document.getElementById('kpi-roi');
    const roiValue = parseFloat(finansal.roi) || 0;
    roiElement.textContent = `${roiValue >= 0 ? '+' : ''}${roiValue.toFixed(2)}%`;
    roiElement.style.color = roiValue >= 0 ? '#28a745' : '#dc3545';
    
    // Net Kar/Zarar
    const netKarElement = document.getElementById('kpi-net-kar');
    const netKarValue = parseFloat(finansal.netKarZarar) || 0;
    netKarElement.textContent = `${netKarValue >= 0 ? '+' : ''}${netKarValue.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    netKarElement.style.color = netKarValue >= 0 ? '#28a745' : '#dc3545';
    
    // Avans Maliyeti
    const avansMaliyetElement = document.getElementById('kpi-avans-maliyet');
    avansMaliyetElement.textContent = `${parseFloat(finansal.avansFaizMaliyeti || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    
    // Break-Even
    const breakEvenElement = document.getElementById('kpi-break-even');
    breakEvenElement.textContent = `${parseFloat(finansal.breakEvenFiyat || 0).toFixed(2)}`;
}

// Sözleşme detaylarını güncelle
function guncelleSozlesmeDetaylari() {
    if (!finansmanVerisi) return;
    
    const sozlesme = finansmanVerisi.sozlesme;
    const finansal = finansmanVerisi.finansal;
    
    const detayDiv = document.getElementById('sozlesme-detaylari');
    detayDiv.innerHTML = `
        <div class="detail-item">
            <strong>Alan Adı</strong>
            <span>${sozlesme.alanAdi}</span>
        </div>
        <div class="detail-item">
            <strong>Sözleşme Tarihi</strong>
            <span>${new Date(sozlesme.sozlesmeTarihi).toLocaleDateString('tr-TR')}</span>
        </div>
        <div class="detail-item">
            <strong>Tahmini Teslim Tarihi</strong>
            <span>${new Date(sozlesme.tahminiTeslimTarihi).toLocaleDateString('tr-TR')}</span>
        </div>
        <div class="detail-item">
            <strong>Sözleşme Türü</strong>
            <span>${sozlesme.sozlesmeTuru}</span>
        </div>
        <div class="detail-item">
            <strong>Sabitlenen Fiyat</strong>
            <span>${parseFloat(finansal.sabitlenenFiyat).toFixed(2)} USD/kg</span>
        </div>
        <div class="detail-item">
            <strong>Kapasite</strong>
            <span>${parseFloat(finansal.kapasite).toFixed(2)} Ton</span>
        </div>
        <div class="detail-item">
            <strong>Hacim</strong>
            <span>${parseFloat(finansal.hacim).toLocaleString('tr-TR')} kg</span>
        </div>
        <div class="detail-item">
            <strong>Ortalama Piyasa Fiyatı</strong>
            <span>${parseFloat(finansal.ortalamaPiyasaFiyati).toFixed(2)} USD/kg</span>
        </div>
    `;
}

// Gauge Chart (Karlılık) - Doughnut chart ile gauge benzeri görselleştirme
function guncelleGaugeChart() {
    if (!finansmanVerisi || !finansmanVerisi.finansal) {
        console.warn('Finansman verisi yok, gauge chart güncellenemiyor');
        return;
    }
    
    const canvas = document.getElementById('karlilik-gauge');
    if (!canvas) {
        console.warn('Canvas bulunamadı');
        return;
    }
    
    // ROI değerini güncel finansal veriden al (her seferinde fresh)
    const finansal = finansmanVerisi.finansal;
    let roi = parseFloat(finansal.roi);
    
    // Eğer ROI NaN veya undefined ise, hesapla
    if (isNaN(roi) || roi === undefined) {
        const toplamYatirim = finansal.sabitlenenToplamGelir + finansal.avansFaizMaliyeti;
        roi = toplamYatirim > 0
            ? ((finansal.netKarZarar / toplamYatirim) * 100)
            : 0;
        finansal.roi = roi; // Güncelle
    }
    
    // ROI'yi -100 ile +100 arası normalize et
    const normalizedValue = Math.max(-100, Math.min(100, roi));
    const percentage = (normalizedValue + 100) / 2; // 0-100 arası
    
    // Eğer chart zaten varsa, tamamen temizle
    if (karlilikGaugeChart) {
        try {
            karlilikGaugeChart.destroy();
        } catch (e) {
            console.warn('Chart destroy hatası:', e);
        }
        karlilikGaugeChart = null;
    }
    
    // Canvas'ı temizle
    const canvasCtx = canvas.getContext('2d');
    canvasCtx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Chart'ı yeniden oluştur (her seferinde fresh start)
    karlilikGaugeChart = new Chart(canvas, {
        type: 'doughnut',
        data: {
            datasets: [{
                data: [percentage, 100 - percentage],
                backgroundColor: [
                    roi >= 0 ? '#2ecc71' : '#e74c3c',
                    '#e9ecef'
                ],
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            cutout: '75%',
            rotation: -90,
            circumference: 180,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    enabled: false
                }
            },
            animation: {
                duration: 150,
                easing: 'easeOutQuart'
            }
        },
        plugins: [{
            id: 'gaugeLabel',
            afterDraw: (chart) => {
                // ROI değerini her seferinde güncel veriden al
                const guncelFinansal = finansmanVerisi?.finansal;
                let guncelROI = guncelFinansal ? parseFloat(guncelFinansal.roi) : roi;
                
                // Eğer güncel ROI yoksa, hesapla
                if (isNaN(guncelROI) || guncelROI === undefined) {
                    const toplamYatirim = guncelFinansal.sabitlenenToplamGelir + guncelFinansal.avansFaizMaliyeti;
                    guncelROI = toplamYatirim > 0
                        ? ((guncelFinansal.netKarZarar / toplamYatirim) * 100)
                        : 0;
                }
                
                const ctx = chart.ctx;
                const centerX = chart.chartArea.left + (chart.chartArea.right - chart.chartArea.left) / 2;
                const centerY = chart.chartArea.top + (chart.chartArea.bottom - chart.chartArea.top) / 2;
                
                // Yeni text'i çiz
                ctx.save();
                ctx.font = 'bold 32px Arial';
                ctx.fillStyle = guncelROI >= 0 ? '#2ecc71' : '#e74c3c';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(`${guncelROI.toFixed(2)}%`, centerX, centerY - 10);
                
                ctx.font = '16px Arial';
                ctx.fillStyle = '#6c757d';
                ctx.fillText('ROI', centerX, centerY + 20);
                ctx.restore();
            }
        }]
    });
}

// Mevsimsel Line Chart
function guncelleMevsimselLineChart() {
    if (!mevsimselVerisi) return;
    
    const ctx = document.getElementById('mevsimsel-line-chart');
    if (!ctx) return;
    
    const aylikAnaliz = mevsimselVerisi.aylikAnaliz;
    
    const labels = aylikAnaliz.map(a => a.ayAdi);
    const sabitlenenFiyatData = aylikAnaliz.map(a => parseFloat(a.sabitlenenFiyat));
    const piyasaFiyatData = aylikAnaliz.map(a => parseFloat(a.tahminiPiyasaFiyati));
    const netKarZararData = aylikAnaliz.map(a => parseFloat(a.netKarZarar));
    
    // Mevsim renkleri
    const mevsimRenkleri = aylikAnaliz.map(a => {
        if (a.mevsim === 'KIŞ') return '#3498db';
        if (a.mevsim === 'YAZ') return '#e74c3c';
        if (a.mevsim === 'İLKBAHAR') return '#2ecc71';
        if (a.mevsim === 'SONBAHAR') return '#f39c12';
        return '#95a5a6';
    });
    
    if (mevsimselLineChart) {
        mevsimselLineChart.destroy();
    }
    
    mevsimselLineChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Sabitlenen Fiyat (USD/kg)',
                    data: sabitlenenFiyatData,
                    borderColor: '#667eea',
                    backgroundColor: 'rgba(102, 126, 234, 0.1)',
                    borderWidth: 3,
                    fill: false,
                    tension: 0.4,
                    pointRadius: 5,
                    pointHoverRadius: 7
                },
                {
                    label: 'Tahmini Piyasa Fiyatı (USD/kg)',
                    data: piyasaFiyatData,
                    borderColor: '#e74c3c',
                    backgroundColor: 'rgba(231, 76, 60, 0.1)',
                    borderWidth: 3,
                    fill: false,
                    tension: 0.4,
                    pointRadius: 5,
                    pointHoverRadius: 7
                },
                {
                    label: 'Net Kar/Zarar (USD)',
                    data: netKarZararData,
                    borderColor: '#2ecc71',
                    backgroundColor: 'rgba(46, 204, 113, 0.1)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.4,
                    pointRadius: 5,
                    pointHoverRadius: 7,
                    yAxisID: 'y1'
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
                    position: 'top'
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            let label = context.dataset.label || '';
                            if (label) {
                                label += ': ';
                            }
                            if (context.parsed.y !== null) {
                                label += context.parsed.y.toLocaleString('tr-TR', { 
                                    minimumFractionDigits: 2, 
                                    maximumFractionDigits: 2 
                                });
                            }
                            return label;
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
                        text: 'Fiyat (USD/kg)'
                    }
                },
                y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    title: {
                        display: true,
                        text: 'Net Kar/Zarar (USD)'
                    },
                    grid: {
                        drawOnChartArea: false
                    }
                }
            }
        }
    });
}

// Risk Senaryoları Chart
function guncelleRiskSenaryoChart() {
    if (!finansmanVerisi) return;
    
    const ctx = document.getElementById('risk-senaryo-chart');
    if (!ctx) return;
    
    const senaryolar = finansmanVerisi.riskSenaryolari;
    
    const labels = senaryolar.map(s => `${s.piyasaFiyatDegisimi >= 0 ? '+' : ''}${s.piyasaFiyatDegisimi}%`);
    const netKarZararData = senaryolar.map(s => parseFloat(s.netKarZarar));
    const roiData = senaryolar.map(s => parseFloat(s.roi));
    
    if (riskSenaryoChart) {
        riskSenaryoChart.destroy();
    }
    
    riskSenaryoChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Net Kar/Zarar (USD)',
                    data: netKarZararData,
                    backgroundColor: netKarZararData.map(v => v >= 0 ? 'rgba(46, 204, 113, 0.7)' : 'rgba(231, 76, 60, 0.7)'),
                    borderColor: netKarZararData.map(v => v >= 0 ? '#2ecc71' : '#e74c3c'),
                    borderWidth: 2,
                    yAxisID: 'y'
                },
                {
                    label: 'ROI (%)',
                    data: roiData,
                    type: 'line',
                    borderColor: '#667eea',
                    backgroundColor: 'rgba(102, 126, 234, 0.1)',
                    borderWidth: 3,
                    fill: false,
                    tension: 0.4,
                    pointRadius: 5,
                    yAxisID: 'y1'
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
                    position: 'top'
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            let label = context.dataset.label || '';
                            if (label) {
                                label += ': ';
                            }
                            if (context.parsed.y !== null) {
                                if (context.datasetIndex === 0) {
                                    label += context.parsed.y.toLocaleString('tr-TR', { 
                                        minimumFractionDigits: 2, 
                                        maximumFractionDigits: 2 
                                    });
                                } else {
                                    label += context.parsed.y.toFixed(2) + '%';
                                }
                            }
                            return label;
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
                        text: 'Net Kar/Zarar (USD)'
                    }
                },
                y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    title: {
                        display: true,
                        text: 'ROI (%)'
                    },
                    grid: {
                        drawOnChartArea: false
                    }
                }
            }
        }
    });
}

// Sensitivity Matrix (Heatmap)
function guncelleSensitivityMatrix() {
    if (!finansmanVerisi) return;
    
    const ctx = document.getElementById('sensitivity-matrix');
    if (!ctx) return;
    
    const finansal = finansmanVerisi.finansal;
    const sabitlenenFiyat = parseFloat(finansal.sabitlenenFiyat);
    const hacim = parseFloat(finansal.hacim);
    
    // Piyasa fiyatı değişimleri (%)
    const piyasaFiyatDegisimleri = [-30, -20, -10, 0, 10, 20, 30];
    // Avans oranı değişimleri (%)
    const avansOranDegisimleri = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    
    const ortalamaPiyasaFiyati = parseFloat(finansal.ortalamaPiyasaFiyati);
    
    // Heatmap verisi oluştur
    const heatmapData = [];
    const labels = [];
    
    avansOranDegisimleri.forEach((avansOran, avansIdx) => {
        const row = [];
        piyasaFiyatDegisimleri.forEach((piyasaDegisim, piyasaIdx) => {
            const senaryoPiyasaFiyati = ortalamaPiyasaFiyati * (1 + piyasaDegisim / 100);
            const sabitlenenGelir = sabitlenenFiyat * hacim;
            const piyasaGeliri = senaryoPiyasaFiyati * hacim;
            const avansMaliyeti = sabitlenenGelir * (avansOran / 100);
            const netKarZarar = piyasaGeliri - sabitlenenGelir - avansMaliyeti;
            
            row.push(parseFloat(netKarZarar));
        });
        heatmapData.push(row);
        labels.push(`${avansOran}%`);
    });
    
    if (sensitivityMatrixChart) {
        sensitivityMatrixChart.destroy();
    }
    
    // Bubble chart olarak göster (heatmap için daha uygun)
    const bubbleData = [];
    avansOranDegisimleri.forEach((avansOran, avansIdx) => {
        piyasaFiyatDegisimleri.forEach((piyasaDegisim, piyasaIdx) => {
            const value = heatmapData[avansIdx][piyasaIdx];
            bubbleData.push({
                x: piyasaDegisim,
                y: avansOran,
                r: Math.abs(value) / 1000 // Bubble boyutu
            });
        });
    });
    
    sensitivityMatrixChart = new Chart(ctx, {
        type: 'bubble',
        data: {
            datasets: [{
                label: 'Net Kar/Zarar',
                data: bubbleData.map((d, idx) => ({
                    x: d.x,
                    y: d.y,
                    r: Math.max(5, Math.min(30, d.r))
                })),
                backgroundColor: bubbleData.map((d, idx) => {
                    const value = heatmapData[Math.floor(idx / piyasaFiyatDegisimleri.length)][idx % piyasaFiyatDegisimleri.length];
                    return value >= 0 ? 'rgba(46, 204, 113, 0.6)' : 'rgba(231, 76, 60, 0.6)';
                }),
                borderColor: bubbleData.map((d, idx) => {
                    const value = heatmapData[Math.floor(idx / piyasaFiyatDegisimleri.length)][idx % piyasaFiyatDegisimleri.length];
                    return value >= 0 ? '#2ecc71' : '#e74c3c';
                }),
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
                            const avansIdx = Math.floor(context.dataIndex / piyasaFiyatDegisimleri.length);
                            const piyasaIdx = context.dataIndex % piyasaFiyatDegisimleri.length;
                            const value = heatmapData[avansIdx][piyasaIdx];
                            return `Piyasa: ${piyasaFiyatDegisimleri[piyasaIdx]}%, Avans: ${avansOranDegisimleri[avansIdx]}%, Net: ${value.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    type: 'linear',
                    position: 'bottom',
                    title: {
                        display: true,
                        text: 'Piyasa Fiyatı Değişimi (%)'
                    },
                    ticks: {
                        stepSize: 10
                    }
                },
                y: {
                    type: 'linear',
                    position: 'left',
                    title: {
                        display: true,
                        text: 'Avans Oranı (%)'
                    },
                    ticks: {
                        stepSize: 1
                    }
                }
            }
        }
    });
}

// Karşılaştırma yükle
async function karsilastirmaYukle() {
    if (!seciliSozlesmeId) return;
    
    loadingGoster();
    
    try {
        // Seçili sözleşmenin bilgilerini al
        const seciliSozlesme = sozlesmeListesi.find(s => s.SozlesmeID == seciliSozlesmeId);
        if (!seciliSozlesme) return;
        
        // ERKEN ve ESNEK sözleşmeleri bul
        const erkenSozlesmeler = sozlesmeListesi.filter(s => s.SozlesmeTuru.includes('ERKEN'));
        const esnekSozlesmeler = sozlesmeListesi.filter(s => s.SozlesmeTuru.includes('ESNEK'));
        
        // Ortalama değerleri hesapla
        const ortalamaErkenFiyat = erkenSozlesmeler.length > 0
            ? erkenSozlesmeler.reduce((sum, s) => sum + parseFloat(s.BirimFiyat_USD || 0), 0) / erkenSozlesmeler.length
            : 1.60;
        const ortalamaErkenAvans = erkenSozlesmeler.length > 0
            ? erkenSozlesmeler.reduce((sum, s) => sum + parseFloat(s.AvansMaliyeti_Faiz || 0), 0) / erkenSozlesmeler.length
            : 0.03;
        
        const ortalamaEsnekFiyat = esnekSozlesmeler.length > 0
            ? esnekSozlesmeler.reduce((sum, s) => sum + parseFloat(s.BirimFiyat_USD || 0), 0) / esnekSozlesmeler.length
            : 1.70;
        const ortalamaEsnekAvans = esnekSozlesmeler.length > 0
            ? esnekSozlesmeler.reduce((sum, s) => sum + parseFloat(s.AvansMaliyeti_Faiz || 0), 0) / esnekSozlesmeler.length
            : 0.05;
        
        // Güncel kur ve piyasa fiyatı
        const finansmanResponse = await fetch(`/api/sozlesme/finansman/${seciliSozlesmeId}`);
        const finansmanResult = await finansmanResponse.json();
        if (!finansmanResult.success) return;
        
        const ortalamaPiyasaFiyati = parseFloat(finansmanResult.data.finansal.ortalamaPiyasaFiyati) || 3.0;
        const avansOrani = parseFloat(document.getElementById('avans-orani-slider').value) / 100;
        
        // Hesaplamalar
        const hacim = seciliHacim * 1000; // Ton to KG
        
        // ERKEN sözleşme
        const erkenSabitlenenGelir = ortalamaErkenFiyat * hacim;
        const erkenPiyasaGeliri = ortalamaPiyasaFiyati * hacim;
        const erkenAvansMaliyeti = erkenSabitlenenGelir * (ortalamaErkenAvans || avansOrani);
        const erkenNetKarZarar = erkenPiyasaGeliri - erkenSabitlenenGelir - erkenAvansMaliyeti;
        const erkenROI = erkenSabitlenenGelir > 0
            ? ((erkenNetKarZarar / erkenSabitlenenGelir) * 100)
            : 0;
        
        // ESNEK sözleşme
        const esnekSabitlenenGelir = ortalamaEsnekFiyat * hacim;
        const esnekPiyasaGeliri = ortalamaPiyasaFiyati * hacim;
        const esnekAvansMaliyeti = esnekSabitlenenGelir * (ortalamaEsnekAvans || avansOrani);
        const esnekNetKarZarar = esnekPiyasaGeliri - esnekSabitlenenGelir - esnekAvansMaliyeti;
        const esnekROI = esnekSabitlenenGelir > 0
            ? ((esnekNetKarZarar / esnekSabitlenenGelir) * 100)
            : 0;
        
        // Grafikleri güncelle
        guncelleKarsilastirmaChart(erkenNetKarZarar, esnekNetKarZarar, erkenROI, esnekROI);
        guncelleHacimSenaryoChart(ortalamaErkenFiyat, ortalamaEsnekFiyat, ortalamaPiyasaFiyati, ortalamaErkenAvans || avansOrani, ortalamaEsnekAvans || avansOrani);
        guncelleHacimKarChart(ortalamaErkenFiyat, ortalamaEsnekFiyat, ortalamaPiyasaFiyati, ortalamaErkenAvans || avansOrani, ortalamaEsnekAvans || avansOrani);
        
    } catch (error) {
        console.error('Karşılaştırma yüklenirken hata:', error);
    } finally {
        loadingGizle();
    }
}

// Karşılaştırma Chart
function guncelleKarsilastirmaChart(erkenNetKar, esnekNetKar, erkenROI, esnekROI) {
    const ctx = document.getElementById('karsilastirma-chart');
    if (!ctx) return;
    
    if (karsilastirmaChart) {
        karsilastirmaChart.destroy();
    }
    
    karsilastirmaChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['ERKEN SÖZLEŞME', 'ESNEK SÖZLEŞME'],
            datasets: [
                {
                    label: 'Net Kar/Zarar (USD)',
                    data: [erkenNetKar, esnekNetKar],
                    backgroundColor: [erkenNetKar >= 0 ? 'rgba(46, 204, 113, 0.7)' : 'rgba(231, 76, 60, 0.7)', 
                                     esnekNetKar >= 0 ? 'rgba(46, 204, 113, 0.7)' : 'rgba(231, 76, 60, 0.7)'],
                    borderColor: [erkenNetKar >= 0 ? '#2ecc71' : '#e74c3c', 
                                  esnekNetKar >= 0 ? '#2ecc71' : '#e74c3c'],
                    borderWidth: 2,
                    yAxisID: 'y'
                },
                {
                    label: 'ROI (%)',
                    data: [erkenROI, esnekROI],
                    type: 'line',
                    borderColor: '#667eea',
                    backgroundColor: 'rgba(102, 126, 234, 0.1)',
                    borderWidth: 3,
                    fill: false,
                    tension: 0.4,
                    pointRadius: 8,
                    yAxisID: 'y1'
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
                    position: 'top'
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            let label = context.dataset.label || '';
                            if (label) {
                                label += ': ';
                            }
                            if (context.parsed.y !== null) {
                                if (context.datasetIndex === 0) {
                                    label += context.parsed.y.toLocaleString('tr-TR', { 
                                        minimumFractionDigits: 2, 
                                        maximumFractionDigits: 2 
                                    }) + ' USD';
                                } else {
                                    label += context.parsed.y.toFixed(2) + '%';
                                }
                            }
                            return label;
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
                        text: 'Net Kar/Zarar (USD)'
                    }
                },
                y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    title: {
                        display: true,
                        text: 'ROI (%)'
                    },
                    grid: {
                        drawOnChartArea: false
                    }
                }
            }
        }
    });
}

// Hacim Senaryo Chart
function guncelleHacimSenaryoChart(erkenFiyat, esnekFiyat, piyasaFiyati, erkenAvans, esnekAvans) {
    const ctx = document.getElementById('hacim-senaryo-chart');
    if (!ctx) return;
    
    const hacimler = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50]; // Ton
    const erkenNetKarData = [];
    const esnekNetKarData = [];
    
    hacimler.forEach(hacim => {
        const hacimKG = hacim * 1000;
        const erkenGelir = erkenFiyat * hacimKG;
        const esnekGelir = esnekFiyat * hacimKG;
        const piyasaGelir = piyasaFiyati * hacimKG;
        
        const erkenAvansMaliyet = erkenGelir * erkenAvans;
        const esnekAvansMaliyet = esnekGelir * esnekAvans;
        
        erkenNetKarData.push(piyasaGelir - erkenGelir - erkenAvansMaliyet);
        esnekNetKarData.push(piyasaGelir - esnekGelir - esnekAvansMaliyet);
    });
    
    if (hacimSenaryoChart) {
        hacimSenaryoChart.destroy();
    }
    
    hacimSenaryoChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: hacimler.map(h => `${h} Ton`),
            datasets: [
                {
                    label: 'ERKEN SÖZLEŞME',
                    data: erkenNetKarData,
                    borderColor: '#3498db',
                    backgroundColor: 'rgba(52, 152, 219, 0.1)',
                    borderWidth: 3,
                    fill: false,
                    tension: 0.4,
                    pointRadius: 5
                },
                {
                    label: 'ESNEK SÖZLEŞME',
                    data: esnekNetKarData,
                    borderColor: '#e74c3c',
                    backgroundColor: 'rgba(231, 76, 60, 0.1)',
                    borderWidth: 3,
                    fill: false,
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
                    position: 'top'
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `${context.dataset.label}: ${context.parsed.y.toLocaleString('tr-TR', { 
                                minimumFractionDigits: 2, 
                                maximumFractionDigits: 2 
                            })} USD`;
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
                        text: 'Net Kar/Zarar (USD)'
                    }
                }
            }
        }
    });
}

// Hacim Kar Chart
function guncelleHacimKarChart(erkenFiyat, esnekFiyat, piyasaFiyati, erkenAvans, esnekAvans) {
    const ctx = document.getElementById('hacim-kar-chart');
    if (!ctx) return;
    
    const hacimler = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50]; // Ton
    const erkenNetKarData = [];
    const esnekNetKarData = [];
    
    hacimler.forEach(hacim => {
        const hacimKG = hacim * 1000;
        const erkenGelir = erkenFiyat * hacimKG;
        const esnekGelir = esnekFiyat * hacimKG;
        const piyasaGelir = piyasaFiyati * hacimKG;
        
        const erkenAvansMaliyet = erkenGelir * erkenAvans;
        const esnekAvansMaliyet = esnekGelir * esnekAvans;
        
        erkenNetKarData.push(piyasaGelir - erkenGelir - erkenAvansMaliyet);
        esnekNetKarData.push(piyasaGelir - esnekGelir - esnekAvansMaliyet);
    });
    
    if (hacimKarChart) {
        hacimKarChart.destroy();
    }
    
    hacimKarChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: hacimler.map(h => `${h}T`),
            datasets: [
                {
                    label: 'ERKEN SÖZLEŞME',
                    data: erkenNetKarData,
                    backgroundColor: 'rgba(52, 152, 219, 0.7)',
                    borderColor: '#3498db',
                    borderWidth: 2
                },
                {
                    label: 'ESNEK SÖZLEŞME',
                    data: esnekNetKarData,
                    backgroundColor: 'rgba(231, 76, 60, 0.7)',
                    borderColor: '#e74c3c',
                    borderWidth: 2
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true,
                    position: 'top'
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `${context.dataset.label}: ${context.parsed.y.toLocaleString('tr-TR', { 
                                minimumFractionDigits: 2, 
                                maximumFractionDigits: 2 
                            })} USD`;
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
                        text: 'Net Kar/Zarar (USD)'
                    }
                }
            }
        }
    });
}

// Loading göster/gizle
function loadingGoster() {
    const overlay = document.getElementById('loading-overlay');
    if (overlay) overlay.classList.add('active');
}

function loadingGizle() {
    const overlay = document.getElementById('loading-overlay');
    if (overlay) overlay.classList.remove('active');
}

/**
 * Sözleşme Karar Özeti Oluştur
 */
function sozlesmeKararOzetiOlustur() {
    const ozetDiv = document.getElementById('karar-ozeti');
    const ozetIcerik = document.getElementById('karar-ozeti-icerik');
    
    if (!ozetDiv || !ozetIcerik || !finansmanVerisi) return;
    
    const f = finansmanVerisi.finansal;
    const s = finansmanVerisi.sozlesme;
    const roi = parseFloat(f.roi);
    const netKarZarar = parseFloat(f.netKarZarar);
    const basabasFiyat = parseFloat(f.basabasFiyati);
    const sabitlenenFiyat = parseFloat(s.sabitlenenFiyat);
    
    let durumClass = '';
    let durumText = '';
    let oneriText = '';
    
    if (roi > 10) {
        durumClass = 'success';
        durumText = 'YÜKSEK GETİRİ';
        oneriText = 'Bu sözleşme yüksek getiri sağlamaktadır. Erken sözleşme stratejisi önerilir.';
    } else if (roi > 0) {
        durumClass = 'highlight';
        durumText = 'POZITIF GETİRİ';
        oneriText = 'Bu sözleşme pozitif getiri sağlamaktadır. Piyasa koşulları izlenerek devam edilebilir.';
    } else if (roi > -10) {
        durumClass = 'warning';
        durumText = 'DÜŞÜK GETİRİ';
        oneriText = 'Bu sözleşme sınırlı getiri sağlamaktadır. Avans oranını azaltmayı veya alternatif sözleşmeleri değerlendirin.';
    } else {
        durumClass = 'danger';
        durumText = 'ZARAR RİSKİ';
        oneriText = 'Bu sözleşme zarar riski taşımaktadır. Esnek sözleşme seçeneğini değerlendirin.';
    }
    
    // Mevsimsel risk analizi
    let mevsimselRisk = 'Normal';
    if (mevsimselVerisi && mevsimselVerisi.aylikVeriler) {
        const karliAylar = mevsimselVerisi.aylikVeriler.filter(a => a.karliMi).length;
        if (karliAylar >= 10) mevsimselRisk = 'Düşük (Çoğu ay karlı)';
        else if (karliAylar >= 6) mevsimselRisk = 'Orta';
        else mevsimselRisk = 'Yüksek (Çoğu ay zararlı)';
    }
    
    ozetIcerik.innerHTML = `
        <p><strong>📊 Finansal Analiz Özeti:</strong></p>
        <ul style="margin: 10px 0 15px 20px; line-height: 1.8;">
            <li>Sözleşme: <span class="highlight-text">${s.tedarikciAdi}</span></li>
            <li>Sabitlenen Fiyat: <span class="highlight-text">${sabitlenenFiyat.toFixed(2)} USD/kg</span></li>
            <li>Başabaş Fiyatı: <span class="highlight-text">${basabasFiyat.toFixed(2)} USD/kg</span></li>
            <li>Net Kar/Zarar: <span class="${netKarZarar >= 0 ? 'success' : 'danger'}-text">${netKarZarar.toLocaleString('tr-TR', {minimumFractionDigits: 2})} USD</span></li>
            <li>ROI: <span class="${durumClass}-text">${roi.toFixed(2)}%</span></li>
        </ul>
        
        <p><strong>📈 Durum:</strong> <span class="${durumClass}-text">${durumText}</span></p>
        <p><strong>🌡️ Mevsimsel Risk:</strong> ${mevsimselRisk}</p>
        <p style="margin-top: 10px;"><strong>💡 Öneri:</strong> ${oneriText}</p>
    `;
    
    ozetDiv.style.display = 'block';
}

