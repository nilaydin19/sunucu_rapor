/**
 * Veri Doğrulama Middleware
 * 
 * Request verilerini doğrular
 */

const { sendError } = require('../utils/helpers');

/**
 * ID parametresini doğrula
 * @param {Request} req - Express request
 * @param {Response} res - Express response
 * @param {Function} next - Express next
 * @param {string} id - ID değeri
 */
function validateId(req, res, next, id) {
  const numId = parseInt(id);
  if (isNaN(numId) || numId <= 0) {
    return sendError(res, 'Geçersiz ID parametresi', 400);
  }
  req.params.id = numId;
  next();
}

/**
 * Sayfa numarası ve limit doğrulama
 * @param {Request} req - Express request
 * @param {Response} res - Express response
 * @param {Function} next - Express next
 */
function validatePagination(req, res, next) {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;

  if (page < 1 || limit < 1) {
    return sendError(res, 'Sayfa ve limit değerleri pozitif olmalıdır', 400);
  }

  req.pagination = {
    page,
    limit,
    offset: (page - 1) * limit
  };

  next();
}

/**
 * Tarih aralığı doğrulama
 * @param {Request} req - Express request
 * @param {Response} res - Express response
 * @param {Function} next - Express next
 */
function validateDateRange(req, res, next) {
  const { startDate, endDate } = req.query;

  if (startDate && endDate) {
    const start = new Date(startDate);
    const end = new Date(endDate);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return sendError(res, 'Geçersiz tarih formatı (YYYY-MM-DD)', 400);
    }

    if (start > end) {
      return sendError(res, 'Başlangıç tarihi bitiş tarihinden sonra olamaz', 400);
    }

    req.dateRange = { startDate: start, endDate: end };
  }

  next();
}

module.exports = {
  validateId,
  validatePagination,
  validateDateRange
};


