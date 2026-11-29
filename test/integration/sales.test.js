import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, SEED, localDateTime, uniqueEmail, waitFor, sleep } from '../helpers.js';
import { purchaseTicket } from '../../src/sales/service.js';
import { applyGatewayResult } from '../../src/sales/gateway-worker.js';
import { withTransaction } from '../../src/db/pool.js';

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

const form = (patch = {}) => ({ name: 'Show', venue: 'Bar', startsAt: localDateTime(30), capacity: '2', price: '100,00', ...patch });

async function newEvent(patch, { publish = true } = {}) {
  const r = await a.post('/organizer/events', { form: form(patch) });
  const id = r.location.split('/').pop();
  if (publish) assert.equal((await a.post(`/organizer/events/${id}/publish`)).status, 303);
  return id;
}

async function participant() {
  const c = t.client();
  const email = uniqueEmail('buyer');
  await c.post('/register', { form: { name: 'Comprador', email, password: 'segredo1' } });
  return c;
}

const ticketsOf = async (eventId) => (await t.pool.query('SELECT * FROM tickets WHERE event_id = $1 ORDER BY created_at', [eventId])).rows;
const status = async (id) => (await t.pool.query('SELECT status FROM tickets WHERE id = $1', [id])).rows[0].status;

test('storefront lists only published events with available seats (F04-AC1, XF-05)', async () => {
  const draft = await newEvent({ name: 'Rascunho Invisível' }, { publish: false });
  const pub = await newEvent({ name: 'Publicado Visível', capacity: '2' });
  const home = await t.client().get('/');
  assert.match(home.text, /Publicado Visível/);
  assert.doesNotMatch(home.text, /Rascunho Invisível/);
  assert.match(home.text, new RegExp(`data-event-id="${pub}"[\\s\\S]*?Vagas disponíveis: 2`));
  assert.equal((await t.client().get(`/events/${draft}`)).status, 404);
  const p = await participant();
  assert.equal((await p.post(`/events/${draft}/purchase`, { form: { cardNumber: '4000000000000001' } })).status, 404);
  assert.equal((await ticketsOf(draft)).length, 0);
  await a.post(`/organizer/events/${draft}/publish`);
  assert.match((await t.client().get('/')).text, /Rascunho Invisível/);
  assert.equal((await p.post(`/events/${draft}/purchase`, { form: { cardNumber: '4000000000000001' } })).status, 303);
});

test('purchase is pending immediately, occupies a seat, then confirms (F04-AC2, AC3, AC8, XF-04)', async () => {
  const id = await newEvent({ capacity: '2' });
  const p = await participant();
  const started = Date.now();
  const r = await p.post(`/events/${id}/purchase`, { form: { cardNumber: '4000000000000001' } });
  assert.equal(r.status, 303);
  assert.equal(r.location, '/my-tickets');
  assert.ok(Date.now() - started < 1000);
  const [ticket] = await ticketsOf(id);
  assert.equal(ticket.status, 'pending');
  assert.equal(ticket.channel, 'storefront');
  const mine = await p.get('/my-tickets');
  assert.match(mine.text, /data-status="pending">pendente/);
  assert.match(mine.text, new RegExp(ticket.code));
  assert.match((await t.client().get(`/events/${id}`)).text, /id="available-seats">1</);
  await waitFor(async () => (await status(ticket.id)) === 'confirmed');
  const after = await p.get('/my-tickets');
  assert.match(after.text, /<td class="event">Show<\/td><td class="status" data-status="confirmed">confirmado<\/td><td class="code"><code>[A-HJKMNP-Y2-9]{8}<\/code>/);
});

test('gateway endings: 0002/other declined fast, 0003 approved slow, 0004 declined slow (F04-AC3)', async () => {
  const id = await newEvent({ capacity: '10' });
  const p = await participant();
  for (const card of ['4000000000000002', '4000000000000009', '4000000000000003', '4000000000000004']) {
    assert.equal((await p.post(`/events/${id}/purchase`, { form: { cardNumber: card } })).status, 303);
  }
  const ts = await ticketsOf(id);
  const byLast4 = Object.fromEntries(ts.map((x) => [x.card_last4, x.id]));
  await waitFor(async () => (await status(byLast4['0002'])) === 'declined' && (await status(byLast4['0009'])) === 'declined');
  assert.equal(await status(byLast4['0003']), 'pending', 'slow card still pending');
  assert.equal(await status(byLast4['0004']), 'pending', 'slow card still pending');
  await waitFor(async () => (await status(byLast4['0003'])) === 'confirmed' && (await status(byLast4['0004'])) === 'declined', { timeoutMs: 5000 });
});

