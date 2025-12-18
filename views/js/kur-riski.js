/**
 * Kur Riski Yönetimi JavaScript
 */

let maliyetChart = null;

// Sayfa yüklendiğinde
document.addEventListener('DOMContentLoaded', () => {
    canliKuruYenile();
    
    // Enter tuşu ile simülasyon çalıştır
    document.getElementById('hedef-kur').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            simulasyonCalistir();
        }
    });
});

/**
 * Canlı dolar kurunu getir ve göster
 */
async function canliKuruYenile() {
    const kurElement = document.getElementById('canli-kur');
    const tarihElement = document.getElementById('kur-tarih');
    const btnRefresh = document.getElementById('btn-refresh');
    
    // Loading göster
    kurElement.textContent = '—';
    tarihElement.textContent = 'Yükleniyor...';
    btnRefresh.disabled = true;
    btnRefresh.style.opacity = '0.6';
    
    try {
        const response = await fetch('/api/kur/canli');
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        const result = await response.json();
        
        if (result.success) {
            kurElement.textContent = `${result.data.kur.toFixed(2)} TL`;
            
            const tarih = new Date(result.data.tarih);
            const bugun = new Date();
            const tarihFarki = Math.floor((bugun - tarih) / (1000 * 60 * 60)); // Saat cinsinden
            
            let tarihMetni = '';
            if (result.data.kaynak === 'tcmb_canli' || result.data.kaynak === 'canli_api') {
                tarihMetni = `Canlı - ${tarih.toLocaleDateString('tr-TR', { 
                    day: '2-digit', 
                    month: 'long', 
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                })}`;
            } else if (result.data.kaynak === 'veritabani') {
                if (tarihFarki < 24) {
                    tarihMetni = `${tarihFarki} saat önce güncellendi`;
                } else {
                    tarihMetni = `Son güncelleme: ${tarih.toLocaleDateString('tr-TR', { 
                        day: '2-digit', 
                        month: 'long', 
                        year: 'numeric'
                    })}`;
                }
                if (result.data.uyari) {
                    tarihMetni += ` • ${result.data.uyari}`;
                }
            } else {
                tarihMetni = tarih.toLocaleDateString('tr-TR', { 
                    day: '2-digit', 
                    month: 'long', 
                    year: 'numeric'
                });
                if (result.data.uyari) {
                    tarihMetni += ` • ${result.data.uyari}`;
                }
            }
            
            tarihElement.textContent = tarihMetni;
        } else {
            kurElement.textContent = '—';
            tarihElement.textContent = result.message || 'Kur bilgisi alınamadı';
        }
    } catch (error) {
        console.error('Kur bilgisi alınamadı:', error);
        kurElement.textContent = '—';
        tarihElement.textContent = `Bağlantı hatası: ${error.message}`;
    } finally {
        btnRefresh.disabled = false;
        btnRefresh.style.opacity = '1';
    }
}

/**
 * Simülasyonu çalıştır
 */
async function simulasyonCalistir() {
    const hedefKur = document.getElementById('hedef-kur').value;
    const hacim = document.getElementById('hacim').value || 100;
    const errorContainer = document.getElementById('error-container');
    const loadingContainer = document.getElementById('loading-container');
    const sonucContainer = document.getElementById('sonuc-container');
    const btnSimulasyon = document.getElementById('btn-simulasyon');
    
    // Validasyon
    if (!hedefKur || parseFloat(hedefKur) <= 0) {
        errorContainer.innerHTML = `
            <div class="error-message">
                ⚠️ Lütfen geçerli bir kur değeri giriniz (örn: 68.00)
            </div>
        `;
        return;
    }
    
    // Loading göster
    errorContainer.innerHTML = '';
    loadingContainer.style.display = 'flex';
    sonucContainer.style.display = 'none';
    btnSimulasyon.disabled = true;
    const btnText = btnSimulasyon.querySelector('span');
    if (btnText) btnText.textContent = 'İşleniyor...';
    
    try {
        const response = await fetch('/api/kur/simulasyon', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                hedefKur: parseFloat(hedefKur),
                tahminiHacim_Ton: parseInt(hacim)
            })
        });
        
        const result = await response.json();
        
        if (result.success) {
            // Sonuçları göster
            sonuclariGoster(result.data);
            loadingContainer.style.display = 'none';
            sonucContainer.style.display = 'block';
        } else {
            errorContainer.innerHTML = `
                <div class="error-message">
                    ❌ ${result.message || 'Simülasyon sırasında hata oluştu'}
                </div>
            `;
            loadingContainer.style.display = 'none';
        }
    } catch (error) {
        console.error('Simülasyon hatası:', error);
        errorContainer.innerHTML = `
            <div class="error-message">
                ❌ Bağlantı hatası: ${error.message}
            </div>
        `;
        loadingContainer.style.display = 'none';
    } finally {
        btnSimulasyon.disabled = false;
        const btnText = btnSimulasyon.querySelector('span');
        if (btnText) btnText.textContent = 'Simülasyonu Çalıştır';
    }
}

