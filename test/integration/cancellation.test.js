// F07 — Event Cancellation (R02, R04, R05, R08, R11, R13; XF-10, XF-11).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, SEED, localDateTime, uniqueEmail, waitFor, sleep } from '../helpers.js';
import { purchaseTicket } from '../../src/sales/service.js';
import { seatCounts, availableSeats } from '../../src/events/seats.js';
import { cancelEvent } from '../../src/cancellation/service.js';

const CANCELLED_FLASH = 'Evento cancelado. Ingressos confirmados foram estornados e pendentes cancelados.';
const NOT_PUBLISHED = 'Só eventos publicados podem ser cancelados';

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

const form = (patch = {}) => ({ name: 'Cancelável', venue: 'Bar', startsAt: localDateTime(30), capacity: '5', price: '100,00', ...patch });

async function newEvent(patch, { publish = true } = {}) {
  const r = await a.post('/organizer/events', { form: form(patch) });
  const id = r.location.split('/').pop();
  if (publish) assert.equal((await a.post(`/organizer/events/${id}/publish`)).status, 303);
  return id;
}

async function participant() {
  const c = t.client();
  await c.post('/register', { form: { name: 'Comprador', email: uniqueEmail('cancel'), password: 'segredo1' } });
  return c;
}

const eventStatus = async (id) => (await t.pool.query('SELECT status FROM events WHERE id = $1', [id])).rows[0].status;
const ticketStatus = async (id) => (await t.pool.query('SELECT status FROM tickets WHERE id = $1', [id])).rows[0].status;
const ticketsOf = async (eventId) => (await t.pool.query('SELECT * FROM tickets WHERE event_id = $1 ORDER BY created_at', [eventId])).rows;
const partnerBuy = (eventId, cardNumber) =>
  purchaseTicket(t.pool, t.config, { eventId, channel: 'partner', buyerEmail: 'parceiro@example.com', cardNumber });
const allDelivered = async (eventId) =>
  (await t.pool.query(
    `SELECT count(*)::int AS n FROM gateway_charges c JOIN tickets tk ON tk.id = c.ticket_id
      WHERE tk.event_id = $1 AND c.delivered_at IS NULL`,
    [eventId],
  )).rows[0].n === 0;

test('management page shows the cancel control only while published (XF-10, R04)', async () => {
  const draft = await newEvent({}, { publish: false });
  const pub = await newEvent();
  const d = await a.get(`/organizer/events/${draft}`);
  assert.doesNotMatch(d.text, /Cancelar evento/);
  assert.doesNotMatch(d.text, new RegExp(`action="/organizer/events/${draft}/cancel"`));
  assert.match(d.text, /Publique o evento para poder cancelá-lo/);
  const p = await a.get(`/organizer/events/${pub}`);
  assert.match(p.text, new RegExp(`<form method="post" action="/organizer/events/${pub}/cancel"`));
  assert.match(p.text, /<button type="submit">Cancelar evento<\/button>/);
});

test('draft cannot be cancelled: 409 with message, still draft (F07-AC1)', async () => {
  const draft = await newEvent({}, { publish: false });
  const r = await a.post(`/organizer/events/${draft}/cancel`);
  assert.equal(r.status, 409);
  assert.match(r.text, new RegExp(NOT_PUBLISHED));
  assert.equal(await eventStatus(draft), 'draft');
  assert.deepEqual(await cancelEvent(t.pool, (await t.pool.query('SELECT organizer_id FROM events WHERE id = $1', [draft])).rows[0].organizer_id, draft), { error: 'not_published' });
});

test('cancel succeeds with 303 and flash; cancelling again is rejected (F07-AC1, AC5)', async () => {
  const id = await newEvent();
  const r = await a.post(`/organizer/events/${id}/cancel`);
  assert.equal(r.status, 303);
  assert.equal(r.location, `/organizer/events/${id}?ok=${encodeURIComponent(CANCELLED_FLASH)}&s=cancel`);
  assert.equal(await eventStatus(id), 'cancelled');
  const { rows } = await t.pool.query('SELECT cancelled_at FROM events WHERE id = $1', [id]);
  assert.ok(rows[0].cancelled_at);
  const page = await a.get(r.location);
  assert.match(page.text, new RegExp(CANCELLED_FLASH.replace(/\./g, '\\.')));
  assert.match(page.text, /<p id="cancelled-banner">Evento cancelado<\/p>/);
  assert.doesNotMatch(page.text, /Cancelar evento/);
  const again = await a.post(`/organizer/events/${id}/cancel`);
  assert.equal(again.status, 409);
  assert.match(again.text, new RegExp(NOT_PUBLISHED));
  assert.equal(await eventStatus(id), 'cancelled');
});

