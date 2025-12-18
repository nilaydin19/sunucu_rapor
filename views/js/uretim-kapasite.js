// Üretim Planlama Dashboard JavaScript

// Chart instances
let trendChart = null;
let artisChart = null;
let kapasiteTalepChart = null;
let pazarDagilimChart = null;
let kapasiteSenaryoChart = null;

// Global veriler
let turkiyeVerileri = null;
let kapasiteVerileri = null;
let ulkeListesi = [];

// Sayfa yüklendiğinde
document.addEventListener('DOMContentLoaded', async () => {
    await turkiyeVerileriniYukle();
    await ulkeListesiniYukle();
});

// Tab değiştirme
function tabDegistir(tabId) {
    // Tab butonlarını güncelle
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    document.querySelector(`[data-tab="${tabId}"]`).classList.add('active');
    
    // Tab içeriklerini güncelle
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.remove('active');
    });
    document.getElementById(`${tabId}-tab`).classList.add('active');
}

// ==========================================
// TAB 1: TÜRKİYE ANALİZİ
// ==========================================

async function turkiyeVerileriniYukle() {
    try {
        // Türkiye talep trendi
        const trendRes = await fetch('/api/uretim/turkiye-talep-trendi');
        const trendData = await trendRes.json();
        
        // Kapasite analizi
        const kapasiteRes = await fetch('/api/uretim/kapasite-analizi');
        const kapasiteData = await kapasiteRes.json();
        
        if (trendData.success && kapasiteData.success) {
            turkiyeVerileri = trendData.data;
            kapasiteVerileri = kapasiteData.data;
            
            // KPI'ları güncelle
            turkiyeKPIGuncelle(trendData.data, kapasiteData.data);
            
            // Grafikleri oluştur
            trendGrafikOlustur(trendData.data);
            artisGrafikOlustur(trendData.data);
            kapasiteTalepGrafikOlustur(trendData.data, kapasiteData.data);
            
            // Karar özeti oluştur
            turkiyeKararOzetiOlustur(trendData.data, kapasiteData.data);
        }
    } catch (error) {
        console.error('Türkiye verileri yüklenemedi:', error);
    }
}

function turkiyeKPIGuncelle(trendData, kapasiteData) {
    // Mevcut Kapasite
    const kapasite = kapasiteData.toplamKapasite || 0;
    document.getElementById('kpi-kapasite').textContent = kapasite.toLocaleString('tr-TR');
    
    // 2025 Türkiye Talebi
    const talep2025 = trendData.sonYilTalep || 0;
    document.getElementById('kpi-talep-2025').textContent = talep2025.toLocaleString('tr-TR');
    
    // Ortalama Artış Oranı
    const artisOrani = trendData.ortalamaArtisOrani || 0;
    document.getElementById('kpi-artis-orani').textContent = artisOrani.toFixed(2);
    
    // 2026 Tahmini Talep
    const tahmin2026 = Math.round(talep2025 * (1 + artisOrani / 100));
    document.getElementById('kpi-tahmin-2026').textContent = tahmin2026.toLocaleString('tr-TR');
}

