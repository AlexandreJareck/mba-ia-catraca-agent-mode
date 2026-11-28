/**
 * Parses a price typed in reais into integer cents.
 * Accepts "100", "100,00", "100.00", "1.500,00", "R$ 100,00". Returns null when invalid.
 */
export function parseReais(input) {
  if (input === undefined || input === null) return null;
  let s = String(input).trim().replace(/^R\$\s*/i, '').replace(/\s+/g, '');
  if (s === '') return null;
  if (s.includes(',')) {
    // Brazilian format: "." thousands separator, "," decimal separator.
    s = s.replace(/\./g, '').replace(',', '.');
  }
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [int, frac = ''] = s.split('.');
  const cents = Number(int) * 100 + Number((frac + '00').slice(0, 2));
  return Number.isSafeInteger(cents) ? cents : null;
}

/** 35000 -> "R$ 350,00"; 150000 -> "R$ 1.500,00". */
export function formatBRL(cents) {
  const value = Number(cents) || 0;
  const negative = value < 0;
  const abs = Math.abs(value);
  const int = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const frac = String(abs % 100).padStart(2, '0');
  return `${negative ? '-' : ''}R$ ${int},${frac}`;
}

/** 15000 -> "150,00" (value for an input field). */
export function centsToInput(cents) {
  return formatBRL(cents).replace('R$ ', '');
}
