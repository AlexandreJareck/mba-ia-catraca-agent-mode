import { randomInt } from 'node:crypto';

export const CARD_RE = /^\d{16}$/;

export function isValidCardNumber(cardNumber) {
  return typeof cardNumber === 'string' && CARD_RE.test(cardNumber);
}

/**
 * Simulated payment gateway (default mode, brief table):
 *   0001 approved, fast | 0002 declined, fast | 0003 approved, slow | 0004 declined, slow
 *   any other ending: declined, fast
 * fast = 2–5 s, slow = 30–40 s by default (windows come from config.gateway).
 * The gateway "answers later": the caller persists { outcome, delayMs } and the worker delivers it.
 */
export function simulateGateway(cardNumber, gatewayConfig) {
  const ending = String(cardNumber).slice(-4);
  let outcome = 'declined';
  let speed = 'fast';
  if (ending === '0001') outcome = 'approved';
  else if (ending === '0003') {
    outcome = 'approved';
    speed = 'slow';
  } else if (ending === '0004') speed = 'slow';
  const [min, max] = speed === 'fast'
    ? [gatewayConfig.fastMinMs, gatewayConfig.fastMaxMs]
    : [gatewayConfig.slowMinMs, gatewayConfig.slowMaxMs];
  const delayMs = max > min ? min + randomInt(max - min + 1) : min;
  return { outcome, delayMs, speed };
}
