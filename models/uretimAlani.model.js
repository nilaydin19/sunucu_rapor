const { pool } = require('../db/connection');

async function listAll() {
  const [rows] = await pool.execute(
    'SELECT UretimAlaniID, UretimAlani_m2, MevcutKapasite_Ton, Maliyet_USD, KaliteSkoru, RiskSkoru, AlanAdi FROM uretim_alanlari ORDER BY UretimAlaniID DESC'
  );
  return rows;
}

async function getById(id) {
  const [rows] = await pool.execute(
    'SELECT UretimAlaniID, UretimAlani_m2, MevcutKapasite_Ton, Maliyet_USD, KaliteSkoru, RiskSkoru, AlanAdi FROM uretim_alanlari WHERE UretimAlaniID = ? LIMIT 1',
    [id]
  );
  return rows[0] || null;
}

async function create(payload) {
  const {
    UretimAlani_m2 = null,
    MevcutKapasite_Ton,
    Maliyet_USD = null,
    KaliteSkoru = null,
    RiskSkoru = null,
    AlanAdi = null
  } = payload;

  const [result] = await pool.execute(
    'INSERT INTO uretim_alanlari (UretimAlani_m2, MevcutKapasite_Ton, Maliyet_USD, KaliteSkoru, RiskSkoru, AlanAdi) VALUES (?, ?, ?, ?, ?, ?)',
    [UretimAlani_m2, MevcutKapasite_Ton, Maliyet_USD, KaliteSkoru, RiskSkoru, AlanAdi]
  );

  return result.insertId;
}

async function updateById(id, payload) {
  const {
    UretimAlani_m2,
    MevcutKapasite_Ton,
    Maliyet_USD,
    KaliteSkoru,
    RiskSkoru,
    AlanAdi
  } = payload;

  const [result] = await pool.execute(
    `UPDATE uretim_alanlari
     SET
       UretimAlani_m2 = COALESCE(?, UretimAlani_m2),
       MevcutKapasite_Ton = COALESCE(?, MevcutKapasite_Ton),
       Maliyet_USD = COALESCE(?, Maliyet_USD),
       KaliteSkoru = COALESCE(?, KaliteSkoru),
       RiskSkoru = COALESCE(?, RiskSkoru),
       AlanAdi = COALESCE(?, AlanAdi)
     WHERE UretimAlaniID = ?`,
    [
      UretimAlani_m2 ?? null,
      MevcutKapasite_Ton ?? null,
      Maliyet_USD ?? null,
      KaliteSkoru ?? null,
      RiskSkoru ?? null,
      AlanAdi ?? null,
      id
    ]
  );

  return result.affectedRows;
}

async function deleteById(id) {
  const [result] = await pool.execute('DELETE FROM uretim_alanlari WHERE UretimAlaniID = ?', [id]);
  return result.affectedRows;
}

module.exports = {
  listAll,
  getById,
  create,
  updateById,
  deleteById
};
