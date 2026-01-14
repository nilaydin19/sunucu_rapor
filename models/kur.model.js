const { pool } = require('../db/connection');

async function getLatestRate() {
  const [rows] = await pool.execute(
    'SELECT DolarKuru, Tarih FROM kur_tarihsel ORDER BY Tarih DESC LIMIT 1'
  );
  return rows;
}

async function getTodayRecord(bugun) {
  const [rows] = await pool.execute(
    'SELECT Tarih FROM kur_tarihsel WHERE DATE(Tarih) = DATE(?)',
    [bugun]
  );
  return rows;
}

async function insertTodayRate(kur, tarih) {
  return pool.execute('INSERT INTO kur_tarihsel (DolarKuru, Tarih) VALUES (?, ?)', [kur, tarih]);
}

async function updateTodayRate(kur, bugun) {
  return pool.execute('UPDATE kur_tarihsel SET DolarKuru = ? WHERE DATE(Tarih) = DATE(?)', [kur, bugun]);
}

async function getLatestDolarKuruOnly() {
  const [rows] = await pool.execute(
    'SELECT DolarKuru FROM kur_tarihsel ORDER BY Tarih DESC LIMIT 1'
  );
  return rows;
}

module.exports = {
  getLatestRate,
  getTodayRecord,
  insertTodayRate,
  updateTodayRate,
  getLatestDolarKuruOnly
};
