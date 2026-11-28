import { parseReais } from '../lib/money.js';
import { parseLocalDateTime } from '../lib/time.js';

export const MESSAGES = {
  name: 'Informe o nome do evento',
  venue: 'Informe o local do evento',
  startsAtInvalid: 'Data e hora inválidas',
  startsAtPast: 'A data de início precisa estar no futuro',
  capacity: 'A lotação deve ser um número inteiro maior ou igual a 1',
  price: 'O preço deve ser maior que zero',
};

/**
 * R01: name, start date/time in the future (create AND edit), venue,
 * integer capacity >= 1, price in reais > 0.
 * Returns { values, errors } where values are normalized for persistence.
 */
export function validateEventInput(body, now = new Date()) {
  const errors = [];
  const name = String(body?.name ?? '').trim();
  const venue = String(body?.venue ?? '').trim();
  const startsAtRaw = String(body?.startsAt ?? '').trim();
  const capacityRaw = String(body?.capacity ?? '').trim();
  const priceRaw = String(body?.price ?? '').trim();

  if (!name || name.length > 120) errors.push(MESSAGES.name);
  if (!venue || venue.length > 200) errors.push(MESSAGES.venue);

  const startsAt = parseLocalDateTime(startsAtRaw);
  if (!startsAt) errors.push(MESSAGES.startsAtInvalid);
  else if (startsAt.getTime() <= now.getTime()) errors.push(MESSAGES.startsAtPast);

  let capacity = null;
  if (/^\d{1,9}$/.test(capacityRaw) && Number(capacityRaw) >= 1) capacity = Number(capacityRaw);
  else errors.push(MESSAGES.capacity);

  const priceCents = parseReais(priceRaw);
  if (priceCents === null || priceCents <= 0 || priceCents > 100_000_000) errors.push(MESSAGES.price);

  return {
    errors,
    values: { name, venue, startsAt, capacity, priceCents },
    raw: { name, venue, startsAt: startsAtRaw, capacity: capacityRaw, price: priceRaw },
  };
}
