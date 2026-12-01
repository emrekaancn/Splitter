// Desteklenen para birimleri — Backend/Services/Currencies.cs ile aynı tutulmalı.
// Grup oluşturulurken seçilir; gruptaki tüm tutarlar bu birimdedir.
export const DEFAULT_CURRENCY = 'TRY';

export const CURRENCIES = [
  { code: 'TRY', label: 'Türk Lirası', symbol: '₺' },
  { code: 'EUR', label: 'Euro', symbol: '€' },
  { code: 'USD', label: 'Amerikan Doları', symbol: '$' },
  { code: 'GBP', label: 'İngiliz Sterlini', symbol: '£' },
  { code: 'AUD', label: 'Avustralya Doları', symbol: 'A$' },
  { code: 'BRL', label: 'Brezilya Reali', symbol: 'R$' },
  { code: 'CAD', label: 'Kanada Doları', symbol: 'C$' },
  { code: 'CHF', label: 'İsviçre Frangı', symbol: 'CHF' },
  { code: 'CNY', label: 'Çin Yuanı', symbol: '¥' },
  { code: 'HKD', label: 'Hong Kong Doları', symbol: 'HK$' },
  { code: 'INR', label: 'Hindistan Rupisi', symbol: '₹' },
  { code: 'JPY', label: 'Japon Yeni', symbol: '¥' },
  { code: 'KRW', label: 'Güney Kore Wonu', symbol: '₩' },
  { code: 'MXN', label: 'Meksika Pesosu', symbol: 'MX$' },
  { code: 'NOK', label: 'Norveç Kronu', symbol: 'kr' },
  { code: 'NZD', label: 'Yeni Zelanda Doları', symbol: 'NZ$' },
  { code: 'PLN', label: 'Polonya Zlotisi', symbol: 'zł' },
  { code: 'SAR', label: 'Suudi Arabistan Riyali', symbol: 'SAR' },
  { code: 'SEK', label: 'İsveç Kronu', symbol: 'kr' },
  { code: 'SGD', label: 'Singapur Doları', symbol: 'S$' },
];

export function getCurrency(code) {
  return CURRENCIES.find(currency => currency.code === code)
    || CURRENCIES.find(currency => currency.code === DEFAULT_CURRENCY);
}
