import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateEventInput, MESSAGES } from '../../src/events/validation.js';
import { availableSeats } from '../../src/events/seats.js';

const now = new Date('2026-11-28T12:00:00-03:00');
const ok = { name: 'Jazz', venue: 'Porão', startsAt: '2026-12-05T21:00', capacity: '2', price: '100,00' };

test('valid input is normalized (R01)', () => {
  const r = validateEventInput(ok, now);
  assert.deepEqual(r.errors, []);
  assert.equal(r.values.capacity, 2);
  assert.equal(r.values.priceCents, 10000);
  assert.equal(r.values.startsAt.toISOString(), '2026-12-06T00:00:00.000Z');
});

test('each R01 rule rejects', () => {
  const cases = [
    [{ name: '' }, MESSAGES.name],
    [{ venue: '  ' }, MESSAGES.venue],
    [{ startsAt: '2026-11-27T20:00' }, MESSAGES.startsAtPast],
    [{ startsAt: '2026-11-28T12:00' }, MESSAGES.startsAtPast],
    [{ startsAt: 'ontem' }, MESSAGES.startsAtInvalid],
    [{ capacity: '0' }, MESSAGES.capacity],
    [{ capacity: '1.5' }, MESSAGES.capacity],
    [{ capacity: '-3' }, MESSAGES.capacity],
    [{ capacity: 'abc' }, MESSAGES.capacity],
    [{ price: '0' }, MESSAGES.price],
    [{ price: '0,00' }, MESSAGES.price],
    [{ price: '-10' }, MESSAGES.price],
    [{ price: 'grátis' }, MESSAGES.price],
  ];
  for (const [patch, msg] of cases) {
    const r = validateEventInput({ ...ok, ...patch }, now);
    assert.ok(r.errors.includes(msg), `${JSON.stringify(patch)} -> ${r.errors}`);
  }
});

test('available seats (R05)', () => {
  assert.equal(availableSeats({ status: 'published', capacity: 5 }, { occupied: 2 }), 3);
  assert.equal(availableSeats({ status: 'published', capacity: 2 }, { occupied: 2 }), 0);
  assert.equal(availableSeats({ status: 'cancelled', capacity: 5 }, { occupied: 0 }), 0);
});
