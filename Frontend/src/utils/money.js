import { getCurrency } from '../constants/currencies';

/**
 * Tutarı tr-TR biçiminde gösterir: formatMoney(1234.5) → "1.234,50 ₺".
 * Intl'e bağlı değil (Hermes'te yerel ayar desteği cihaza göre değişiyor).
 *
 * @param {number|string} amount
 * @param {string} [currencyCode='TRY']
 * @param {object} [options]
 * @param {boolean} [options.signed=false]  pozitifte "+" göster
 */
export function formatMoney(amount, currencyCode = 'TRY', { signed = false } = {}) {
  const value = Number(amount) || 0;
  const cents = Math.round(Math.abs(value) * 100);
  const integerPart = Math.floor(cents / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const decimalPart = String(cents % 100).padStart(2, '0');

  const sign = value < 0 && cents > 0 ? '-' : (signed && cents > 0 ? '+' : '');
  const symbol = getCurrency(currencyCode).symbol;

  return `${sign}${integerPart},${decimalPart} ${symbol}`;
}

/**
 * Kullanıcının girdiği tutarı sayıya çevirir. "1.234,56", "1234,56" ve "1234.56" kabul edilir.
 * Geçersizse NaN döner.
 */
export function parseAmount(text) {
  if (text === null || text === undefined) return NaN;
  let normalized = String(text).trim().replace(/\s/g, '');
  if (!normalized) return NaN;

  if (normalized.includes(',')) {
    // Virgül ondalık ayırıcı; noktalar binlik ayırıcı
    normalized = normalized.replace(/\./g, '').replace(',', '.');
  }

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return NaN;
  return Number(normalized);
}

/** Sayıyı düzenleme alanına yazmak için: 1234.5 → "1234,50" */
export function toAmountInput(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value)) return '';
  return value.toFixed(2).replace('.', ',');
}
