import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, SEED, localDateTime, uniqueEmail, waitFor } from '../helpers.js';
import { purchaseTicket } from '../../src/sales/service.js';
import { checkIn } from '../../src/checkin/service.js';

let t;
let a;
let b;
before(async () => {
  t = await startTestApp();
  a = t.client();
  await a.login(SEED.organizerA);
  b = t.client();
  await b.login(SEED.organizerB);
});
after(async () => {
  await t.close();
});

const form = (patch = {}) => ({ name: 'Show', venue: 'Bar', startsAt: localDateTime(30), capacity: '3', price: '100,00', ...patch });

async function newEvent(patch) {
  const r = await a.post('/organizer/events', { form: form(patch) });
  const id = r.location.split('/').pop();
  assert.equal((await a.post(`/organizer/events/${id}/publish`)).status, 303);
  return id;
}

const statusOf = async (id) => (await t.pool.query('SELECT status FROM tickets WHERE id = $1', [id])).rows[0].status;

/** Buys through F04's single purchase path. `hold` keeps the ticket pending (gateway answer pushed 1 h ahead). */
async function buy(eventId, { card = '4000000000000001', channel = 'storefront', hold = false } = {}) {
  const r = await purchaseTicket(t.pool, t.config, { eventId, channel, buyerEmail: uniqueEmail('dash'), cardNumber: card });
  assert.ok(r.ticket, `purchase failed: ${r.error}`);
  if (hold) await t.pool.query("UPDATE gateway_charges SET respond_at = now() + interval '1 hour' WHERE ticket_id = $1", [r.ticket.id]);
  return r.ticket;
}
const settle = (ticket, status) => waitFor(async () => (await statusOf(ticket.id)) === status);

async function metrics(client, id) {
  const r = await client.get(`/organizer/events/${id}`);
  assert.equal(r.status, 200);
  const out = {};
  for (const [, key, value] of r.text.matchAll(/<dd data-metric="([a-z]+)">([^<]*)<\/dd>/g)) out[key] = value;
  return out;
}

test('Painel section with the six metrics on an empty event (R04, R12)', async () => {
  const id = await newEvent();
  const r = await a.get(`/organizer/events/${id}`);
  assert.match(r.text, /Painel/);
  assert.match(r.text, /<dl id="dashboard">/);
  for (const label of ['Confirmados', 'Pendentes', 'Check-ins', 'Vagas disponíveis', 'Receita', 'Estornados']) {
    assert.match(r.text, new RegExp(`<dt>${label}</dt>`));
  }
  assert.ok(r.text.indexOf('id="section-dashboard"') < r.text.indexOf('id="section-checkin"'));
  assert.deepEqual(await metrics(a, id), { confirmed: '0', pending: '0', checkins: '0', available: '3', revenue: 'R$ 0,00', refunded: '0' });
});

test('figures follow ticket states; declined frees its seat (R05, R12, XF-09)', async () => {
  const id = await newEvent();
  const ok = await buy(id);
  await settle(ok, 'confirmed');
  assert.equal((await checkIn(t.pool, id, ok.code)).result, 'ok');
  const pending = await buy(id, { card: '4000000000000004', hold: true });
  assert.deepEqual(await metrics(a, id), { confirmed: '1', pending: '1', checkins: '1', available: '1', revenue: 'R$ 100,00', refunded: '0' });
  await t.pool.query('UPDATE gateway_charges SET respond_at = now() WHERE ticket_id = $1', [pending.id]);
  await settle(pending, 'declined');
  assert.deepEqual(await metrics(a, id), { confirmed: '1', pending: '0', checkins: '1', available: '2', revenue: 'R$ 100,00', refunded: '0' });
});

test('revenue uses each purchase price after a price change (R03, R12, XF-09)', async () => {
  const id = await newEvent();
  const t1 = await buy(id);
  const t2 = await buy(id);
  const edit = await a.post(`/organizer/events/${id}`, { form: form({ price: '150,00' }) });
  assert.equal(edit.status, 303);
  const t3 = await buy(id);
  for (const tk of [t1, t2, t3]) await settle(tk, 'confirmed');
  const m = await metrics(a, id);
  assert.equal(m.confirmed, '3');
  assert.equal(m.available, '0');
  assert.equal(m.revenue, 'R$ 350,00');
});

test('refunded counted apart, not in confirmed/check-ins/revenue; cancelled event has 0 seats (R12)', async () => {
  const id = await newEvent();
  const tk = await buy(id);
  await settle(tk, 'confirmed');
  await checkIn(t.pool, id, tk.code);
  const p = await buy(id, { card: '4000000000000004', hold: true });
  // Cancellation (F07) is built in parallel: simulate its effect in the database.
  await t.pool.query("UPDATE events SET status = 'cancelled' WHERE id = $1", [id]);
  await t.pool.query("UPDATE tickets SET status = 'refunded' WHERE id = $1", [tk.id]);
  await t.pool.query("UPDATE tickets SET status = 'cancelled' WHERE id = $1", [p.id]);
  assert.deepEqual(await metrics(a, id), { confirmed: '0', pending: '0', checkins: '0', available: '0', revenue: 'R$ 0,00', refunded: '1' });
});

test('dashboard counts storefront and partner tickets', async () => {
  const id = await newEvent({ capacity: '5' });
  const s = await buy(id, { channel: 'storefront' });
  const p1 = await buy(id, { channel: 'partner' });
  const p2 = await buy(id, { channel: 'partner', card: '4000000000000004', hold: true });
  assert.equal(p2.channel, 'partner');
  // One more storefront purchase over HTTP.
  const c = t.client();
  await c.post('/register', { form: { name: 'Comprador', email: uniqueEmail('dash'), password: 'segredo1' } });
  assert.equal((await c.post(`/events/${id}/purchase`, { form: { cardNumber: '4000000000000001' } })).status, 303);
  await settle(s, 'confirmed');
  await settle(p1, 'confirmed');
  assert.equal((await checkIn(t.pool, id, p1.code)).result, 'ok');
  await waitFor(async () => (await metrics(a, id)).confirmed === '3');
  assert.deepEqual(await metrics(a, id), { confirmed: '3', pending: '1', checkins: '1', available: '1', revenue: 'R$ 300,00', refunded: '0' });
});

test('another organizer sees no metric values (R13, XF-08)', async () => {
  const id = await newEvent();
  await buy(id);
  const r = await b.get(`/organizer/events/${id}`);
  assert.equal(r.status, 404);
  assert.match(r.text, /Evento não encontrado/);
  assert.doesNotMatch(r.text, /data-metric|id="dashboard"/);
});
