/**
 * Yardımcı Fonksiyonlar
 * 
 * Genel amaçlı yardımcı fonksiyonlar
 */

/**
 * Tarih formatla (YYYY-MM-DD)
 * @param {Date} date - Tarih objesi
 * @returns {string} Formatlanmış tarih
 */
function formatDate(date) {
  if (!date) return null;
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Sayıyı formatla (binlik ayırıcı ile)
 * @param {number} num - Sayı
 * @param {number} decimals - Ondalık basamak sayısı
 * @returns {string} Formatlanmış sayı
 */
function formatNumber(num, decimals = 2) {
  if (num === null || num === undefined) return '0';
  return Number(num).toLocaleString('tr-TR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

/**
 * Para formatı (TL)
 * @param {number} amount - Miktar
 * @returns {string} Formatlanmış para
 */
function formatCurrency(amount) {
  if (amount === null || amount === undefined) return '0,00 ₺';
  return `${formatNumber(amount, 2)} ₺`;
}

/**
 * Yüzde formatı
 * @param {number} value - Değer
 * @param {number} decimals - Ondalık basamak sayısı
 * @returns {string} Formatlanmış yüzde
 */
function formatPercent(value, decimals = 2) {
  if (value === null || value === undefined) return '0%';
  return `${formatNumber(value, decimals)}%`;
}

/**
 * SQL injection ve XSS koruması için string temizle
 * @param {string} str - Temizlenecek string
 * @returns {string} Temizlenmiş string
 */
function sanitizeString(str) {
  if (typeof str !== 'string') return str;
  return str
    .replace(/[<>]/g, '') // HTML tag'lerini kaldır
    .trim();
}

/**
 * Validasyon: Sayı mı?
 * @param {any} value - Kontrol edilecek değer
 * @returns {boolean} Sayı ise true
 */
function isNumber(value) {
  return !isNaN(value) && !isNaN(parseFloat(value));
}

/**
 * Validasyon: Pozitif sayı mı?
 * @param {any} value - Kontrol edilecek değer
 * @returns {boolean} Pozitif sayı ise true
 */
function isPositiveNumber(value) {
  return isNumber(value) && parseFloat(value) > 0;
}

/**
 * API response wrapper
 * @param {Response} res - Express response objesi
 * @param {any} data - Döndürülecek veri
 * @param {number} statusCode - HTTP status kodu
 */
function sendResponse(res, data, statusCode = 200) {
  res.status(statusCode).json({
    success: true,
    data: data,
    timestamp: new Date().toISOString()
  });
}

/**
 * API error response wrapper
 * @param {Response} res - Express response objesi
 * @param {string} message - Hata mesajı
 * @param {number} statusCode - HTTP status kodu
 */
function sendError(res, message, statusCode = 500) {
  res.status(statusCode).json({
    success: false,
    error: message,
    timestamp: new Date().toISOString()
  });
}

module.exports = {
  formatDate,
  formatNumber,
  formatCurrency,
  formatPercent,
  sanitizeString,
  isNumber,
  isPositiveNumber,
  sendResponse,
  sendError
};


