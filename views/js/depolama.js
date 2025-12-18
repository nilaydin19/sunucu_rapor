/**
 * Depolama ve Piyasaya Sürme Zamanlaması Modülü
 * JavaScript - Chart.js ile grafikler ve dinamik hesaplama
 */

// Chart instances
let fiyatChart = null;
let karEgrisiChart = null;
let fireMaliyetChart = null;
let aylikKarChart = null;

// Sayfa yüklendiğinde
document.addEventListener('DOMContentLoaded', () => {
    initCharts();
    
    // Mevcut ayı seç
    const bugun = new Date();
    document.getElementById('baslangicAyi').value = bugun.getMonth() + 1;
    
    // Temel verileri yükle
    temelVerileriYukle();
    
    // Hesapla butonuna event listener
    document.getElementById('hesaplaBtn').addEventListener('click', simulasyonuBaslat);
    
    // Input değişikliklerini dinle
    document.getElementById('urunTipi').addEventListener('change', simulasyonuBaslat);
    document.getElementById('miktarTon').addEventListener('change', simulasyonuBaslat);
    document.getElementById('baslangicAyi').addEventListener('change', simulasyonuBaslat);
});

/**
 * Grafikleri başlat
 */
function initCharts() {
    const chartOptions = {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
            legend: {
                labels: {
                    color: '#eaeaea',
                    font: { size: 11 }
                }
            }
        },
        scales: {
            x: {
                ticks: { color: '#a0a0a0' },
                grid: { color: 'rgba(255,255,255,0.05)' }
            },
            y: {
                ticks: { color: '#a0a0a0' },
                grid: { color: 'rgba(255,255,255,0.05)' }
            }
        }
    };
    
    // Mevsimsel Fiyat Grafiği
    fiyatChart = new Chart(document.getElementById('fiyatChart'), {
        type: 'line',
        data: {
            labels: [],
            datasets: [{
                label: 'Fiyat (USD/kg)',
                data: [],
                borderColor: '#e94560',
                backgroundColor: 'rgba(233, 69, 96, 0.1)',
                fill: true,
                tension: 0.4
            }]
        },
        options: chartOptions
    });
    
    // Net Kar Eğrisi
    karEgrisiChart = new Chart(document.getElementById('karEgrisiChart'), {
        type: 'line',
        data: {
            labels: [],
            datasets: [{
                label: 'Net Kar (USD)',
                data: [],
                borderColor: '#27ae60',
                backgroundColor: 'rgba(39, 174, 96, 0.1)',
                fill: true,
                tension: 0.3
            }]
        },
        options: chartOptions
    });
    
    // Fire ve Maliyet Grafiği
    fireMaliyetChart = new Chart(document.getElementById('fireMaliyetChart'), {
        type: 'bar',
        data: {
            labels: [],
            datasets: [
                {
                    label: 'Fire Kaybı (%)',
                    data: [],
                    backgroundColor: '#e94560',
                    yAxisID: 'y'
                },
                {
                    label: 'Depolama Maliyeti ($)',
                    data: [],
                    backgroundColor: '#f39c12',
                    yAxisID: 'y1'
                }
            ]
        },
        options: {
            ...chartOptions,
            scales: {
                ...chartOptions.scales,
                y: {
                    type: 'linear',
                    position: 'left',
                    ticks: { color: '#e94560' },
                    grid: { color: 'rgba(255,255,255,0.05)' },
                    title: { display: true, text: 'Fire (%)', color: '#e94560' }
                },
                y1: {
                    type: 'linear',
                    position: 'right',
                    ticks: { color: '#f39c12' },
                    grid: { display: false },
                    title: { display: true, text: 'Maliyet ($)', color: '#f39c12' }
                }
            }
        }
    });
    
    // Aylık Kar Grafiği
    aylikKarChart = new Chart(document.getElementById('aylikKarChart'), {
        type: 'bar',
        data: {
            labels: [],
            datasets: [{
                label: 'Net Kar (USD)',
                data: [],
                backgroundColor: []
            }]
        },
        options: chartOptions
    });
}

/**
 * Temel verileri yükle (mevsimsel fiyatlar)
 */
async function temelVerileriYukle() {
    try {
        const response = await fetch('/api/depolama/veriler');
        const result = await response.json();
        
        if (result.success && result.data) {
            // Mevsimsel fiyat grafiğini güncelle
            const fiyatlar = result.data.mevsimselFiyatlar;
            fiyatChart.data.labels = fiyatlar.map(f => f.ayAdi);
            fiyatChart.data.datasets[0].data = fiyatlar.map(f => f.fiyatUSD);
            fiyatChart.update();
            
            // İlk simülasyonu başlat
            simulasyonuBaslat();
        }
    } catch (error) {
        console.error('Temel veriler yüklenemedi:', error);
    }
}

/**
 * Simülasyonu başlat
 */
