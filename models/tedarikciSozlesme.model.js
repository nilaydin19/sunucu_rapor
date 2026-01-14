const { pool } = require('../db/connection');

async function listAll() {
  const [rows] = await pool.execute(
    'SELECT SozlesmeID, UretimAlaniID, SozlesmeTarihi, BirimFiyat_USD, AvansMaliyeti_Faiz, SozlesmeTuru FROM tedarikci_sozlesmeleri ORDER BY SozlesmeID DESC'
  );
  return rows;
}

async function getById(id) {
  const [rows] = await pool.execute(
    'SELECT SozlesmeID, UretimAlaniID, SozlesmeTarihi, BirimFiyat_USD, AvansMaliyeti_Faiz, SozlesmeTuru FROM tedarikci_sozlesmeleri WHERE SozlesmeID = ? LIMIT 1',
    [id]
  );
  return rows[0] || null;
}

async function create(payload) {
  const {
    UretimAlaniID = null,
    SozlesmeTarihi,
    BirimFiyat_USD = null,
    AvansMaliyeti_Faiz = null,
    SozlesmeTuru = null
  } = payload;

  const [result] = await pool.execute(
    'INSERT INTO tedarikci_sozlesmeleri (UretimAlaniID, SozlesmeTarihi, BirimFiyat_USD, AvansMaliyeti_Faiz, SozlesmeTuru) VALUES (?, ?, ?, ?, ?)',
    [UretimAlaniID, SozlesmeTarihi, BirimFiyat_USD, AvansMaliyeti_Faiz, SozlesmeTuru]
  );

  return result.insertId;
}

async function updateById(id, payload) {
  const {
    UretimAlaniID,
    SozlesmeTarihi,
    BirimFiyat_USD,
    AvansMaliyeti_Faiz,
    SozlesmeTuru
  } = payload;

  const [result] = await pool.execute(
    `UPDATE tedarikci_sozlesmeleri
     SET
       UretimAlaniID = COALESCE(?, UretimAlaniID),
       SozlesmeTarihi = COALESCE(?, SozlesmeTarihi),
       BirimFiyat_USD = COALESCE(?, BirimFiyat_USD),
       AvansMaliyeti_Faiz = COALESCE(?, AvansMaliyeti_Faiz),
       SozlesmeTuru = COALESCE(?, SozlesmeTuru)
     WHERE SozlesmeID = ?`,
    [
      UretimAlaniID ?? null,
      SozlesmeTarihi ?? null,
      BirimFiyat_USD ?? null,
      AvansMaliyeti_Faiz ?? null,
      SozlesmeTuru ?? null,
      id
    ]
  );

  return result.affectedRows;
}

async function deleteById(id) {
  const [result] = await pool.execute('DELETE FROM tedarikci_sozlesmeleri WHERE SozlesmeID = ?', [id]);
  return result.affectedRows;
}

module.exports = {
  listAll,
  getById,
  create,
  updateById,
  deleteById
};
