const UretimAlaniModel = require('../models/uretimAlani.model');

function toNumberOrNull(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : NaN;
}

function normalizeCreatePayload(body) {
  const mevcutKapasite = toNumberOrNull(body.MevcutKapasite_Ton);
  if (!Number.isFinite(mevcutKapasite) || mevcutKapasite <= 0) {
    const error = new Error('MevcutKapasite_Ton alani zorunludur ve 0dan buyuk olmalidir');
    error.statusCode = 400;
    throw error;
  }

  const kaliteSkoru = body.KaliteSkoru === undefined ? 5.0 : toNumberOrNull(body.KaliteSkoru);
  const riskSkoru = body.RiskSkoru === undefined ? 5.0 : toNumberOrNull(body.RiskSkoru);

  const payload = {
    UretimAlani_m2: toNumberOrNull(body.UretimAlani_m2),
    MevcutKapasite_Ton: mevcutKapasite,
    Maliyet_USD: toNumberOrNull(body.Maliyet_USD),
    KaliteSkoru: kaliteSkoru,
    RiskSkoru: riskSkoru,
    AlanAdi: body.AlanAdi ?? null
  };

  for (const [key, val] of Object.entries(payload)) {
    if (Number.isNaN(val)) {
      const error = new Error(`${key} sayisal olmalidir`);
      error.statusCode = 400;
      throw error;
    }
  }

  return payload;
}

function normalizeUpdatePayload(body) {
  const payload = {
    UretimAlani_m2: toNumberOrNull(body.UretimAlani_m2),
    MevcutKapasite_Ton: toNumberOrNull(body.MevcutKapasite_Ton),
    Maliyet_USD: toNumberOrNull(body.Maliyet_USD),
    KaliteSkoru: toNumberOrNull(body.KaliteSkoru),
    RiskSkoru: toNumberOrNull(body.RiskSkoru),
    AlanAdi: body.AlanAdi
  };

  for (const [key, val] of Object.entries(payload)) {
    if (Number.isNaN(val)) {
      const error = new Error(`${key} sayisal olmalidir`);
      error.statusCode = 400;
      throw error;
    }
  }

  return payload;
}

async function listAll() {
  return UretimAlaniModel.listAll();
}

async function getById(id) {
  const row = await UretimAlaniModel.getById(id);
  if (!row) {
    const error = new Error('Uretim alani bulunamadi');
    error.statusCode = 404;
    throw error;
  }
  return row;
}

async function create(body) {
  const payload = normalizeCreatePayload(body);
  const id = await UretimAlaniModel.create(payload);
  return getById(id);
}

async function updateById(id, body) {
  const payload = normalizeUpdatePayload(body);
  const affected = await UretimAlaniModel.updateById(id, payload);
  if (!affected) {
    const error = new Error('Uretim alani bulunamadi');
    error.statusCode = 404;
    throw error;
  }
  return getById(id);
}

async function deleteById(id) {
  const affected = await UretimAlaniModel.deleteById(id);
  if (!affected) {
    const error = new Error('Uretim alani bulunamadi');
    error.statusCode = 404;
    throw error;
  }
  return true;
}

module.exports = {
  listAll,
  getById,
  create,
  updateById,
  deleteById
};
