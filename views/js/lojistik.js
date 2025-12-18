/**
 * Lojistik Yöntem Seçimi JavaScript
 */

let yontemChart = null;
let sirketChart = null;

// Sayfa yüklendiğinde
document.addEventListener('DOMContentLoaded', () => {
    kpiYukle();
    ulkeleriYukle();
    karsilastirmaYukle();
});

/**
 * KPI verilerini yükle - Hibrit Model
 * 1. TR Min. Maliyet (Aktif Pazar)
 * 2. Potansiyel Pazar Sayısı
 * 3. En Ucuz Potansiyel
 * 4. TR Avantajı (%)
 */
async function kpiYukle() {
    try {
        const response = await fetch('/api/lojistik/kpi');
        const result = await response.json();
        
        if (result.success) {
            const data = result.data;
            
            // 1. Türkiye Min. Maliyet
            document.getElementById('kpi-tr-min').textContent = 
                data.turkiyeMinMaliyet ? '$' + data.turkiyeMinMaliyet : '-';
            document.getElementById('kpi-tr-meta').textContent = 
                data.turkiyeSirket ? `${data.turkiyeTasima} - ${data.turkiyeSirket}` : 'Aktif Pazar';
            
            // 2. Potansiyel Pazar Sayısı
            document.getElementById('kpi-potansiyel-sayi').textContent = 
                data.potansiyelPazarSayisi || '-';
            
            // 3. En Ucuz Potansiyel
            if (data.enUcuzPotansiyel) {
                document.getElementById('kpi-en-ucuz-potansiyel').textContent = 
                    '$' + data.enUcuzPotansiyel.maliyet;
                document.getElementById('kpi-potansiyel-meta').textContent = 
                    data.enUcuzPotansiyel.ulke;
            }
            
            // 4. TR Avantajı
            document.getElementById('kpi-tr-avantaj').textContent = 
                data.trAvantajiYuzde !== undefined ? '%' + data.trAvantajiYuzde : '-';
            document.getElementById('kpi-karar-oneri').textContent = 
                data.kararOnerisi || '-';
            
            // Avantaj rengini ayarla
            const avantajEl = document.getElementById('kpi-tr-avantaj');
            if (data.trAvantajiYuzde > 50) {
                avantajEl.style.color = '#00ff88';
            } else if (data.trAvantajiYuzde >= 20) {
                avantajEl.style.color = '#ffcc00';
            } else {
                avantajEl.style.color = '#ff6666';
            }
        }
    } catch (error) {
        console.error('KPI yükleme hatası:', error);
    }
}

/**
 * Ülkeleri dropdown'a yükle
 * Türkiye = Aktif Pazar, Diğerleri = Potansiyel
 */
async function ulkeleriYukle() {
    try {
        const response = await fetch('/api/lojistik/ulkeler');
        const result = await response.json();
        
        if (result.success) {
            const select = document.getElementById('ulke-select');
            
            // Türkiye'yi en üste koy (Aktif Pazar)
            const turkiye = result.data.find(u => u.UlkeAdi.toLowerCase() === 'türkiye' || u.UlkeAdi.toLowerCase() === 'turkiye');
            const digerler = result.data.filter(u => u.UlkeAdi.toLowerCase() !== 'türkiye' && u.UlkeAdi.toLowerCase() !== 'turkiye');
            
            if (turkiye) {
                const optGroupAktif = document.createElement('optgroup');
                optGroupAktif.label = '🟢 Aktif Pazar';
                const optionTr = document.createElement('option');
                optionTr.value = turkiye.UlkeID;
                optionTr.textContent = '🇹🇷 ' + turkiye.UlkeAdi + ' (Mevcut İhracat)';
                optGroupAktif.appendChild(optionTr);
                select.appendChild(optGroupAktif);
            }
            
            // Potansiyel pazarlar
            const optGroupPotansiyel = document.createElement('optgroup');
            optGroupPotansiyel.label = '🟡 Potansiyel Pazarlar';
            digerler.forEach(ulke => {
                const option = document.createElement('option');
                option.value = ulke.UlkeID;
                option.textContent = ulke.UlkeAdi;
                optGroupPotansiyel.appendChild(option);
            });
            select.appendChild(optGroupPotansiyel);
        }
    } catch (error) {
        console.error('Ülke listesi yükleme hatası:', error);
    }
}

/**
 * Analiz yap
 */
