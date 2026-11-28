// The product uses a fixed offset of -03:00 (America/Sao_Paulo has no DST since 2019).
export const OFFSET = '-03:00';
const OFFSET_MS = -3 * 60 * 60 * 1000;

/** "2026-12-05T21:00" (datetime-local, read at -03:00) -> Date, or null when malformed. */
export function parseLocalDateTime(value) {
  if (typeof value !== 'string') return null;
  const m = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s = '00'] = m;
  const date = new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}${OFFSET}`);
  if (Number.isNaN(date.getTime())) return null;
  // Reject impossible dates such as 2026-02-31 (Date would roll them over).
  const parts = shifted(date);
  if (parts.getUTCFullYear() !== Number(y) || parts.getUTCMonth() + 1 !== Number(mo) || parts.getUTCDate() !== Number(d)) {
    return null;
  }
  return date;
}

function shifted(date) {
  return new Date(new Date(date).getTime() + OFFSET_MS);
}

const pad = (n) => String(n).padStart(2, '0');

/** Date -> "2026-12-05T21:00:00-03:00" (partner API format). */
export function toApiDateTime(date) {
  const p = shifted(date);
  return `${p.getUTCFullYear()}-${pad(p.getUTCMonth() + 1)}-${pad(p.getUTCDate())}T${pad(p.getUTCHours())}:${pad(p.getUTCMinutes())}:${pad(p.getUTCSeconds())}${OFFSET}`;
}

/** Date -> "2026-12-05T21:00" (value for a datetime-local input). */
export function toInputValue(date) {
  return toApiDateTime(date).slice(0, 16);
}

/** Date -> "05/12/2026 21:00". */
export function formatDisplay(date) {
  const p = shifted(date);
  return `${pad(p.getUTCDate())}/${pad(p.getUTCMonth() + 1)}/${p.getUTCFullYear()} ${pad(p.getUTCHours())}:${pad(p.getUTCMinutes())}`;
}