/**
 * Sonuçları göster
 */
function sonuclariGoster(data) {
    const kartlarContainer = document.getElementById('sonuc-kartlari');
    
    // Kartları oluştur - yeni tasarıma uygun
    kartlarContainer.innerHTML = `
        <div class="result-card">
            <div class="result-label">Mevcut Kur</div>
            <div class="result-value">${data.mevcutKur.deger.toFixed(2)} TL</div>
            <div class="result-meta">
                ${new Date(data.mevcutKur.tarih).toLocaleDateString('tr-TR', { 
                    day: '2-digit', 
                    month: 'long', 
                    year: 'numeric'
                })}
            </div>
        </div>
        
        <div class="result-card">
            <div class="result-label">Hedef Kur</div>
            <div class="result-value" style="color: ${data.hedefKur.fark > 0 ? '#e53e3e' : '#38a169'};">
                ${data.hedefKur.deger.toFixed(2)} TL
            </div>
            <div class="result-meta" style="color: ${data.hedefKur.fark > 0 ? '#e53e3e' : '#38a169'};">
                ${data.hedefKur.fark > 0 ? '↑' : '↓'} ${Math.abs(data.hedefKur.farkYuzde).toFixed(2)}% değişim
            </div>
        </div>
        
        <div class="result-card ${data.maliyetAnalizi.farkTL > 0 ? 'artis' : 'azalis'}">
            <div class="result-label">Maliyet Değişimi</div>
            <div class="result-value" style="color: ${data.maliyetAnalizi.farkTL > 0 ? '#e53e3e' : '#38a169'};">
                ${data.maliyetAnalizi.farkTL > 0 ? '+' : ''}${data.maliyetAnalizi.farkTL.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2})} TL
            </div>
            <div class="result-meta" style="color: ${data.maliyetAnalizi.farkTL > 0 ? '#e53e3e' : '#38a169'};">
                ${data.maliyetAnalizi.farkYuzde > 0 ? '↑' : '↓'} ${Math.abs(data.maliyetAnalizi.farkYuzde).toFixed(2)}% değişim
            </div>
        </div>
        
        <div class="result-card">
            <div class="result-label">Yeni Toplam Maliyet</div>
            <div class="result-value">${data.maliyetAnalizi.yeniMaliyetTL.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2})} TL</div>
            <div class="result-meta">
                Mevcut: ${data.maliyetAnalizi.mevcutMaliyetTL.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2})} TL
            </div>
        </div>
    `;
    
    // Grafik oluştur
    grafikOlustur(data);
    
    // Karar özeti oluştur
    kararOzetiOlustur(data);
}

/**
 * Karar Özeti Oluştur
 */
