/**
 * Ürün Formu Seçimi Dashboard (Taze vs Dondurulmuş)
 */

// Global değişkenler
let karChart = null;
let maliyetChart = null;
let egriChart = null;
let sonVeriler = null;

/**
 * Sayfa yüklendiğinde
 */
document.addEventListener('DOMContentLoaded', () => {
    console.log('Ürün formu dashboard yüklendi');
    
    // İlk analizi çalıştır
    analiziGuncelle();
    
    // Event listeners
    document.getElementById('hesapla-btn').addEventListener('click', analiziGuncelle);
    
    // Slider ve input senkronizasyonu
    const slider = document.getElementById('miktar-slider');
    const input = document.getElementById('miktar-input');
    
    slider.addEventListener('input', () => {
        input.value = slider.value;
    });
    
    input.addEventListener('change', () => {
        slider.value = input.value;
    });
    
    // Slider bırakıldığında hesapla
    slider.addEventListener('change', analiziGuncelle);
    
    // Enter ile hesapla
    input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') analiziGuncelle();
    });
});

/**
 * Ana analizi güncelle
 */
async function analiziGuncelle() {
    const miktar = parseInt(document.getElementById('miktar-input').value) || 1000;
    
    try {
        // Karşılaştırma verilerini al
        const response = await fetch(`/api/urun-formu/karsilastirma?miktarKg=${miktar}`);
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        const result = await response.json();
        
        if (!result.success) {
            throw new Error(result.message || 'API başarısız yanıt döndü');
        }
        
        if (result.data) {
            sonVeriler = result.data;
            
            // KPI'ları güncelle
            kpiGuncelle(result.data);
            
            // Tabloyu güncelle
            tabloGuncelle(result.data);
            
            // Grafikleri güncelle
            karGrafigiOlustur(result.data);
            maliyetGrafigiOlustur(result.data);
            
            // Karar özetini oluştur
            kararOzetiOlustur(result.data);
            
            // Güncelleme zamanı (varsa)
            const updateTimeEl = document.getElementById('update-time');
            if (updateTimeEl) {
                updateTimeEl.textContent = 
                    'Son güncelleme: ' + new Date().toLocaleTimeString('tr-TR');
            }
        }
        
        // Kar eğrisini al
        karEgrisiGuncelle();
        
    } catch (error) {
        console.error('Analiz hatası:', error);
        const errorMessage = error.message || 'Bilinmeyen bir hata oluştu';
        alert(`Analiz yapılırken hata oluştu:\n${errorMessage}\n\nLütfen konsolu kontrol edin veya sayfayı yenileyin.`);
    }
}

/**
 * KPI kartlarını güncelle
 */
function kpiGuncelle(data) {
    const tazeKarEl = document.getElementById('taze-kar');
    if (tazeKarEl) {
        tazeKarEl.textContent = 
            data.taze.netKar.toLocaleString('tr-TR', {maximumFractionDigits: 0}) + ' USD';
    }
    
    const dondurulmusKarEl = document.getElementById('dondurulmus-kar');
    if (dondurulmusKarEl) {
        dondurulmusKarEl.textContent = 
            data.dondurulmus.netKar.toLocaleString('tr-TR', {maximumFractionDigits: 0}) + ' USD';
    }
    
    const farkEl = document.getElementById('kar-farki');
    if (farkEl) {
        const fark = data.karsilastirma.karFarki;
        farkEl.textContent = (fark >= 0 ? '+' : '') + fark.toLocaleString('tr-TR', {maximumFractionDigits: 0}) + ' USD';
        farkEl.style.color = fark >= 0 ? '#4299e1' : '#48bb78';
    }
    
    const oneriEl = document.getElementById('onerilen-form');
    if (oneriEl) {
        oneriEl.textContent = data.karsilastirma.oneri;
        oneriEl.style.color = data.karsilastirma.oneri === 'DONDURULMUŞ' ? '#4299e1' : '#48bb78';
    }
}

/**
 * Tabloyu güncelle
 */