test('declined ticket releases its seat (F04-AC4)', async () => {
  const id = await newEvent({ capacity: '1' });
  const p = await participant();
  await p.post(`/events/${id}/purchase`, { form: { cardNumber: '4000000000000002' } });
  assert.match((await p.get(`/events/${id}`)).text, /id="sold-out"[\s\S]*Ingressos esgotados/);
  const [tk] = await ticketsOf(id);
  await waitFor(async () => (await status(tk.id)) === 'declined');
  const page = await p.get(`/events/${id}`);
  assert.match(page.text, /id="purchase-form"/);
  assert.match(page.text, /id="available-seats">1</);
});

test('invalid card rejected before creating a ticket (F04-AC5)', async () => {
  const id = await newEvent({ capacity: '3' });
  const p = await participant();
  for (const card of ['123', '40000000000000011', '4000-0000-0000-0001', '', 'abcdabcdabcdabcd']) {
    const r = await p.post(`/events/${id}/purchase`, { form: { cardNumber: card } });
    assert.equal(r.status, 422, card);
    assert.match(r.text, /Número do cartão deve ter 16 dígitos/);
  }
  assert.equal((await ticketsOf(id)).length, 0);
});

test('sold out: page shows Ingressos esgotados instead of form, attempt answered with it (F04-AC6, R07)', async () => {
  const id = await newEvent({ capacity: '1' });
  const p1 = await participant();
  await p1.post(`/events/${id}/purchase`, { form: { cardNumber: '4000000000000003' } });
  const p2 = t.client();
  await p2.login(SEED.participant);
  const page = await p2.get(`/events/${id}`);
  assert.match(page.text, /Ingressos esgotados/);
  assert.doesNotMatch(page.text, /id="purchase-form"/);
  const r = await p2.post(`/events/${id}/purchase`, { form: { cardNumber: '4000000000000001' } });
  assert.equal(r.status, 409);
  assert.match(r.text, /Ingressos esgotados/);
  assert.equal((await ticketsOf(id)).length, 1);
});

test('my tickets shows only own tickets; codes unique (F04-AC8)', async () => {
  const id = await newEvent({ capacity: '5' });
  const p1 = await participant();
  const p2 = await participant();
  await p1.post(`/events/${id}/purchase`, { form: { cardNumber: '4000000000000001' } });
  const [tk] = await ticketsOf(id);
  assert.doesNotMatch((await p2.get('/my-tickets')).text, new RegExp(tk.code));
  const dup = await t.pool.query('SELECT count(*) - count(DISTINCT code) AS d FROM tickets');
  assert.equal(Number(dup.rows[0].d), 0);
});

test('ticket records the price in force at purchase time (F04-AC9, XF-05, R03)', async () => {
  const id = await newEvent({ capacity: '5', price: '100,00' });
  const p = await participant();
  await p.post(`/events/${id}/purchase`, { form: { cardNumber: '4000000000000001' } });
  assert.equal((await a.post(`/organizer/events/${id}`, { form: form({ capacity: '5', price: '150,00' }) })).status, 303);
  await p.post(`/events/${id}/purchase`, { form: { cardNumber: '4000000000000001' } });
  assert.deepEqual((await ticketsOf(id)).map((x) => x.price_cents), [10000, 15000]);
});

test('capacity increase frees seats on the storefront (XF-05)', async () => {
  const id = await newEvent({ capacity: '1' });
  const p = await participant();
  await p.post(`/events/${id}/purchase`, { form: { cardNumber: '4000000000000001' } });
  assert.match((await p.get(`/events/${id}`)).text, /Ingressos esgotados/);
  await a.post(`/organizer/events/${id}`, { form: form({ capacity: '2' }) });
  assert.match((await p.get(`/events/${id}`)).text, /id="purchase-form"/);
});