function kararOzetiOlustur(data) {
    const ozetIcerik = document.getElementById('karar-ozeti-icerik');
    if (!ozetIcerik) return;
    
    const kurDegisim = data.hedefKur.farkYuzde;
    const maliyetDegisim = data.maliyetAnalizi.farkYuzde;
    const maliyetFark = data.maliyetAnalizi.farkTL;
    
    // Risk seviyesi belirleme
    let riskSeviyesi = '';
    let riskClass = '';
    let stratejiOneri = '';
    let aksiyon = '';
    
    if (kurDegisim > 10) {
        riskSeviyesi = 'YÜKSEK RİSK';
        riskClass = 'warning';
        stratejiOneri = 'Acil hedging stratejisi uygulanmalı';
        aksiyon = 'Forward sözleşme veya opsiyon alımı değerlendirilmeli. Döviz pozisyonları minimize edilmeli.';
    } else if (kurDegisim > 5) {
        riskSeviyesi = 'ORTA RİSK';
        riskClass = 'highlight';
        stratejiOneri = 'Kısmi hedging önerilir';
        aksiyon = 'Döviz gelirlerinin bir kısmı forward\'a bağlanabilir. Maliyet optimizasyonu yapılmalı.';
    } else if (kurDegisim > 0) {
        riskSeviyesi = 'DÜŞÜK RİSK';
        riskClass = 'success';
        stratejiOneri = 'Mevcut pozisyon korunabilir';
        aksiyon = 'Piyasa yakından takip edilmeli, ani değişimlere karşı hazırlıklı olunmalı.';
    } else {
        riskSeviyesi = 'FIRSAT';
        riskClass = 'success';
        stratejiOneri = 'Kur avantajı değerlendirilmeli';
        aksiyon = 'İhracat fiyatları rekabetçi tutulabilir. Ek pazar penetrasyonu için uygun dönem.';
    }
    
    ozetIcerik.innerHTML = `
        <p><strong>📊 Senaryo Analizi:</strong></p>
        <ul style="margin: 10px 0 15px 20px; line-height: 1.8;">
            <li>Mevcut Kur: <span class="highlight-text">${data.mevcutKur.deger.toFixed(2)} TL</span></li>
            <li>Hedef Kur: <span class="${kurDegisim > 0 ? 'warning' : 'success'}-text">${data.hedefKur.deger.toFixed(2)} TL</span> 
                (${kurDegisim > 0 ? '+' : ''}${kurDegisim.toFixed(2)}%)</li>
            <li>Maliyet Etkisi: <span class="${maliyetFark > 0 ? 'warning' : 'success'}-text">
                ${maliyetFark > 0 ? '+' : ''}${maliyetFark.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2})} TL</span></li>
        </ul>
        
        <p><strong>⚠️ Risk Değerlendirmesi:</strong> <span class="${riskClass}-text">${riskSeviyesi}</span></p>
        
        <p style="margin-top: 15px;"><strong>📈 Strateji Önerisi:</strong></p>
        <p style="margin: 5px 0 15px 0; padding: 12px; background: rgba(102, 126, 234, 0.1); border-radius: 8px; border-left: 4px solid #667eea;">
            ${stratejiOneri}
        </p>
        
        <p><strong>💡 Aksiyon:</strong></p>
        <p style="margin: 5px 0;">${aksiyon}</p>
        
        ${maliyetFark > 50000 ? `
        <div style="margin-top: 15px; padding: 12px; background: rgba(229, 62, 62, 0.1); border-radius: 8px; border-left: 4px solid #e53e3e;">
            <strong>⚡ Kritik Uyarı:</strong> Maliyet artışı ${maliyetFark.toLocaleString('tr-TR')} TL seviyesinde. 
            Üst yönetime bilgilendirme yapılması önerilir.
        </div>
        ` : ''}
    `;
}

/**
 * Grafik oluştur
 */
function grafikOlustur(data) {
    const ctx = document.getElementById('maliyet-grafik').getContext('2d');
    
    // Eğer önceki grafik varsa yok et
    if (maliyetChart) {
        maliyetChart.destroy();
    }
    
    // Yeni grafik oluştur - Profesyonel tasarım
    maliyetChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Mevcut Kur', 'Hedef Kur'],
            datasets: [
                {
                    label: 'Toplam Maliyet (TL)',
                    data: [
                        data.maliyetAnalizi.mevcutMaliyetTL,
                        data.maliyetAnalizi.yeniMaliyetTL
                    ],
                    backgroundColor: [
                        'rgba(102, 126, 234, 0.8)',
                        data.maliyetAnalizi.farkTL > 0 
                            ? 'rgba(231, 76, 60, 0.8)' 
                            : 'rgba(39, 174, 96, 0.8)'
                    ],
                    borderColor: [
                        'rgba(102, 126, 234, 1)',
                        data.maliyetAnalizi.farkTL > 0 
                            ? 'rgba(231, 76, 60, 1)' 
                            : 'rgba(39, 174, 96, 1)'
                    ],
                    borderWidth: 3,
                    borderRadius: 12,
                    borderSkipped: false,
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            animation: {
                duration: 1500,
                easing: 'easeInOutQuart'
            },
            plugins: {
                title: {
                    display: false
                },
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
                    borderColor: 'rgba(255, 255, 255, 0.1)',
                    borderWidth: 1,
                    cornerRadius: 12,
                    displayColors: true,
                    callbacks: {
                        label: function(context) {
                            return `Maliyet: ${context.parsed.y.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2})} TL`;
                        },
                        title: function(context) {
                            return context[0].label;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: false,
                    grid: {
                        color: 'rgba(0, 0, 0, 0.05)',
                        drawBorder: false
                    },
                    ticks: {
                        font: {
                            family: 'Source Sans Pro, sans-serif',
                            size: 12
                        },
                        color: '#718096',
                        callback: function(value) {
                            return value.toLocaleString('tr-TR') + ' TL';
                        },
                        padding: 10
                    }
                },
                x: {
                    grid: {
                        display: false
                    },
                    ticks: {
                        font: {
                            family: 'Source Sans Pro, sans-serif',
                            size: 13,
                            weight: '500'
                        },
                        color: '#2d3748',
                        padding: 15
                    }
                }
            }
        }
    });
}

