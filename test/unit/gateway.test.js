import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulateGateway, isValidCardNumber } from '../../src/sales/gateway.js';
import { loadConfig } from '../../src/config.js';

// Default-mode windows must stay inside the brief (2–5 s fast, 30–40 s slow).
const defaults = {
  fastMinMs: 2000, fastMaxMs: 4300, slowMinMs: 30500, slowMaxMs: 39500, pollMs: 200,
};

test('default config windows are inside the brief windows', () => {
  const saved = { ...process.env };
  for (const k of Object.keys(process.env)) if (k.startsWith('GATEWAY_')) delete process.env[k];
  try {
    const g = loadConfig().gateway;
    assert.deepEqual(g, defaults);
    assert.ok(g.fastMinMs >= 2000 && g.fastMaxMs + g.pollMs <= 5000);
    assert.ok(g.slowMinMs >= 30000 && g.slowMaxMs + g.pollMs <= 40000);
  } finally {
    Object.assign(process.env, saved);
  }
});

test('outcome and speed by card ending (brief table)', () => {
  const cases = [
    ['4000000000000001', 'approved', 'fast'],
    ['4000000000000002', 'declined', 'fast'],
    ['4000000000000003', 'approved', 'slow'],
    ['4000000000000004', 'declined', 'slow'],
    ['4000000000000005', 'declined', 'fast'],
    ['4000000000009999', 'declined', 'fast'],
    ['1234567812340001', 'approved', 'fast'],
  ];
  for (const [card, outcome, speed] of cases) {
    for (let i = 0; i < 50; i++) {
      const r = simulateGateway(card, defaults);
      assert.equal(r.outcome, outcome, card);
      assert.equal(r.speed, speed, card);
      if (speed === 'fast') assert.ok(r.delayMs >= 2000 && r.delayMs <= 4300, `${r.delayMs}`);
      else assert.ok(r.delayMs >= 30500 && r.delayMs <= 39500, `${r.delayMs}`);
    }
  }
});

test('card number must be a string of exactly 16 digits', () => {
  assert.ok(isValidCardNumber('4000000000000001'));
  for (const bad of ['123', '40000000000000011', '4000-0000-0000-0001', ' 4000000000000001', 4000000000000001, null, undefined, '400000000000000a']) {
    assert.ok(!isValidCardNumber(bad), String(bad));
  }
});
