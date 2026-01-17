
function errorHandler(err, req, res, next) {
  console.error('❌ Hata:', err);

  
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

  
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Sunucu hatası oluştu';

  res.status(statusCode).json({
    error: 'Hata oluştu',
    message: message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
}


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