async function analizYap() {
    const ulkeId = document.getElementById('ulke-select').value;
    const miktar = document.getElementById('miktar-input').value;
    
    if (!ulkeId) {
        alert('Lütfen bir ülke seçin');
        return;
    }
    
    try {
        const response = await fetch(`/api/lojistik/analiz?ulkeId=${ulkeId}&miktar=${miktar}`);
        const result = await response.json();
        
        if (result.success) {
            sonuclariGoster(result.data);
        } else {
            alert(result.message || 'Analiz yapılamadı');
        }
    } catch (error) {
        console.error('Analiz hatası:', error);
        alert('Bağlantı hatası: ' + error.message);
    }
}

/**
 * Sonuçları göster
 */
function sonuclariGoster(data) {
    const section = document.getElementById('sonuclar-section');
    section.style.display = 'block';
    
    // Başlık güncelle
    document.getElementById('sonuc-baslik').textContent = 
        `📦 ${data.ulke.adi} - ${data.sevkiyatMiktariTon} Ton Sevkiyat Analizi`;
    
    // Özet kartları
    const ozetContainer = document.getElementById('sonuc-ozet');
    ozetContainer.innerHTML = `
        <div class="sonuc-ozet-card best">
            <div class="sonuc-ozet-label">💰 En Ekonomik Seçenek</div>
            <div class="sonuc-ozet-value">${data.enIyiSecenek.sirketAdi}</div>
            <div class="sonuc-ozet-meta">${data.enIyiSecenek.tasimaTuru} - $${data.enIyiSecenek.toplamMaliyetUSD.toLocaleString('tr-TR')}</div>
        </div>
        <div class="sonuc-ozet-card fast">
            <div class="sonuc-ozet-label">⚡ En Hızlı Seçenek</div>
            <div class="sonuc-ozet-value">${data.enHizliSecenek.sirketAdi}</div>
            <div class="sonuc-ozet-meta">${data.enHizliSecenek.tasimaTuru} - ${data.enHizliSecenek.sureGun} Gün</div>
        </div>
        <div class="sonuc-ozet-card">
            <div class="sonuc-ozet-label">📊 Toplam Seçenek</div>
            <div class="sonuc-ozet-value">${data.tumSecenekler.length}</div>
            <div class="sonuc-ozet-meta">${Object.keys(data.tasimaGruplari).length} farklı taşıma türü</div>
        </div>
    `;
    
    // Grafikleri oluştur
    yontemGrafikOlustur(data);
    sirketGrafikOlustur(data);
    
    // Tabloyu doldur
    tabloOlustur(data);
    
    // Karar özeti
    kararOzetiOlustur(data);
    
    // Scroll to results
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/**
 * Yöntem karşılaştırma grafiği
 */
function yontemGrafikOlustur(data) {
    const ctx = document.getElementById('yontem-karsilastirma-chart').getContext('2d');
    
    if (yontemChart) {
        yontemChart.destroy();
    }
    
    const gruplar = data.tasimaGruplari;
    const labels = Object.keys(gruplar);
    const maliyetler = labels.map(tur => {
        const enIyi = gruplar[tur].reduce((p, c) => p.toplamMaliyetUSD < c.toplamMaliyetUSD ? p : c);
        return enIyi.toplamMaliyetUSD;
    });
    const sureler = labels.map(tur => {
        const enIyi = gruplar[tur].reduce((p, c) => p.sureGun < c.sureGun ? p : c);
        return enIyi.sureGun;
    });
    
    const renkler = {
        'DENIZ': 'rgba(0, 150, 255, 0.8)',
        'HAVA': 'rgba(255, 150, 0, 0.8)',
        'KARA': 'rgba(0, 200, 100, 0.8)'
    };
    
    yontemChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Maliyet (USD)',
                    data: maliyetler,
                    backgroundColor: labels.map(l => renkler[l] || 'rgba(100, 100, 100, 0.8)'),
                    borderRadius: 8,
                    yAxisID: 'y'
                },
                {
                    label: 'Süre (Gün)',
                    data: sureler,
                    type: 'line',
                    borderColor: '#ffcc00',
                    backgroundColor: 'rgba(255, 204, 0, 0.1)',
                    borderWidth: 3,
                    pointRadius: 6,
                    pointBackgroundColor: '#ffcc00',
                    fill: true,
                    yAxisID: 'y1'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    labels: {
                        color: 'rgba(255, 255, 255, 0.8)',
                        font: { family: 'Source Sans Pro', size: 12 }
                    }
                }
            },
            scales: {
                x: {
                    ticks: { color: 'rgba(255, 255, 255, 0.7)' },
                    grid: { color: 'rgba(255, 255, 255, 0.05)' }
                },
                y: {
                    type: 'linear',
                    position: 'left',
                    title: {
                        display: true,
                        text: 'Maliyet (USD)',
                        color: 'rgba(255, 255, 255, 0.7)'
                    },
                    ticks: { 
                        color: 'rgba(255, 255, 255, 0.7)',
                        callback: v => '$' + v.toLocaleString()
                    },
                    grid: { color: 'rgba(255, 255, 255, 0.05)' }
                },
                y1: {
                    type: 'linear',
                    position: 'right',
                    title: {
                        display: true,
                        text: 'Süre (Gün)',
                        color: '#ffcc00'
                    },
                    ticks: { color: '#ffcc00' },
                    grid: { drawOnChartArea: false }
                }
            }
        }
    });
}