function tabloGuncelle(data) {
    const tbody = document.getElementById('karsilastirma-body');
    if (!tbody) {
        console.warn('karsilastirma-body elementi bulunamadı');
        return;
    }
    
    const satirlar = [
        {
            metrik: 'Satış Fiyatı (USD/kg)',
            taze: data.taze.fiyat.toFixed(2),
            dondurulmus: data.dondurulmus.fiyat.toFixed(2),
            fark: (data.dondurulmus.fiyat - data.taze.fiyat).toFixed(2),
            farkClass: data.dondurulmus.fiyat > data.taze.fiyat ? 'pozitif' : 'negatif'
        },
        {
            metrik: 'Fire Oranı (%)',
            taze: data.taze.fireOrani.toFixed(1) + '%',
            dondurulmus: data.dondurulmus.fireOrani.toFixed(2) + '%',
            fark: (data.taze.fireOrani - data.dondurulmus.fireOrani).toFixed(2) + '%',
            farkClass: 'negatif' // taze için yüksek fire kötü
        },
        {
            metrik: 'Fire Kaybı (kg)',
            taze: data.taze.fireKaybi.toFixed(1),
            dondurulmus: data.dondurulmus.fireKaybi.toFixed(1),
            fark: (data.taze.fireKaybi - data.dondurulmus.fireKaybi).toFixed(1),
            farkClass: 'negatif'
        },
        {
            metrik: 'Fire Değer Kaybı (USD)',
            taze: data.taze.fireDegerKaybi.toFixed(0),
            dondurulmus: data.dondurulmus.fireDegerKaybi.toFixed(0),
            fark: (data.taze.fireDegerKaybi - data.dondurulmus.fireDegerKaybi).toFixed(0),
            farkClass: 'negatif'
        },
        {
            metrik: 'İşleme Maliyeti (USD/kg)',
            taze: data.taze.islemeMaliyet.toFixed(2),
            dondurulmus: data.dondurulmus.islemeMaliyet.toFixed(2),
            fark: (data.dondurulmus.islemeMaliyet - data.taze.islemeMaliyet).toFixed(2),
            farkClass: data.dondurulmus.islemeMaliyet > data.taze.islemeMaliyet ? 'negatif' : 'pozitif'
        },
        {
            metrik: 'Toplam Maliyet (USD)',
            taze: data.taze.toplamMaliyet.toFixed(0),
            dondurulmus: data.dondurulmus.toplamMaliyet.toFixed(0),
            fark: (data.dondurulmus.toplamMaliyet - data.taze.toplamMaliyet).toFixed(0),
            farkClass: data.dondurulmus.toplamMaliyet > data.taze.toplamMaliyet ? 'negatif' : 'pozitif'
        },
        {
            metrik: 'Brüt Gelir (USD)',
            taze: data.taze.brutGelir.toFixed(0),
            dondurulmus: data.dondurulmus.brutGelir.toFixed(0),
            fark: (data.dondurulmus.brutGelir - data.taze.brutGelir).toFixed(0),
            farkClass: 'pozitif'
        },
        {
            metrik: '💰 NET KÂR (USD)',
            taze: data.taze.netKar.toFixed(0),
            dondurulmus: data.dondurulmus.netKar.toFixed(0),
            fark: data.karsilastirma.karFarki.toFixed(0),
            farkClass: data.karsilastirma.karFarki >= 0 ? 'pozitif' : 'negatif',
            bold: true
        }
    ];
    
    tbody.innerHTML = satirlar.map(s => `
        <tr style="${s.bold ? 'background: var(--bg-card); font-weight: 600;' : ''}">
            <td>${s.metrik}</td>
            <td class="taze-val">${s.taze}</td>
            <td class="dondurulmus-val">${s.dondurulmus}</td>
            <td class="${s.farkClass}">${parseFloat(s.fark) >= 0 ? '+' : ''}${s.fark}</td>
        </tr>
    `).join('');
}

/**
 * Net Kar Karşılaştırma Grafiği
 */