function trendGrafikOlustur(trendData) {
    const ctx = document.getElementById('trend-chart');
    if (!ctx) return;
    
    if (trendChart) trendChart.destroy();
    
    const trend = trendData.trend || [];
    const labels = trend.map(t => t.yil.toString());
    const values = trend.map(t => t.talep);
    
    // 2026 tahmini ekle
    const sonYilTalep = trendData.sonYilTalep || values[values.length - 1] || 0;
    const artisOrani = trendData.ortalamaArtisOrani || 0;
    const tahmin2026 = Math.round(sonYilTalep * (1 + artisOrani / 100));
    
    labels.push('2026 (Tahmin)');
    
    trendChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Gerçekleşen Talep (Ton)',
                    data: [...values, null],
                    borderColor: '#00d4ff',
                    backgroundColor: 'rgba(0, 212, 255, 0.1)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.3,
                    pointRadius: 6,
                    pointBackgroundColor: '#00d4ff'
                },
                {
                    label: 'Tahmini Talep (Ton)',
                    data: [...Array(values.length - 1).fill(null), values[values.length - 1], tahmin2026],
                    borderColor: '#7c3aed',
                    borderWidth: 3,
                    borderDash: [5, 5],
                    tension: 0.3,
                    pointRadius: 6,
                    pointBackgroundColor: '#7c3aed'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    labels: { color: '#a0a0a0' }
                }
            },
            scales: {
                x: {
                    ticks: { color: '#a0a0a0' },
                    grid: { color: 'rgba(255,255,255,0.1)' }
                },
                y: {
                    ticks: { color: '#a0a0a0' },
                    grid: { color: 'rgba(255,255,255,0.1)' },
                    beginAtZero: false
                }
            }
        }
    });
}

function artisGrafikOlustur(trendData) {
    const ctx = document.getElementById('artis-chart');
    if (!ctx) return;
    
    if (artisChart) artisChart.destroy();
    
    const trend = trendData.trend || [];
    const labels = trend.slice(1).map(t => t.yil.toString());
    const values = trend.slice(1).map(t => t.artisOrani);
    const ortalamaArtis = trendData.ortalamaArtisOrani || 0;
    
    artisChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Yıllık Artış (%)',
                    data: values,
                    backgroundColor: values.map(v => v >= ortalamaArtis ? 'rgba(16, 185, 129, 0.7)' : 'rgba(245, 158, 11, 0.7)'),
                    borderRadius: 6
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                annotation: {
                    annotations: {
                        line1: {
                            type: 'line',
                            yMin: ortalamaArtis,
                            yMax: ortalamaArtis,
                            borderColor: '#00d4ff',
                            borderWidth: 2,
                            borderDash: [5, 5]
                        }
                    }
                }
            },
            scales: {
                x: {
                    ticks: { color: '#a0a0a0' },
                    grid: { display: false }
                },
                y: {
                    ticks: { 
                        color: '#a0a0a0',
                        callback: value => value + '%'
                    },
                    grid: { color: 'rgba(255,255,255,0.1)' }
                }
            }
        }
    });
}

function kapasiteTalepGrafikOlustur(trendData, kapasiteData) {
    const ctx = document.getElementById('kapasite-talep-chart');
    if (!ctx) return;
    
    if (kapasiteTalepChart) kapasiteTalepChart.destroy();
    
    const kapasite = kapasiteData.toplamKapasite || 0;
    const talep2025 = trendData.sonYilTalep || 0;
    const artisOrani = trendData.ortalamaArtisOrani || 0;
    const tahmin2026 = Math.round(talep2025 * (1 + artisOrani / 100));
    
    kapasiteTalepChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Mevcut Kapasite', '2025 Türkiye Talebi', '2026 Tahmini Talep'],
            datasets: [{
                label: 'Ton',
                data: [kapasite, talep2025, tahmin2026],
                backgroundColor: [
                    'rgba(0, 212, 255, 0.7)',
                    'rgba(124, 58, 237, 0.7)',
                    'rgba(245, 158, 11, 0.7)'
                ],
                borderRadius: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            indexAxis: 'y',
            plugins: {
                legend: { display: false }
            },
            scales: {
                x: {
                    ticks: { color: '#a0a0a0' },
                    grid: { color: 'rgba(255,255,255,0.1)' }
                },
                y: {
                    ticks: { color: '#a0a0a0' },
                    grid: { display: false }
                }
            }
        }
    });
}