test('cancelled event cannot be edited or republished (F07-AC5, XF-10)', async () => {
  const id = await newEvent();
  await a.post(`/organizer/events/${id}/cancel`);
  const page = await a.get(`/organizer/events/${id}`);
  assert.doesNotMatch(page.text, /id="edit-form"/);
  const edit = await a.post(`/organizer/events/${id}`, { form: form({ name: 'Outro nome' }) });
  assert.ok([409, 422].includes(edit.status), String(edit.status));
  assert.match(edit.text, /Evento cancelado não pode ser editado/);
  const pub = await a.post(`/organizer/events/${id}/publish`);
  assert.equal(pub.status, 409);
  const { rows } = await t.pool.query('SELECT status, name FROM events WHERE id = $1', [id]);
  assert.equal(rows[0].status, 'cancelled');
  assert.equal(rows[0].name, 'Cancelável');
});

test('another organizer gets 404 and the event stays published (R13)', async () => {
  const id = await newEvent();
  const r = await b.post(`/organizer/events/${id}/cancel`);
  assert.equal(r.status, 404);
  assert.match(r.text, /Evento não encontrado/);
  assert.doesNotMatch(r.text, /Cancelável/);
  assert.equal(await eventStatus(id), 'published');
  const p = await participant();
  assert.equal((await p.post(`/organizer/events/${id}/cancel`)).status, 403);
  const visitor = await t.client().post(`/organizer/events/${id}/cancel`);
  assert.ok([302, 303].includes(visitor.status));
  assert.equal(await eventStatus(id), 'published');
});

test('cancelled event leaves the storefront and refuses purchases (F07-AC2)', async () => {
  const id = await newEvent({ name: 'Some Da Vitrine' });
  assert.match((await t.client().get('/')).text, /Some Da Vitrine/);
  await a.post(`/organizer/events/${id}/cancel`);
  assert.doesNotMatch((await t.client().get('/')).text, /Some Da Vitrine/);
  assert.equal((await t.client().get(`/events/${id}`)).status, 404);
  const p = await participant();
  const r = await p.post(`/events/${id}/purchase`, { form: { cardNumber: '4000000000000001' } });
  assert.equal(r.status, 404);
  assert.match(r.text, /Evento não disponível/);
  assert.deepEqual(await partnerBuy(id, '4000000000000001'), { error: 'event_not_available' });
  assert.equal((await ticketsOf(id)).length, 0);
});

test('cancelled event has zero available seats', async () => {
  const id = await newEvent({ capacity: '5' });
  await partnerBuy(id, '4000000000000003');
  const before = (await t.pool.query('SELECT * FROM events WHERE id = $1', [id])).rows[0];
  assert.equal(availableSeats(before, await seatCounts(t.pool, id)), 4);
  await a.post(`/organizer/events/${id}/cancel`);
  const ev = (await t.pool.query('SELECT * FROM events WHERE id = $1', [id])).rows[0];
  const counts = await seatCounts(t.pool, id);
  assert.equal(counts.occupied, 0);
  assert.equal(availableSeats(ev, counts), 0);
  assert.equal(availableSeats(ev, { occupied: 0 }), 0);
});