function karGrafigiOlustur(data) {
    const ctx = document.getElementById('kar-chart');
    if (!ctx) {
        console.warn('kar-chart elementi bulunamadı');
        return;
    }
    
    if (karChart) karChart.destroy();
    
    karChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['TAZE', 'DONDURULMUŞ'],
            datasets: [{
                label: 'Net Kâr (USD)',
                data: [data.taze.netKar, data.dondurulmus.netKar],
                backgroundColor: ['rgba(72, 187, 120, 0.7)', 'rgba(66, 153, 225, 0.7)'],
                borderColor: ['rgba(72, 187, 120, 1)', 'rgba(66, 153, 225, 1)'],
                borderWidth: 2,
                borderRadius: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: (ctx) => ctx.parsed.y.toLocaleString('tr-TR') + ' USD'
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    grid: { color: 'rgba(255,255,255,0.1)' },
                    ticks: {
                        color: '#a0aec0',
                        callback: (v) => v.toLocaleString('tr-TR')
                    }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: '#a0aec0', font: { weight: 'bold' } }
                }
            }
        }
    });
}

/**
 * Fire & Maliyet Dağılımı Grafiği
 */
function maliyetGrafigiOlustur(data) {
    const ctx = document.getElementById('maliyet-chart');
    if (!ctx) {
        console.warn('maliyet-chart elementi bulunamadı');
        return;
    }
    
    if (maliyetChart) maliyetChart.destroy();
    
    maliyetChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Fire Kaybı', 'İşleme Maliyeti'],
            datasets: [
                {
                    label: 'TAZE',
                    data: [data.taze.fireDegerKaybi, data.taze.toplamMaliyet],
                    backgroundColor: 'rgba(72, 187, 120, 0.7)',
                    borderColor: 'rgba(72, 187, 120, 1)',
                    borderWidth: 2,
                    borderRadius: 6
                },
                {
                    label: 'DONDURULMUŞ',
                    data: [data.dondurulmus.fireDegerKaybi, data.dondurulmus.toplamMaliyet],
                    backgroundColor: 'rgba(66, 153, 225, 0.7)',
                    borderColor: 'rgba(66, 153, 225, 1)',
                    borderWidth: 2,
                    borderRadius: 6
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
                    labels: { color: '#a0aec0' }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    grid: { color: 'rgba(255,255,255,0.1)' },
                    ticks: {
                        color: '#a0aec0',
                        callback: (v) => v.toLocaleString('tr-TR') + ' USD'
                    }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: '#a0aec0' }
                }
            }
        }
    });
}

/**
 * Kar Eğrisi Güncelle
 */
async function karEgrisiGuncelle() {
    try {
        const response = await fetch('/api/urun-formu/kar-egrisi');
        const result = await response.json();
        
        if (result.success && result.data) {
            karEgrisiGrafigiOlustur(result.data.egriVerisi);
        }
    } catch (error) {
        console.error('Kar eğrisi hatası:', error);
    }
}

/**
 * Kar Eğrisi Grafiği
 */