function turkiyeKararOzetiOlustur(trendData, kapasiteData) {
    const ozetDiv = document.getElementById('ozet-content-turkiye');
    if (!ozetDiv) return;
    
    const kapasite = kapasiteData.toplamKapasite || 0;
    const talep2025 = trendData.sonYilTalep || 0;
    const artisOrani = trendData.ortalamaArtisOrani || 0;
    const tahmin2026 = Math.round(talep2025 * (1 + artisOrani / 100));
    
    const kapasiteFarki = kapasite - tahmin2026;
    const yeterliMi = kapasiteFarki >= 0;
    
    // m² per ton (verimlilik)
    const toplamAlan = kapasiteData.toplamAlan || 575000;
    const verimlilik = kapasite > 0 ? Math.round(toplamAlan / kapasite) : 261;
    const gerekliEkAlan = !yeterliMi ? Math.round(Math.abs(kapasiteFarki) * verimlilik) : 0;
    
    let html = `
        <p>📊 <strong>5 Yıllık Analiz Sonucu:</strong></p>
        <ul style="margin: 10px 0 15px 20px;">
            <li>Türkiye ihracat talebiniz son 5 yılda ortalama <span class="highlight-text">%${artisOrani.toFixed(2)}</span> oranında artış göstermiştir.</li>
            <li>2025 yılı talebi: <span class="highlight-text">${talep2025.toLocaleString('tr-TR')} Ton</span></li>
            <li>2026 yılı tahmini talep: <span class="highlight-text">${tahmin2026.toLocaleString('tr-TR')} Ton</span></li>
        </ul>
        
        <p>🏭 <strong>Kapasite Durumu:</strong></p>
        <ul style="margin: 10px 0 15px 20px;">
            <li>Mevcut toplam üretim kapasiteniz: <span class="highlight-text">${kapasite.toLocaleString('tr-TR')} Ton</span></li>
    `;
    
    if (yeterliMi) {
        html += `
            <li>2026 talebi için kapasiteniz <span class="success-text">YETERLİ</span>.</li>
            <li>Fazla kapasite: <span class="success-text">${kapasiteFarki.toLocaleString('tr-TR')} Ton</span></li>
        </ul>
        
        <p>✅ <strong>Öneri:</strong> Mevcut üretim alanlarınız yeterli kapasiteye sahip. Yeni pazar açılımı için "Yeni Pazar Açılımı" sekmesini kullanarak analiz yapabilirsiniz.</p>
        `;
    } else {
        html += `
            <li>2026 talebi için kapasiteniz <span class="danger-text">YETERSİZ</span>.</li>
            <li>Kapasite açığı: <span class="danger-text">${Math.abs(kapasiteFarki).toLocaleString('tr-TR')} Ton</span></li>
        </ul>
        
        <p>⚠️ <strong>Öneri:</strong> ${Math.abs(kapasiteFarki).toLocaleString('tr-TR')} Ton ek kapasite için yaklaşık <span class="warning-text">${gerekliEkAlan.toLocaleString('tr-TR')} m²</span> (${(gerekliEkAlan/10000).toFixed(1)} hektar) ek üretim alanı gereklidir.</p>
        `;
    }
    
    ozetDiv.innerHTML = html;
}

// ==========================================
// TAB 2: YENİ PAZAR AÇILIMI
// ==========================================

async function ulkeListesiniYukle() {
    try {
        const res = await fetch('/api/uretim/ulke-talep-listesi');
        const data = await res.json();
        
        if (data.success) {
            ulkeListesi = data.data;
            ulkeCheckboxOlustur(ulkeListesi);
        }
    } catch (error) {
        console.error('Ülke listesi yüklenemedi:', error);
    }
}

function ulkeCheckboxOlustur(ulkeler) {
    const container = document.getElementById('ulke-listesi');
    if (!container) return;
    
    container.innerHTML = ulkeler.map(u => `
        <label class="ulke-checkbox" data-ulke-id="${u.ulkeId}">
            <input type="checkbox" value="${u.ulkeId}" onchange="ulkeSecimDegisti(this)">
            <span class="ulke-adi">${u.ulkeAdi}</span>
            <span class="ulke-talep">${u.talep2025.toLocaleString('tr-TR')} T</span>
        </label>
    `).join('');
}

