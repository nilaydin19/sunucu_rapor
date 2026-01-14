const { XMLParser } = require('fast-xml-parser');

const KurModel = require('../models/kur.model');

function getFetch() {
  if (typeof fetch === 'function') return fetch;
  try {    return require('node-fetch');
  } catch (error) {
    return null;
  }
}

async function fetchWithTimeout(url, { timeoutMs = 8000, headers } = {}) {
  const fetchFn = getFetch();
  if (!fetchFn) return null;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetchFn(url, {
      signal: controller.signal,
      headers
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchAlternativeUsdTry() {
  try {
    const response = await fetchWithTimeout('https://api.exchangerate-api.com/v4/latest/USD', {
      timeoutMs: 5000
    });

    if (!response) {
      return null;
    }

    if (!response.ok) {
      throw new Error(`API hatasi: ${response.status}`);
    }

    const data = await response.json();
    const tryRate = data.rates?.TRY;

    if (!tryRate || isNaN(parseFloat(tryRate))) {
      throw new Error('TRY kuru bulunamadi');
    }

    return {
      kur: parseFloat(tryRate),
      tarih: new Date(),
      kaynak: 'exchangerate-api'
    };
  } catch (error) {
    return null;
  }
}

async function fetchTcmbUsdTry() {
  try {
    const response = await fetchWithTimeout('https://www.tcmb.gov.tr/kurlar/today.xml', {
      timeoutMs: 10000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });

    if (!response) {
      return null;
    }

    if (!response.ok) {
      throw new Error(`TCMB API hatasi: ${response.status} ${response.statusText}`);
    }

    const xmlText = await response.text();
    if (!xmlText || xmlText.trim().length === 0) {
      throw new Error('TCMB API bos yanit dondu');
    }

    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      parseAttributeValue: true,
      trimValues: true
    });

    const result = parser.parse(xmlText);

    const tarihDate = result.Tarih_Date;
    if (!tarihDate) {
      throw new Error('TCMB XML yapisi: Tarih_Date bulunamadi');
    }

    if (!tarihDate.Currency) {
      throw new Error('TCMB XML yapisi: Currency bulunamadi');
    }

    const currencies = Array.isArray(tarihDate.Currency)
      ? tarihDate.Currency
      : [tarihDate.Currency];

    const usdCurrency = currencies.find(c => {
      const kod = c['@_Kod'] || c['@_CurrencyCode'] || c['Kod'];
      return kod === 'USD' || kod === 'US Dollar';
    });

    if (!usdCurrency) {
      throw new Error('USD kuru bulunamadi - Currency listesinde yok');
    }

    const kurDegeri = usdCurrency.ForexBuying || usdCurrency.BanknoteBuying || usdCurrency['ForexBuying'];

    if (!kurDegeri || isNaN(parseFloat(kurDegeri))) {
      throw new Error(`USD kuru gecersiz: ${kurDegeri}`);
    }

    const kur = parseFloat(kurDegeri);
    const tarihStr = tarihDate['@_Date'] || tarihDate['@_Tarih'] || new Date().toISOString().split('T')[0];
    const tarih = new Date(tarihStr);

    if (isNaN(kur) || kur <= 0) {
      throw new Error(`USD kuru gecersiz deger: ${kur}`);
    }

    return {
      kur: kur,
      tarih: tarih,
      kaynak: 'tcmb'
    };
  } catch (error) {
    return null;
  }
}

async function getLiveUsdTryWithFallback() {
  let canliKur = await fetchAlternativeUsdTry();

  if (!canliKur || !canliKur.kur || canliKur.kur <= 0) {
    canliKur = await fetchTcmbUsdTry();
  }

  return canliKur;
}

async function persistDailyRateIfPossible(canliKur) {
  const bugun = new Date();
  bugun.setHours(0, 0, 0, 0);

  const existing = await KurModel.getTodayRecord(bugun);

  if (!existing || existing.length === 0) {
    await KurModel.insertTodayRate(canliKur.kur, canliKur.tarih);
  } else {
    await KurModel.updateTodayRate(canliKur.kur, bugun);
  }
}

async function getLatestDbUsdTryOrNull() {
  const rows = await KurModel.getLatestRate();
  return rows && rows.length > 0 ? rows[0] : null;
}

async function getLatestDbUsdTryValueOrDefault(defaultValue = 35.0) {
  const rows = await KurModel.getLatestDolarKuruOnly();
  if (!rows || rows.length === 0) return defaultValue;

  const value = parseFloat(rows[0]?.DolarKuru);
  return isNaN(value) || value <= 0 ? defaultValue : value;
}

module.exports = {
  getLiveUsdTryWithFallback,
  persistDailyRateIfPossible,
  getLatestDbUsdTryOrNull,
  getLatestDbUsdTryValueOrDefault
};