function karEgrisiGrafigiOlustur(egriVerisi) {
    const ctx = document.getElementById('egri-chart');
    if (!ctx) {
        console.warn('egri-chart elementi bulunamadı');
        return;
    }
    
    if (egriChart) egriChart.destroy();
    
    const miktarlar = egriVerisi.map(d => d.miktar);
    const tazeKarlar = egriVerisi.map(d => d.tazeKar);
    const dondurulmusKarlar = egriVerisi.map(d => d.dondurulmusKar);
    
    egriChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: miktarlar,
            datasets: [
                {
                    label: '🍓 TAZE',
                    data: tazeKarlar,
                    borderColor: 'rgba(72, 187, 120, 1)',
                    backgroundColor: 'rgba(72, 187, 120, 0.1)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.3,
                    pointRadius: 4,
                    pointBackgroundColor: 'rgba(72, 187, 120, 1)'
                },
                {
                    label: '❄️ DONDURULMUŞ',
                    data: dondurulmusKarlar,
                    borderColor: 'rgba(66, 153, 225, 1)',
                    backgroundColor: 'rgba(66, 153, 225, 0.1)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.3,
                    pointRadius: 4,
                    pointBackgroundColor: 'rgba(66, 153, 225, 1)'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                intersect: false,
                mode: 'index'
            },
            plugins: {
                legend: {
                    display: true,
                    position: 'top',
                    labels: { color: '#a0aec0', font: { size: 12 } }
                },
                tooltip: {
                    callbacks: {
                        title: (ctx) => ctx[0].label + ' kg',
                        label: (ctx) => ctx.dataset.label + ': ' + ctx.parsed.y.toLocaleString('tr-TR') + ' USD'
                    }
                }
            },
            scales: {
                y: {
                    grid: { color: 'rgba(255,255,255,0.1)' },
                    ticks: {
                        color: '#a0aec0',
                        callback: (v) => v.toLocaleString('tr-TR') + ' USD'
                    }
                },
                x: {
                    title: {
                        display: true,
                        text: 'Üretim Miktarı (kg)',
                        color: '#a0aec0'
                    },
                    grid: { color: 'rgba(255,255,255,0.05)' },
                    ticks: { color: '#a0aec0' }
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
    if (!ozetIcerik) {
        console.warn('karar-ozeti-icerik elementi bulunamadı');
        return;
    }
    
    const miktar = data.miktar;
    const fark = data.karsilastirma.karFarki;
    const oneri = data.karsilastirma.oneri;
    const seviye = data.karsilastirma.oneriSeviyesi;
    
    const tazeAvantajlar = [];
    const dondurulmusAvantajlar = [];
    
    // Avantajları belirle
    if (data.taze.islemeMaliyet < data.dondurulmus.islemeMaliyet) {
        tazeAvantajlar.push(`Düşük işleme maliyeti (${data.taze.islemeMaliyet} vs ${data.dondurulmus.islemeMaliyet} USD/kg)`);
    }
    if (data.dondurulmus.fireOrani < data.taze.fireOrani) {
        dondurulmusAvantajlar.push(`Düşük fire oranı (%${data.dondurulmus.fireOrani.toFixed(2)} vs %${data.taze.fireOrani})`);
    }
    if (data.dondurulmus.fiyat > data.taze.fiyat) {
        dondurulmusAvantajlar.push(`Yüksek satış fiyatı (${data.dondurulmus.fiyat} vs ${data.taze.fiyat} USD/kg)`);
    }
    dondurulmusAvantajlar.push('Uzun raf ömrü ve depolama esnekliği');
    tazeAvantajlar.push('Taze ürün pazar talebi ve premium segment');
    
    const oneriClass = oneri === 'DONDURULMUŞ' ? 'dondurulmus-text' : 'taze-text';
    const oneriIcon = oneri === 'DONDURULMUŞ' ? '❄️' : '🍓';
    
    ozetIcerik.innerHTML = `
        <p><strong>📊 Analiz Sonucu:</strong> <span class="highlight-text">${miktar.toLocaleString('tr-TR')} kg</span> üretim için:</p>
        
        <ul>
            <li><span class="taze-text">🍓 TAZE</span> Net Kâr: <strong>${data.taze.netKar.toLocaleString('tr-TR')} USD</strong></li>
            <li><span class="dondurulmus-text">❄️ DONDURULMUŞ</span> Net Kâr: <strong>${data.dondurulmus.netKar.toLocaleString('tr-TR')} USD</strong></li>
            <li>Kâr Farkı: <span class="${fark >= 0 ? 'dondurulmus-text' : 'taze-text'}">${fark >= 0 ? '+' : ''}${fark.toLocaleString('tr-TR')} USD</span> 
                (${fark >= 0 ? 'Dondurulmuş' : 'Taze'} lehine)</li>
        </ul>
        
        <p><strong>🍓 Taze Avantajları:</strong></p>
        <ul>
            ${tazeAvantajlar.map(a => `<li>${a}</li>`).join('')}
        </ul>
        
        <p><strong>❄️ Dondurulmuş Avantajları:</strong></p>
        <ul>
            ${dondurulmusAvantajlar.map(a => `<li>${a}</li>`).join('')}
        </ul>
        
        <div class="oneri-kutusu">
            <strong>💡 Öneri:</strong> ${seviye === 'GÜÇLÜ' ? 'Kesinlikle' : 'Genel olarak'} 
            <span class="${oneriClass}">${oneriIcon} ${oneri}</span> çilek üretimi önerilir.
            ${oneri === 'DONDURULMUŞ' 
                ? `Düşük fire oranı ve yüksek satış fiyatı sayesinde <span class="success-text">+${fark.toLocaleString('tr-TR')} USD</span> daha fazla kâr elde edilebilir.`
                : `Düşük işleme maliyeti sayesinde daha yüksek kâr marjı sağlanabilir.`
            }
        </div>
    `;
}

