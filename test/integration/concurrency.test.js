// R07 proof: occupied seats never exceed capacity under concurrent purchases.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, SEED, localDateTime, uniqueEmail } from '../helpers.js';
import { purchaseTicket } from '../../src/sales/service.js';
import { seatCounts } from '../../src/events/seats.js';

let t;
let a;
before(async () => {
  t = await startTestApp();
  a = t.client();
  await a.login(SEED.organizerA);
});
after(async () => {
  await t.close();
});

const form = (patch = {}) => ({ name: 'Carga', venue: 'Bar', startsAt: localDateTime(30), capacity: '5', price: '10,00', ...patch });

async function publishedEvent(capacity = '5') {
  const r = await a.post('/organizer/events', { form: form({ capacity }) });
  const id = r.location.split('/').pop();
  await a.post(`/organizer/events/${id}/publish`);
  return id;
}

async function participants(n) {
  return Promise.all(
    Array.from({ length: n }, async () => {
      const c = t.client();
      await c.post('/register', { form: { name: 'P', email: uniqueEmail('conc'), password: 'segredo1' } });
      return c;
    }),
  );
}

test('10 rounds x 30 concurrent storefront purchases on capacity 5 accept exactly 5', async () => {
  const buyers = await participants(30);
  for (let round = 0; round < 10; round++) {
    const id = await publishedEvent('5');
    const results = await Promise.all(buyers.map((c) => c.post(`/events/${id}/purchase`, { form: { cardNumber: '4000000000000001' } })));
    const codes = results.map((r) => r.status);
    assert.equal(codes.filter((s) => s === 303).length, 5, `round ${round}: ${codes}`);
    assert.equal(codes.filter((s) => s === 409).length, 25, `round ${round}: ${codes}`);
    const counts = await seatCounts(t.pool, id);
    assert.equal(counts.occupied, 5);
  }
});

test('mixed storefront + partner-channel purchases share capacity', async () => {
  const buyers = await participants(15);
  for (let round = 0; round < 5; round++) {
    const id = await publishedEvent('5');
    const web = buyers.map((c) => c.post(`/events/${id}/purchase`, { form: { cardNumber: '4000000000000001' } }).then((r) => r.status === 303));
    const api = Array.from({ length: 15 }, (_, i) =>
      purchaseTicket(t.pool, t.config, { eventId: id, channel: 'partner', buyerEmail: `api${i}@example.com`, cardNumber: '4000000000000001' }).then((r) => Boolean(r.ticket)),
    );
    const ok = (await Promise.all([...web, ...api])).filter(Boolean).length;
    assert.equal(ok, 5);
    assert.equal((await seatCounts(t.pool, id)).occupied, 5);
  }
});

test('purchases racing capacity edits never exceed capacity', async () => {
  for (let round = 0; round < 5; round++) {
    const id = await publishedEvent('5');
    const api = Array.from({ length: 30 }, (_, i) =>
      purchaseTicket(t.pool, t.config, { eventId: id, channel: 'partner', buyerEmail: `race${i}@example.com`, cardNumber: '4000000000000003' }),
    );
    const edits = ['2', '8', '3', '6', '1', '7'].map((cap) => a.post(`/organizer/events/${id}`, { form: form({ capacity: cap }) }));
    const results = await Promise.all([...api, ...edits]);
    const accepted = results.slice(0, 30).filter((r) => r.ticket).length;
    const { rows } = await t.pool.query('SELECT capacity FROM events WHERE id = $1', [id]);
    const counts = await seatCounts(t.pool, id);
    assert.equal(counts.occupied, accepted);
    assert.ok(counts.occupied <= rows[0].capacity, `occupied ${counts.occupied} > capacity ${rows[0].capacity}`);
  }
});