/**
 * Şirket bazlı maliyet grafiği
 */
function sirketGrafikOlustur(data) {
    const ctx = document.getElementById('sirket-maliyet-chart').getContext('2d');
    
    if (sirketChart) {
        sirketChart.destroy();
    }
    
    // Şirket bazında grupla
    const sirketGruplari = {};
    data.tumSecenekler.forEach(s => {
        const key = s.sirketAdi;
        if (!sirketGruplari[key]) {
            sirketGruplari[key] = [];
        }
        sirketGruplari[key].push(s);
    });
    
    const labels = Object.keys(sirketGruplari);
    const maliyetler = labels.map(sirket => {
        const enDusuk = sirketGruplari[sirket].reduce((p, c) => 
            p.toplamMaliyetUSD < c.toplamMaliyetUSD ? p : c
        );
        return enDusuk.toplamMaliyetUSD;
    });
    
    // Renk gradyanı
    const gradyan = ctx.createLinearGradient(0, 0, 0, 300);
    gradyan.addColorStop(0, 'rgba(0, 212, 255, 0.8)');
    gradyan.addColorStop(1, 'rgba(0, 150, 200, 0.3)');
    
    sirketChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Toplam Maliyet (USD)',
                data: maliyetler,
                backgroundColor: gradyan,
                borderColor: 'rgba(0, 212, 255, 1)',
                borderWidth: 2,
                borderRadius: 8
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
                        label: ctx => '$' + ctx.parsed.x.toLocaleString('tr-TR')
                    }
                }
            },
            scales: {
                x: {
                    ticks: { 
                        color: 'rgba(255, 255, 255, 0.7)',
                        callback: v => '$' + v.toLocaleString()
                    },
                    grid: { color: 'rgba(255, 255, 255, 0.05)' }
                },
                y: {
                    ticks: { color: 'rgba(255, 255, 255, 0.8)' },
                    grid: { display: false }
                }
            }
        }
    });
}

/**
 * Tablo oluştur
 */