function ulkeSecimDegisti(checkbox) {
    const parent = checkbox.closest('.ulke-checkbox');
    if (checkbox.checked) {
        parent.classList.add('selected');
    } else {
        parent.classList.remove('selected');
    }
}

async function yeniPazarHesapla() {
    // Seçili ülkeleri al
    const seciliCheckboxlar = document.querySelectorAll('#ulke-listesi input[type="checkbox"]:checked');
    const seciliUlkeIdler = Array.from(seciliCheckboxlar).map(cb => parseInt(cb.value));
    
    if (seciliUlkeIdler.length === 0) {
        alert('Lütfen en az bir ülke seçin.');
        return;
    }
    
    try {
        const res = await fetch('/api/uretim/yeni-pazar-senaryo', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ulkeIdler: seciliUlkeIdler })
        });
        
        const data = await res.json();
        
        if (data.success) {
            // Sonuçları göster
            document.getElementById('senaryo-sonuclari').classList.remove('hidden');
            
            // KPI'ları güncelle
            pazarKPIGuncelle(data.data);
            
            // Grafikleri oluştur
            pazarDagilimGrafikOlustur(data.data);
            kapasiteSenaryoGrafikOlustur(data.data);
            
            // Karar özeti
            pazarKararOzetiOlustur(data.data);
        }
    } catch (error) {
        console.error('Senaryo hesaplanamadı:', error);
        alert('Senaryo hesaplanırken hata oluştu.');
    }
}

function pazarKPIGuncelle(data) {
    document.getElementById('kpi-turkiye-talep').textContent = data.turkiyeTalep.toLocaleString('tr-TR');
    document.getElementById('kpi-yeni-pazar-talep').textContent = data.yeniPazarToplam.toLocaleString('tr-TR');
    document.getElementById('kpi-toplam-talep').textContent = data.toplamTalep.toLocaleString('tr-TR');
    document.getElementById('kpi-kapasite-durumu').textContent = data.kapasiteDurumu;
    
    const acikText = data.kapasiteAcigi > 0 
        ? `${data.kapasiteAcigi.toLocaleString('tr-TR')} Ton Açık`
        : `${Math.abs(data.kapasiteAcigi).toLocaleString('tr-TR')} Ton Fazla`;
    document.getElementById('kpi-kapasite-acik').textContent = acikText;
    
    // Kart rengini güncelle
    const kartDiv = document.getElementById('kpi-kapasite-durumu-card');
    kartDiv.classList.remove('success', 'warning', 'danger');
    if (data.kapasiteDurumu === 'Yeterli') {
        kartDiv.classList.add('success');
    } else {
        kartDiv.classList.add('danger');
    }
}

function pazarDagilimGrafikOlustur(data) {
    const ctx = document.getElementById('pazar-dagilim-chart');
    if (!ctx) return;
    
    if (pazarDagilimChart) pazarDagilimChart.destroy();
    
    const labels = ['Türkiye', ...data.yeniPazarlar.map(p => p.ulkeAdi)];
    const values = [data.turkiyeTalep, ...data.yeniPazarlar.map(p => p.talep)];
    
    const colors = [
        'rgba(0, 212, 255, 0.7)',
        'rgba(124, 58, 237, 0.7)',
        'rgba(16, 185, 129, 0.7)',
        'rgba(245, 158, 11, 0.7)',
        'rgba(239, 68, 68, 0.7)',
        'rgba(99, 102, 241, 0.7)',
        'rgba(236, 72, 153, 0.7)'
    ];
    
    pazarDagilimChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: labels,
            datasets: [{
                data: values,
                backgroundColor: colors.slice(0, labels.length),
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'right',
                    labels: { color: '#a0a0a0' }
                }
            }
        }
    });
}

