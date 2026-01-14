

function formatDate(date) {
  if (!date) return null;
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatNumber(num, decimals = 2) {
  if (num === null || num === undefined) return '0';
  return Number(num).toLocaleString('tr-TR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

function formatCurrency(amount) {
  if (amount === null || amount === undefined) return '0,00 ₺';
  return `${formatNumber(amount, 2)} ₺`;
}

function formatPercent(value, decimals = 2) {
  if (value === null || value === undefined) return '0%';
  return `${formatNumber(value, decimals)}%`;
}

function sanitizeString(str) {
  if (typeof str !== 'string') return str;
  return str
    .replace(/[<>]/g, '')
    .trim();
}

function isNumber(value) {
  return !isNaN(value) && !isNaN(parseFloat(value));
}

function isPositiveNumber(value) {
  return isNumber(value) && parseFloat(value) > 0;
}

function sendResponse(res, data, statusCode = 200) {
  res.status(statusCode).json({
    success: true,
    data: data,
    timestamp: new Date().toISOString()
  });
}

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