function tabloOlustur(data) {
    const tbody = document.getElementById('secenekler-tbody');
    tbody.innerHTML = '';
    
    // En iyi seçeneği bul
    const enIyiId = data.enIyiSecenek.lojistikId;
    
    data.tumSecenekler.forEach(secenek => {
        const isEnIyi = secenek.lojistikId === enIyiId;
        
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong>${secenek.sirketAdi}</strong></td>
            <td><span class="badge ${secenek.tasimaTuru.toLowerCase()}">${secenek.tasimaTuru}</span></td>
            <td>${secenek.sureGun} gün</td>
            <td>%${secenek.fireOrani.toFixed(1)}</td>
            <td><strong>$${secenek.toplamMaliyetUSD.toLocaleString('tr-TR')}</strong></td>
            <td>$${secenek.birimNetMaliyetUSD.toFixed(4)}/kg</td>
            <td>${isEnIyi ? '<span class="badge onerilen">✓ ÖNERİLEN</span>' : ''}</td>
        `;
        tbody.appendChild(tr);
    });
}

/**
 * Karar özeti oluştur
 */
function kararOzetiOlustur(data) {
    const icerik = document.getElementById('karar-ozeti-icerik');
    
    const enIyi = data.enIyiSecenek;
    const enHizli = data.enHizliSecenek;
    
    // Türkiye mi kontrol et
    const isTurkiye = data.ulke.adi.toLowerCase() === 'türkiye' || data.ulke.adi.toLowerCase() === 'turkiye';
    const pazarTipi = isTurkiye ? '🟢 Aktif Pazar' : '🟡 Potansiyel Pazar';
    const pazarAciklama = isTurkiye 
        ? '(Mısır\'dan mevcut ihracat yapılan pazar)' 
        : '(Gelecekte ihracat yapılabilecek potansiyel pazar)';
    
    // Maliyet tasarrufu hesapla (en pahalıya göre)
    const enPahali = data.tumSecenekler.reduce((p, c) => 
        p.toplamMaliyetUSD > c.toplamMaliyetUSD ? p : c
    );
    const tasarruf = enPahali.toplamMaliyetUSD - enIyi.toplamMaliyetUSD;
    const tasarrufYuzde = ((tasarruf / enPahali.toplamMaliyetUSD) * 100).toFixed(1);
    
    // Süre avantajı
    const enYavas = data.tumSecenekler.reduce((p, c) => p.sureGun > c.sureGun ? p : c);
    const sureAvantaji = enYavas.sureGun - enHizli.sureGun;
    
    icerik.innerHTML = `
        <p><strong>📊 Analiz Özeti:</strong></p>
        <ul>
            <li>Hedef Pazar: <span class="highlight-text">${isTurkiye ? '🇹🇷 ' : ''}${data.ulke.adi}</span> - ${pazarTipi}</li>
            <li style="font-size: 13px; color: rgba(255,255,255,0.6);">${pazarAciklama}</li>
            <li>Tahmini Sevkiyat: <span class="highlight-text">${data.sevkiyatMiktariTon} Ton</span> (${data.sevkiyatMiktariKg.toLocaleString('tr-TR')} kg)</li>
            <li>Değerlendirilen Seçenek: <span class="highlight-text">${data.tumSecenekler.length} alternatif</span></li>
        </ul>
        
        <p><strong>💰 Maliyet Açısından En İyi:</strong></p>
        <p style="padding: 12px; background: rgba(0, 255, 136, 0.1); border-radius: 8px; border-left: 4px solid #00ff88;">
            <span class="success-text">${enIyi.sirketAdi}</span> ile <span class="success-text">${enIyi.tasimaTuru}</span> yolu<br>
            Toplam Maliyet: <strong>$${enIyi.toplamMaliyetUSD.toLocaleString('tr-TR')}</strong><br>
            Teslimat Süresi: ${enIyi.sureGun} gün | Fire Oranı: %${enIyi.fireOrani.toFixed(1)}
        </p>
        
        <p><strong>⚡ Hız Açısından En İyi:</strong></p>
        <p style="padding: 12px; background: rgba(255, 204, 0, 0.1); border-radius: 8px; border-left: 4px solid #ffcc00;">
            <span class="warning-text">${enHizli.sirketAdi}</span> ile <span class="warning-text">${enHizli.tasimaTuru}</span> yolu<br>
            Teslimat Süresi: <strong>${enHizli.sureGun} gün</strong><br>
            Toplam Maliyet: $${enHizli.toplamMaliyetUSD.toLocaleString('tr-TR')}
        </p>
        
        <p><strong>📈 Tasarruf Potansiyeli:</strong></p>
        <ul>
            <li>En pahalı seçeneğe göre: <span class="success-text">$${tasarruf.toLocaleString('tr-TR')} (%${tasarrufYuzde})</span> tasarruf</li>
            <li>En yavaş seçeneğe göre: <span class="success-text">${sureAvantaji} gün</span> daha hızlı teslimat mümkün</li>
        </ul>
        
        <p><strong>💡 Öneri:</strong></p>
        <p>${getOneri(data)}</p>
    `;
}

/**
 * Duruma göre öneri üret
 * Türkiye = Aktif pazar (mevcut ihracat)
 * Diğerleri = Potansiyel pazarlar
 */
function getOneri(data) {
    const enIyi = data.enIyiSecenek;
    const enHizli = data.enHizliSecenek;
    
    // Türkiye mi kontrol et
    const isTurkiye = data.ulke.adi.toLowerCase() === 'türkiye' || data.ulke.adi.toLowerCase() === 'turkiye';
    
    if (isTurkiye) {
        // Türkiye için (Aktif Pazar) öneriler
        if (enIyi.lojistikId === enHizli.lojistikId) {
            return `Mevcut Türkiye ihracatı için <span class="success-text">${enIyi.sirketAdi}</span> hem maliyet hem hız açısından en optimal seçenektir. ${enIyi.tasimaTuru} yolu ile mevcut anlaşmaların devam ettirilmesi veya yenilenmesi önerilir.`;
        }
        
        if (enIyi.tasimaTuru === 'DENIZ' && enHizli.tasimaTuru === 'HAVA') {
            return `Türkiye pazarı için karma lojistik stratejisi önerilir: Düzenli sevkiyatlar için <span class="success-text">${enIyi.sirketAdi} (DENİZ)</span>, acil siparişler için <span class="warning-text">${enHizli.sirketAdi} (HAVA)</span> tercih edilmelidir.`;
        }
        
        return `Türkiye pazarında maliyet optimizasyonu için <span class="success-text">${enIyi.sirketAdi}</span> ile ${enIyi.tasimaTuru} yolu tercih edilmelidir. Yüksek talebi karşılamak için ${enHizli.sirketAdi} yedek opsiyon olarak tutulabilir.`;
    } else {
        // Potansiyel pazarlar için öneriler
        if (enIyi.lojistikId === enHizli.lojistikId) {
            return `Bu pazara giriş planlanıyorsa, <span class="success-text">${enIyi.sirketAdi}</span> hem maliyet hem hız açısından en optimal seçenektir. Pazar girişi öncesi bu şirketle ön görüşme yapılması önerilir.`;
        }
        
        if (enIyi.tasimaTuru === 'DENIZ' && enHizli.tasimaTuru === 'HAVA') {
            return `Bu potansiyel pazara giriş yapılacaksa: İlk örnek sevkiyatlar için <span class="warning-text">${enHizli.sirketAdi} (HAVA)</span>, düzenli ihracat başladığında <span class="success-text">${enIyi.sirketAdi} (DENİZ)</span> tercih edilebilir.`;
        }
        
        return `Bu potansiyel pazara ihracat planlanıyorsa, <span class="success-text">${enIyi.sirketAdi}</span> ile ${enIyi.tasimaTuru} yolu önerilir. Pazar araştırması ve fiyat müzakeresi için ön hazırlık yapılmalıdır.`;
    }
}

/**
 * Tüm ülkeler karşılaştırma tablosunu yükle
 * Türkiye = Aktif, Diğerleri = Potansiyel
 */
async function karsilastirmaYukle() {
    try {
        const response = await fetch('/api/lojistik/karsilastirma?miktar=10');
        const result = await response.json();
        
        if (result.success) {
            const tbody = document.getElementById('karsilastirma-tbody');
            tbody.innerHTML = '';
            
            // Türkiye'yi en üste koy
            const sortedUlkeler = [...result.data.ulkeOzeti].sort((a, b) => {
                const aIsTurkiye = a.ulkeAdi.toLowerCase() === 'türkiye' || a.ulkeAdi.toLowerCase() === 'turkiye';
                const bIsTurkiye = b.ulkeAdi.toLowerCase() === 'türkiye' || b.ulkeAdi.toLowerCase() === 'turkiye';
                if (aIsTurkiye) return -1;
                if (bIsTurkiye) return 1;
                return 0;
            });
            
            sortedUlkeler.forEach((ulke, index) => {
                const isTurkiye = ulke.ulkeAdi.toLowerCase() === 'türkiye' || ulke.ulkeAdi.toLowerCase() === 'turkiye';
                const durumBadge = isTurkiye 
                    ? '<span class="badge aktif-pazar">🟢 Aktif</span>'
                    : '<span class="badge potansiyel-pazar">🟡 Potansiyel</span>';
                
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td><strong>${isTurkiye ? '🇹🇷 ' : ''}${ulke.ulkeAdi}</strong></td>
                    <td>${durumBadge}</td>
                    <td><span class="badge ${ulke.tasimaTuru.toLowerCase()}">${ulke.tasimaTuru}</span></td>
                    <td>${ulke.sirketAdi}</td>
                    <td>${ulke.sureGun} gün</td>
                    <td><strong>$${ulke.toplamMaliyetUSD.toLocaleString('tr-TR')}</strong></td>
                    <td>${getRiskBadge(ulke.riskSkoru)}</td>
                `;
                tbody.appendChild(tr);
            });
        }
    } catch (error) {
        console.error('Karşılaştırma yükleme hatası:', error);
    }
}

/**
 * Risk skoru badge'i
 */
function getRiskBadge(skor) {
    if (skor <= 2) {
        return `<span style="color: #00ff88;">●</span> ${skor.toFixed(1)} (Düşük)`;
    } else if (skor <= 4) {
        return `<span style="color: #ffcc00;">●</span> ${skor.toFixed(1)} (Orta)`;
    } else {
        return `<span style="color: #ff6666;">●</span> ${skor.toFixed(1)} (Yüksek)`;
    }
}