test('visitors and organizers cannot buy on the storefront (F04-AC10)', async () => {
  const id = await newEvent({ capacity: '2' });
  const v = t.client();
  const page = await v.get(`/events/${id}`);
  assert.match(page.text, /Entre para comprar/);
  assert.doesNotMatch(page.text, /id="purchase-form"/);
  const r = await v.post(`/events/${id}/purchase`, { form: { cardNumber: '4000000000000001' } });
  assert.equal(r.status, 302);
  assert.equal(r.location, '/login');
  assert.equal((await a.post(`/events/${id}/purchase`, { form: { cardNumber: '4000000000000001' } })).status, 403);
  assert.equal((await ticketsOf(id)).length, 0);
});

test('late gateway result does not change a non-pending ticket (F04-AC11)', async () => {
  const id = await newEvent({ capacity: '3' });
  const r = await purchaseTicket(t.pool, t.config, { eventId: id, channel: 'partner', buyerEmail: 'x@example.com', cardNumber: '4000000000000003' });
  await t.pool.query(`UPDATE tickets SET status = 'cancelled' WHERE id = $1`, [r.ticket.id]);
  const { rows } = await t.pool.query('SELECT * FROM gateway_charges WHERE ticket_id = $1', [r.ticket.id]);
  const applied = await withTransaction(t.pool, (c) => applyGatewayResult(c, rows[0]));
  assert.equal(applied, null);
  assert.equal(await status(r.ticket.id), 'cancelled');
  await sleep(1700); // the real worker delivers the slow response too
  assert.equal(await status(r.ticket.id), 'cancelled');
});

test('purchaseTicket error contract for the partner channel', async () => {
  const draft = await newEvent({}, { publish: false });
  const full = await newEvent({ capacity: '1' });
  const ok = { channel: 'partner', buyerEmail: 'ana@example.com', cardNumber: '4000000000000003' };
  assert.deepEqual(await purchaseTicket(t.pool, t.config, { ...ok, eventId: draft, cardNumber: '123' }), { error: 'invalid_request' });
  assert.deepEqual(await purchaseTicket(t.pool, t.config, { ...ok, eventId: draft, buyerEmail: 'nope' }), { error: 'invalid_request' });
  assert.deepEqual(await purchaseTicket(t.pool, t.config, { ...ok, eventId: draft }), { error: 'event_not_available' });
  assert.deepEqual(await purchaseTicket(t.pool, t.config, { ...ok, eventId: 'evt_nope' }), { error: 'event_not_available' });
  const first = await purchaseTicket(t.pool, t.config, { ...ok, eventId: full });
  assert.equal(first.ticket.status, 'pending');
  assert.equal(first.ticket.user_id, null);
  assert.deepEqual(await purchaseTicket(t.pool, t.config, { ...ok, eventId: full }), { error: 'sold_out' });
});

test('gateway window starts after the event lock is acquired, not at BEGIN (F04-AC3)', async () => {
  const id = await newEvent({ capacity: '2' });
  const holdMs = 800;
  const holder = await t.pool.connect();
  let purchase;
  try {
    await holder.query('BEGIN');
    await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [id]);
    purchase = purchaseTicket(t.pool, t.config, { eventId: id, channel: 'partner', buyerEmail: 'lock@example.com', cardNumber: '4000000000000001' });
    await sleep(holdMs);
    await holder.query('COMMIT');
  } finally {
    holder.release();
  }
  const { ticket } = await purchase;
  const { rows } = await t.pool.query(
    `SELECT extract(epoch FROM (c.respond_at - t.created_at)) * 1000 AS ms
       FROM gateway_charges c JOIN tickets t ON t.id = c.ticket_id WHERE t.id = $1`,
    [ticket.id],
  );
  // created_at is the purchase's BEGIN; respond_at must include the time spent waiting for the lock.
  assert.ok(Number(rows[0].ms) >= holdMs + t.config.gateway.fastMinMs - 50, `respond_at only ${rows[0].ms} ms after BEGIN`);
});
