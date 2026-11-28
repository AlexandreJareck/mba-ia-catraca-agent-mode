import { randomBytes, randomInt } from 'node:crypto';

const ID_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';
// Ticket codes avoid ambiguous characters and never contain "Z", so a code such as
// "ZZZZZZZZ" (used by the evaluator as an invalid code) can never exist.
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXY23456789';
export const CODE_LENGTH = 8;

/** String id with a readable prefix, e.g. newId('evt') -> "evt_k3m9q2x7a8bc". */
export function newId(prefix) {
  const bytes = randomBytes(12);
  let out = '';
  for (const b of bytes) out += ID_ALPHABET[b % ID_ALPHABET.length];
  return `${prefix}_${out}`;
}

/** 8-character ticket code; uniqueness is enforced by the database (UNIQUE) with retry. */
export function newTicketCode() {
  let out = '';
  for (let i = 0; i < CODE_LENGTH; i++) out += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return out;
}