function kapasiteSenaryoGrafikOlustur(data) {
    const ctx = document.getElementById('kapasite-senaryo-chart');
    if (!ctx) return;
    
    if (kapasiteSenaryoChart) kapasiteSenaryoChart.destroy();
    
    kapasiteSenaryoChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Mevcut Kapasite', 'Toplam Talep'],
            datasets: [{
                label: 'Ton',
                data: [data.mevcutKapasite, data.toplamTalep],
                backgroundColor: [
                    'rgba(0, 212, 255, 0.7)',
                    data.kapasiteDurumu === 'Yeterli' ? 'rgba(16, 185, 129, 0.7)' : 'rgba(239, 68, 68, 0.7)'
                ],
                borderRadius: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: {
                    ticks: { color: '#a0a0a0' },
                    grid: { display: false }
                },
                y: {
                    ticks: { color: '#a0a0a0' },
                    grid: { color: 'rgba(255,255,255,0.1)' }
                }
            }
        }
    });
}

function pazarKararOzetiOlustur(data) {
    const ozetDiv = document.getElementById('ozet-content-pazar');
    if (!ozetDiv) return;
    
    const yeniPazarListesi = data.yeniPazarlar.map(p => `${p.ulkeAdi} (${p.talep.toLocaleString('tr-TR')} T)`).join(', ');
    
    let html = `
        <p>🌍 <strong>Seçilen Yeni Pazarlar:</strong> ${yeniPazarListesi}</p>
        
        <p style="margin-top: 15px;">📊 <strong>Toplam Talep Hesabı:</strong></p>
        <ul style="margin: 10px 0 15px 20px;">
            <li>Türkiye mevcut talep: <span class="highlight-text">${data.turkiyeTalep.toLocaleString('tr-TR')} Ton</span></li>
            <li>Yeni pazarlar toplam: <span class="highlight-text">${data.yeniPazarToplam.toLocaleString('tr-TR')} Ton</span></li>
            <li>Toplam hedef talep: <span class="highlight-text">${data.toplamTalep.toLocaleString('tr-TR')} Ton</span></li>
        </ul>
    `;
    
    if (data.kapasiteDurumu === 'Yeterli') {
        html += `
        <p>✅ <strong>Sonuç:</strong> Mevcut kapasiteniz (<span class="success-text">${data.mevcutKapasite.toLocaleString('tr-TR')} Ton</span>) bu pazarlara açılmak için <span class="success-text">YETERLİ</span>.</p>
        <p style="margin-top: 10px;">💡 <strong>Öneri:</strong> Seçilen pazarlara ihracat yapabilirsiniz. Ek yatırım gerektirmeden mevcut kapasiteyle karşılanabilir.</p>
        `;
    } else {
        const gerekliEkAlanHektar = (data.gerekliEkAlan / 10000).toFixed(1);
        html += `
        <p>⚠️ <strong>Sonuç:</strong> Mevcut kapasiteniz (<span class="danger-text">${data.mevcutKapasite.toLocaleString('tr-TR')} Ton</span>) bu pazarlara açılmak için <span class="danger-text">YETERSİZ</span>.</p>
        <p style="margin-top: 10px;">📐 <strong>Gerekli Yatırım:</strong></p>
        <ul style="margin: 10px 0 15px 20px;">
            <li>Kapasite açığı: <span class="danger-text">${data.kapasiteAcigi.toLocaleString('tr-TR')} Ton</span></li>
            <li>Gerekli ek üretim alanı: <span class="warning-text">${data.gerekliEkAlan.toLocaleString('tr-TR')} m²</span> (~${gerekliEkAlanHektar} hektar)</li>
            <li>Verimlilik: ${data.verimlilik} m²/Ton</li>
        </ul>
        <p>💡 <strong>Öneri:</strong> Bu pazarlara açılmak için ek arsa yatırımı yapmanız veya mevcut üretim alanlarınızı genişletmeniz gerekmektedir.</p>
        `;
    }
    
    ozetDiv.innerHTML = html;
}
