/**
 * Dashboard JavaScript
 * 
 * Ana dashboard işlevselliği
 */

// Sayfa yüklendiğinde çalışacak fonksiyonlar
document.addEventListener('DOMContentLoaded', async () => {
    await checkSystemStatus();
});

/**
 * Sistem durumunu kontrol et
 */
async function checkSystemStatus() {
    const statusDiv = document.getElementById('system-status');
    
    try {
        // API health check
        const healthResponse = await fetch('/api/health');
        const healthData = await healthResponse.json();
        
        // DB connection check
        const dbResponse = await fetch('/api/db/test');
        const dbData = await dbResponse.json();
        
        if (healthData.status === 'OK' && dbData.success) {
            statusDiv.innerHTML = `
                <p style="color: green;">✅ API: Çalışıyor</p>
                <p style="color: green;">✅ Veritabanı: Bağlı</p>
                <p style="color: green;">📊 Tablolar: ${dbData.data.tables || 'N/A'}</p>
                <p style="color: green;">👁️ View'lar: ${dbData.data.views || 'N/A'}</p>
                <p style="color: green;">⚙️ Stored Procedures: ${dbData.data.procedures || 'N/A'}</p>
            `;
        } else {
            statusDiv.innerHTML = `
                <p style="color: orange;">⚠️ Sistem kısmen çalışıyor</p>
                <p>API: ${healthData.status || 'Bilinmiyor'}</p>
                <p>DB: ${dbData.success ? 'Bağlı' : 'Bağlantı hatası'}</p>
            `;
        }
    } catch (error) {
        statusDiv.innerHTML = `
            <p style="color: red;">❌ Sistem hatası</p>
            <p>${error.message}</p>
        `;
    }
}


