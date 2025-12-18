/**
 * Hata Yönetimi Middleware
 * 
 * Tüm hataları yakalar ve uygun formatta döner
 */

/**
 * Hata yönetimi middleware
 * @param {Error} err - Hata objesi
 * @param {Request} req - Express request objesi
 * @param {Response} res - Express response objesi
 * @param {Function} next - Express next fonksiyonu
 */
function errorHandler(err, req, res, next) {
  console.error('❌ Hata:', err);

  // MySQL hataları
  if (err.code === 'ER_ACCESS_DENIED_ERROR') {
    return res.status(500).json({
      error: 'Veritabanı erişim hatası',
      message: 'Veritabanı kullanıcı adı veya şifresi hatalı',
      code: err.code
    });
  }

  if (err.code === 'ECONNREFUSED') {
    return res.status(500).json({
      error: 'Veritabanı bağlantı hatası',
      message: 'MySQL sunucusuna bağlanılamıyor',
      code: err.code
    });
  }

  if (err.code === 'ER_NO_SUCH_TABLE') {
    return res.status(500).json({
      error: 'Tablo bulunamadı',
      message: err.message,
      code: err.code
    });
  }

  // Varsayılan hata
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Sunucu hatası oluştu';

  res.status(statusCode).json({
    error: 'Hata oluştu',
    message: message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
}

/**
 * 404 Not Found handler
 */
function notFoundHandler(req, res, next) {
  res.status(404).json({
    error: 'Sayfa bulunamadı',
    path: req.path,
    method: req.method
  });
}

module.exports = {
  errorHandler,
  notFoundHandler
};


