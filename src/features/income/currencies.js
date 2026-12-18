export const INCOME_CURRENCIES = ["PKR", "AUD", "USD"];
export const INCOME_CURRENCY_DEFAULT = "PKR";

export function normalizeIncomeCurrency(value) {
  const code = String(value || INCOME_CURRENCY_DEFAULT)
    .trim()
    .toUpperCase();
  return INCOME_CURRENCIES.includes(code) ? code : INCOME_CURRENCY_DEFAULT;
}