import { EMAIL_RE } from '../sales/service.js';
import { isValidCardNumber } from '../sales/gateway.js';

/**
 * Partner purchase body (brief contract): a JSON object with a well-formed string
 * `buyerEmail` and a `cardNumber` string of exactly 16 digits. Returns true when valid.
 */
export function validatePurchaseBody(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return false;
  const { buyerEmail, cardNumber } = body;
  if (typeof buyerEmail !== 'string' || buyerEmail.length > 254 || !EMAIL_RE.test(buyerEmail.trim())) return false;
  return isValidCardNumber(cardNumber);
}