async function simulasyonuBaslat() {
    const urunTipi = document.getElementById('urunTipi').value;
    const miktarTon = document.getElementById('miktarTon').value;
    const baslangicAyi = document.getElementById('baslangicAyi').value;
    
    try {
        const response = await fetch(`/api/depolama/simulasyon?urunTipi=${urunTipi}&miktarTon=${miktarTon}&baslangicAyi=${baslangicAyi}`);
        const result = await response.json();
        
        if (result.success && result.data) {
            sonuclariGoster(result.data);
        } else {
            console.error('Simülasyon hatası:', result.message);
        }
    } catch (error) {
        console.error('Simülasyon başlatılamadı:', error);
    }
}

/**
 * Sonuçları göster
 */
function sonuclariGoster(data) {
    // KPI'ları güncelle
    document.getElementById('optimalSure').textContent = `${data.optimalSonuc.beklemeSuresiAy} Ay`;
    document.getElementById('optimalKar').textContent = formatCurrency(data.optimalSonuc.netKarUSD);
    
    const kazancYuzdesi = data.optimalSonuc.kazancYuzdesi;
    document.getElementById('kazancYuzdesi').textContent = kazancYuzdesi >= 0 
        ? `+${kazancYuzdesi.toFixed(1)}%` 
        : `${kazancYuzdesi.toFixed(1)}%`;
    document.getElementById('kazancYuzdesi').style.color = kazancYuzdesi >= 0 ? '#27ae60' : '#e94560';
    
    document.getElementById('enIyiAy').textContent = data.optimalSonuc.satisAyiAdi;
    
    // Grafikleri güncelle
    grafikleriBunlarlaGuncelle(data);
    
    // Tabloyu güncelle
    tabloGuncelle(data);
    
    // Karar özetini güncelle
    kararOzetiGuncelle(data);
}

/**
 * Grafikleri güncelle
 */
function grafikleriBunlarlaGuncelle(data) {
    const simData = data.aylikSimulasyon;
    
    // Kar Eğrisi Grafiği
    karEgrisiChart.data.labels = simData.map(s => `${s.beklemeSuresiAy} Ay`);
    karEgrisiChart.data.datasets[0].data = simData.map(s => s.netKarUSD);
    karEgrisiChart.update();
    
    // Fire ve Maliyet Grafiği
    fireMaliyetChart.data.labels = simData.map(s => `${s.beklemeSuresiAy} Ay`);
    fireMaliyetChart.data.datasets[0].data = simData.map(s => s.fireKaybiYuzde);
    fireMaliyetChart.data.datasets[1].data = simData.map(s => s.depolamaMaliyetiUSD);
    fireMaliyetChart.update();
    
    // Aylık Kar Grafiği (her ay için net kar)
    aylikKarChart.data.labels = simData.map(s => s.satisAyiAdi);
    aylikKarChart.data.datasets[0].data = simData.map(s => s.netKarUSD);
    aylikKarChart.data.datasets[0].backgroundColor = simData.map(s => 
        s.beklemeSuresiAy === data.optimalSonuc.beklemeSuresiAy ? '#27ae60' : '#0f9b8e'
    );
    aylikKarChart.update();
}

/**
 * Simülasyon tablosunu güncelle
 */
function tabloGuncelle(data) {
    const tbody = document.querySelector('#simulasyonTablosu tbody');
    tbody.innerHTML = '';
    
    data.aylikSimulasyon.forEach(s => {
        const isOptimal = s.beklemeSuresiAy === data.optimalSonuc.beklemeSuresiAy;
        const karZararClass = s.hemenSatisaGoreKarZarar >= 0 ? 'positive' : 'negative';
        
        const row = document.createElement('tr');
        if (isOptimal) row.classList.add('optimal');
        
        row.innerHTML = `
            <td>${s.beklemeSuresiAy} ${isOptimal ? '⭐' : ''}</td>
            <td>${s.satisAyiAdi}</td>
            <td>$${s.satisFiyatUSD.toFixed(2)}</td>
            <td>${s.kalanMiktarTon.toFixed(1)}</td>
            <td>${s.fireKaybiYuzde.toFixed(1)}%</td>
            <td>${formatCurrency(s.depolamaMaliyetiUSD)}</td>
            <td>${formatCurrency(s.netKarUSD)}</td>
            <td class="${karZararClass}">${s.hemenSatisaGoreKarZarar >= 0 ? '+' : ''}${formatCurrency(s.hemenSatisaGoreKarZarar)}</td>
        `;
        tbody.appendChild(row);
    });
}

/**
 * Karar özeti güncelle
 */