test('cancellation transitions storefront and partner tickets', async () => {
  const id = await newEvent({ capacity: '10' });
  const p = await participant();
  // storefront: one confirmed (fast approve), one pending (slow approve)
  await p.post(`/events/${id}/purchase`, { form: { cardNumber: '4000000000000001' } });
  await p.post(`/events/${id}/purchase`, { form: { cardNumber: '4000000000000003' } });
  // partner: one confirmed, one pending (slow decline), one declined
  const pc = await partnerBuy(id, '4000000000000001');
  const pp = await partnerBuy(id, '4000000000000004');
  const pd = await partnerBuy(id, '4000000000000002');
  const ts = await ticketsOf(id);
  const sc = ts.find((x) => x.channel === 'storefront' && x.card_last4 === '0001');
  const sp = ts.find((x) => x.channel === 'storefront' && x.card_last4 === '0003');
  await waitFor(async () =>
    (await ticketStatus(sc.id)) === 'confirmed' && (await ticketStatus(pc.ticket.id)) === 'confirmed' && (await ticketStatus(pd.ticket.id)) === 'declined');
  assert.equal(await ticketStatus(sp.id), 'pending');
  assert.equal(await ticketStatus(pp.ticket.id), 'pending');

  const started = Date.now();
  assert.equal((await a.post(`/organizer/events/${id}/cancel`)).status, 303);
  assert.ok(Date.now() - started < 10000);
  assert.equal(await ticketStatus(sc.id), 'refunded');
  assert.equal(await ticketStatus(pc.ticket.id), 'refunded');
  assert.equal(await ticketStatus(sp.id), 'cancelled');
  assert.equal(await ticketStatus(pp.ticket.id), 'cancelled');
  assert.equal(await ticketStatus(pd.ticket.id), 'declined', 'declined stays declined');
  assert.match((await p.get('/my-tickets')).text, /data-status="refunded"/);
});

test('late approval after cancellation is ignored', async () => {
  const id = await newEvent({ capacity: '5' });
  const approve = await partnerBuy(id, '4000000000000003'); // slow approval
  const decline = await partnerBuy(id, '4000000000000004'); // slow decline
  const fast = await partnerBuy(id, '4000000000000001');
  await waitFor(async () => (await ticketStatus(fast.ticket.id)) === 'confirmed');
  assert.equal(await ticketStatus(approve.ticket.id), 'pending');
  const ownerId = (await t.pool.query('SELECT organizer_id FROM events WHERE id = $1', [id])).rows[0].organizer_id;
  assert.deepEqual(await cancelEvent(t.pool, ownerId, id), { refunded: 1, cancelled: 2 });
  // the worker delivers the slow responses (≈1.2–1.5 s in gates) and must ignore them
  await waitFor(() => allDelivered(id), { timeoutMs: 6000 });
  await sleep(100);
  assert.equal(await ticketStatus(approve.ticket.id), 'cancelled');
  assert.equal(await ticketStatus(decline.ticket.id), 'cancelled');
  assert.equal(await ticketStatus(fast.ticket.id), 'refunded');
});

test('cancellation racing purchases leaves no pending or confirmed ticket', async () => {
  for (let round = 0; round < 5; round++) {
    const id = await newEvent({ capacity: '40' });
    const ownerId = (await t.pool.query('SELECT organizer_id FROM events WHERE id = $1', [id])).rows[0].organizer_id;
    const cards = ['4000000000000001', '4000000000000003', '4000000000000002', '4000000000000004'];
    const buys = Array.from({ length: 30 }, (_, i) => partnerBuy(id, cards[i % cards.length]));
    const cancel = sleep(round * 15).then(() => cancelEvent(t.pool, ownerId, id));
    // a few purchases after a short delay so fast gateway responses race the cancellation too
    const late = sleep(80).then(() => Promise.all(Array.from({ length: 5 }, () => partnerBuy(id, '4000000000000001'))));
    const [results, cancelResult, lateResults] = await Promise.all([Promise.all(buys), cancel, late]);
    assert.ok(!cancelResult.error, JSON.stringify(cancelResult));
    for (const r of [...results, ...lateResults]) assert.ok(r.ticket || r.error === 'event_not_available', JSON.stringify(r));
    await waitFor(() => allDelivered(id), { timeoutMs: 6000 });
    await sleep(100);
    const { rows } = await t.pool.query(
      `SELECT count(*) FILTER (WHERE status IN ('pending', 'confirmed'))::int AS live, count(*)::int AS total FROM tickets WHERE event_id = $1`,
      [id],
    );
    assert.equal(rows[0].live, 0, `round ${round}: no pending/confirmed after cancellation`);
    assert.equal(rows[0].total, [...results, ...lateResults].filter((r) => r.ticket).length);
    assert.equal(await eventStatus(id), 'cancelled');
  }
});
