const TedarikciSozlesmeModel = require('../models/tedarikciSozlesme.model');
const UretimAlaniModel = require('../models/uretimAlani.model');

function toNumberOrNull(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : NaN;
}

function normalizeDate(value) {
  if (value === undefined) return undefined;
  if (!value) return null;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return NaN;

  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeCreatePayload(body) {
  const sozlesmeTarihi = normalizeDate(body.SozlesmeTarihi);
  if (!sozlesmeTarihi || Number.isNaN(sozlesmeTarihi)) {
    const error = new Error('SozlesmeTarihi alani zorunludur ve gecerli bir tarih olmalidir');
    error.statusCode = 400;
    throw error;
  }

  const payload = {
    UretimAlaniID: toNumberOrNull(body.UretimAlaniID),
    SozlesmeTarihi: sozlesmeTarihi,
    BirimFiyat_USD: toNumberOrNull(body.BirimFiyat_USD),
    AvansMaliyeti_Faiz: toNumberOrNull(body.AvansMaliyeti_Faiz),
    SozlesmeTuru: body.SozlesmeTuru ?? null
  };

  for (const [key, val] of Object.entries(payload)) {
    if (Number.isNaN(val)) {
      const error = new Error(`${key} gecersiz`);
      error.statusCode = 400;
      throw error;
    }
  }

  return payload;
}

function normalizeUpdatePayload(body) {
  const payload = {
    UretimAlaniID: toNumberOrNull(body.UretimAlaniID),
    SozlesmeTarihi: normalizeDate(body.SozlesmeTarihi),
    BirimFiyat_USD: toNumberOrNull(body.BirimFiyat_USD),
    AvansMaliyeti_Faiz: toNumberOrNull(body.AvansMaliyeti_Faiz),
    SozlesmeTuru: body.SozlesmeTuru
  };

  for (const [key, val] of Object.entries(payload)) {
    if (Number.isNaN(val)) {
      const error = new Error(`${key} gecersiz`);
      error.statusCode = 400;
      throw error;
    }
  }

  return payload;
}

async function listAll() {
  return TedarikciSozlesmeModel.listAll();
}

async function getById(id) {
  const row = await TedarikciSozlesmeModel.getById(id);
  if (!row) {
    const error = new Error('Sozlesme bulunamadi');
    error.statusCode = 404;
    throw error;
  }
  return row;
}

async function create(body) {
  const talepHacimTonRaw = body?.TalepHacim_Ton ?? body?.tahminiHacim_Ton;
  const talepHacimTon = talepHacimTonRaw === undefined || talepHacimTonRaw === null || talepHacimTonRaw === ''
    ? null
    : Number(talepHacimTonRaw);

  if (talepHacimTon !== null && (!Number.isFinite(talepHacimTon) || talepHacimTon <= 0)) {
    const error = new Error('TalepHacim_Ton sayisal olmali ve 0dan buyuk olmali');
    error.statusCode = 400;
    throw error;
  }

  const payload = normalizeCreatePayload(body);

  if (talepHacimTon !== null && payload.UretimAlaniID) {
    const uretimAlani = await UretimAlaniModel.getById(payload.UretimAlaniID);
    if (!uretimAlani) {
      const error = new Error('Uretim alani bulunamadi');
      error.statusCode = 400;
      throw error;
    }

    const kapasite = Number(uretimAlani.MevcutKapasite_Ton);
    if (!Number.isFinite(kapasite) || talepHacimTon > kapasite) {
      const error = new Error('Kapasite yetersiz: sozlesme olusturulamaz');
      error.statusCode = 400;
      throw error;
    }
  }

  const id = await TedarikciSozlesmeModel.create(payload);
  return getById(id);
}

async function updateById(id, body) {
  const payload = normalizeUpdatePayload(body);
  const affected = await TedarikciSozlesmeModel.updateById(id, payload);
  if (!affected) {
    const error = new Error('Sozlesme bulunamadi');
    error.statusCode = 404;
    throw error;
  }
  return getById(id);
}

async function deleteById(id) {
  const existing = await getById(id);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const contractDate = new Date(existing.SozlesmeTarihi);
  contractDate.setHours(0, 0, 0, 0);

  if (contractDate < today) {
    const error = new Error('Gecmis tarihli sozlesme silinemez');
    error.statusCode = 400;
    throw error;
  }

  const affected = await TedarikciSozlesmeModel.deleteById(id);
  if (!affected) {
    const error = new Error('Sozlesme bulunamadi');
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