function kararOzetiGuncelle(data) {
    const kararDiv = document.getElementById('kararOzeti');
    const opt = data.optimalSonuc;
    const giris = data.girisParametreleri;
    const hemen = data.hemenSatis;
    const depo = data.depolamaParametreleri;
    
    // Öneri belirleme
    let oneriMetni = '';
    let oneriSinifi = '';
    
    if (opt.beklemeSuresiAy === 0) {
        oneriMetni = 'HEMEN SAT';
        oneriSinifi = 'color: #f39c12;';
    } else if (opt.kazancYuzdesi > 10) {
        oneriMetni = `${opt.beklemeSuresiAy} AY BEKLE VE ${opt.satisAyiAdi.toUpperCase()}'DA SAT`;
        oneriSinifi = 'color: #27ae60;';
    } else {
        oneriMetni = `${opt.beklemeSuresiAy} AY BEKLE (DÜŞÜK KAZANÇ)`;
        oneriSinifi = 'color: #f39c12;';
    }
    
    // Fire bilgisi
    const optimalSimData = data.aylikSimulasyon[opt.beklemeSuresiAy];
    const fireKaybi = optimalSimData ? optimalSimData.fireKaybiTon : 0;
    const fireYuzde = optimalSimData ? optimalSimData.fireKaybiYuzde : 0;
    
    kararDiv.innerHTML = `
        <div class="decision-content">
            <h4 style="${oneriSinifi}">📦 ${oneriMetni}</h4>
            
            <p><strong>Giriş Parametreleri:</strong></p>
            <ul>
                <li>Ürün Tipi: <span class="highlight-text">${giris.urunTipi}</span></li>
                <li>Miktar: <span class="highlight-text">${giris.miktarTon} Ton</span></li>
                <li>Başlangıç Ayı: <span class="highlight-text">${giris.baslangicAyiAdi}</span></li>
            </ul>
            
            <p><strong>Analiz Sonuçları:</strong></p>
            <ul>
                <li>Hemen satış geliri: <span class="highlight-text">${formatCurrency(hemen.gelirUSD)}</span> ($${hemen.fiyatUSD.toFixed(2)}/kg)</li>
                <li>Optimal bekleme süresi: <span class="highlight-text">${opt.beklemeSuresiAy} ay</span></li>
                <li>En iyi satış ayı: <span class="highlight-text">${opt.satisAyiAdi}</span></li>
                <li>Optimal net kar: <span class="highlight-text">${formatCurrency(opt.netKarUSD)}</span></li>
                <li>Hemen satışa göre kazanç: <span style="color: ${opt.hemenSatisaGoreKazanc >= 0 ? '#27ae60' : '#e94560'};">${opt.hemenSatisaGoreKazanc >= 0 ? '+' : ''}${formatCurrency(opt.hemenSatisaGoreKazanc)} (${opt.kazancYuzdesi >= 0 ? '+' : ''}${opt.kazancYuzdesi.toFixed(1)}%)</span></li>
            </ul>
            
            <p><strong>Depolama Bilgileri:</strong></p>
            <ul>
                <li>Günlük depolama maliyeti: <span class="highlight-text">$${depo.gunlukMaliyetUSD}/ton/gün</span></li>
                <li>Aylık fire oranı: <span class="highlight-text">%${depo.aylikFireOraniYuzde}</span></li>
                ${opt.beklemeSuresiAy > 0 ? `<li>Tahmini fire kaybı: <span style="color: #e94560;">${fireKaybi.toFixed(1)} ton (%${fireYuzde.toFixed(1)})</span></li>` : ''}
            </ul>
            
            <p style="margin-top: 1rem; padding: 1rem; background: rgba(15, 155, 142, 0.1); border-radius: 8px;">
                <strong>💡 Öneri:</strong> ${getOneriAciklama(data)}
            </p>
        </div>
    `;
}

/**
 * Öneri açıklaması oluştur
 */
function getOneriAciklama(data) {
    const opt = data.optimalSonuc;
    
    if (opt.beklemeSuresiAy === 0) {
        return 'Mevcut fiyatlar zaten en yüksek seviyede veya beklemenin fire ve depolama maliyetleri nedeniyle dezavantajlı olacağı hesaplandı. Ürünü hemen satmanız önerilir.';
    }
    
    if (opt.kazancYuzdesi > 15) {
        return `${opt.satisAyiAdi} ayında fiyatların yükselmesi bekleniyor. ${opt.beklemeSuresiAy} ay bekleyerek %${opt.kazancYuzdesi.toFixed(1)} daha fazla kazanç elde edebilirsiniz. Bu süre zarfında oluşacak fire ve depolama maliyetleri hesaba katılmıştır.`;
    }
    
    if (opt.kazancYuzdesi > 5) {
        return `${opt.satisAyiAdi} ayında satış yaparak makul bir ek kazanç sağlanabilir. Ancak kazanç marjı düşük olduğundan, piyasa koşullarını yakından takip etmeniz ve alternatif stratejileri değerlendirmeniz önerilir.`;
    }
    
    return `Beklemenin sağlayacağı ek kazanç sınırlı. Fire ve depolama maliyetleri hesaba katıldığında, kararınızı lojistik koşullar ve nakit akışı ihtiyacınıza göre vermeniz önerilir.`;
}

/**
 * Para birimi formatla
 */
function formatCurrency(value) {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
    }).format(value);
}

