// F05 partner API: literal contract from docs/brief.md (see docs/features/F05-partner-api/contract.md).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, SEED, localDateTime, uniqueEmail, waitFor } from '../helpers.js';
import { seatCounts } from '../../src/events/seats.js';
import { validatePurchaseBody } from '../../src/partner/validation.js';

let t;
let a;
let api;
let KEY;
before(async () => {
  t = await startTestApp();
  KEY = t.config.partnerApiKey;
  a = t.client();
  await a.login(SEED.organizerA);
  api = t.client();
});
after(async () => {
  await t.close();
});

const auth = (key = KEY) => ({ 'x-api-key': key });
const VALID = { buyerEmail: 'ana@example.com', cardNumber: '4000000000000001' };
const form = (patch = {}) => ({ name: 'Show API', venue: 'Bar', startsAt: localDateTime(30), capacity: '2', price: '100,00', ...patch });

async function newEvent(patch, { publish = true } = {}) {
  const r = await a.post('/organizer/events', { form: form(patch) });
  const id = r.location.split('/').pop();
  if (publish) assert.equal((await a.post(`/organizer/events/${id}/publish`)).status, 303);
  return id;
}

const listEvents = async () => (await api.get('/api/partner/events', { headers: auth() })).json;
const buy = (eventId, json = VALID, headers = auth()) => api.post(`/api/partner/events/${eventId}/purchases`, { json, headers });
const raw = (eventId, body, headers = auth()) =>
  api.post(`/api/partner/events/${eventId}/purchases`, { body, headers: { 'content-type': 'application/json', ...headers } });
const lookup = (ticketId, headers = auth()) => api.get(`/api/partner/tickets/${ticketId}`, { headers });
const keys = (o) => Object.keys(o).sort();

test('401 unauthorized on all three routes without key or with a wrong key (F05-AC5, XF-07)', async () => {
  const id = await newEvent();
  const calls = [
    (h) => api.get('/api/partner/events', { headers: h }),
    (h) => buy(id, VALID, h),
    (h) => lookup('tkt_nope', h),
  ];
  for (const call of calls) {
    for (const headers of [{}, auth('wrong'), auth(''), auth(`${KEY}x`), auth(KEY.slice(0, -1))]) {
      const r = await call(headers);
      assert.equal(r.status, 401);
      assert.deepEqual(r.json, { error: 'unauthorized' });
      assert.match(r.headers.get('content-type'), /^application\/json; charset=utf-8/);
    }
  }
  assert.equal((await seatCounts(t.pool, id)).occupied, 0);
});

test('wrong key wins over a broken or invalid body (F05-AC5)', async () => {
  for (const body of ['{bad', '[]', '', JSON.stringify({ cardNumber: '123' })]) {
    const r = await raw('x', body, auth('wrong'));
    assert.equal(r.status, 401);
    assert.deepEqual(r.json, { error: 'unauthorized' });
    const r2 = await raw('x', body, {});
    assert.equal(r2.status, 401);
  }
});

test('event list: published only, exact fields and types (F05-AC1, R02, R05)', async () => {
  const startsAt = localDateTime(20);
  const draft = await newEvent({ name: 'API Rascunho' }, { publish: false });
  const pub = await newEvent({ name: 'Jazz API', capacity: '2', price: '100,00', startsAt });
  const r = await api.get('/api/partner/events', { headers: auth() });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /^application\/json; charset=utf-8/);
  assert.ok(Array.isArray(r.json));
  assert.equal(r.json.find((e) => e.id === draft), undefined);
  const e = r.json.find((x) => x.id === pub);
  assert.ok(e);
  assert.deepEqual(keys(e), ['availableSeats', 'id', 'name', 'priceCents', 'startsAt']);
  assert.equal(typeof e.id, 'string');
  assert.equal(e.name, 'Jazz API');
  assert.equal(e.priceCents, 10000);
  assert.equal(e.availableSeats, 2);
  assert.equal(e.startsAt, `${startsAt}:00-03:00`);
  for (const ev of r.json) assert.match(ev.startsAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}-03:00$/);
  // cancelled events are not listed either (R11; status set directly — cancellation is F07).
  await t.pool.query(`UPDATE events SET status = 'cancelled' WHERE id = $1`, [pub]);
  assert.equal((await listEvents()).find((x) => x.id === pub), undefined);
});

test('purchase answers 202 pending with exactly ticketId, code, status and occupies a seat (F05-AC2, R06)', async () => {
  const id = await newEvent({ capacity: '2' });
  const started = Date.now();
  const r = await buy(id, { buyerEmail: 't2@example.com', cardNumber: '4000000000000004' });
  assert.ok(Date.now() - started < 1000);
  assert.equal(r.status, 202);
  assert.match(r.headers.get('content-type'), /^application\/json; charset=utf-8/);
  assert.deepEqual(keys(r.json), ['code', 'status', 'ticketId']);
  assert.equal(r.json.status, 'pending');
  assert.match(r.json.code, /^[A-HJKMNP-Y2-9]{8}$/);
  assert.equal((await listEvents()).find((e) => e.id === id).availableSeats, 1);
  const { rows } = await t.pool.query('SELECT * FROM tickets WHERE id = $1', [r.json.ticketId]);
  assert.equal(rows[0].channel, 'partner');
  assert.equal(rows[0].user_id, null);
  assert.equal(rows[0].buyer_email, 't2@example.com');
  assert.equal(rows[0].code, r.json.code);
});

test('422 invalid_request for every invalid body, winning over 404 (F05-AC3)', async () => {
  const draft = await newEvent({}, { publish: false });
  const pub = await newEvent({ capacity: '1' });
  const bodies = [
    JSON.stringify({ cardNumber: '123', buyerEmail: 'a@b.co' }),
    JSON.stringify({ cardNumber: '4000000000000001' }),
    JSON.stringify({ buyerEmail: 'a@b.co' }),
    JSON.stringify({ buyerEmail: 'nope', cardNumber: '4000000000000001' }),
    JSON.stringify({ buyerEmail: 42, cardNumber: '4000000000000001' }),
    JSON.stringify({ buyerEmail: 'a@b.co', cardNumber: '40000000000000011' }),
    JSON.stringify({ buyerEmail: 'a@b.co', cardNumber: '400000000000000' }),
    JSON.stringify({ buyerEmail: 'a@b.co', cardNumber: '4000 0000 0000 01' }),
    JSON.stringify({ buyerEmail: 'a@b.co', cardNumber: 4000000000000001 }),
    '[]',
    'null',
    '"text"',
    '42',
    '{bad',
    '',
  ];
  for (const eventId of [draft, 'evt_nope', pub]) {
    for (const body of bodies) {
      const r = await raw(eventId, body);
      assert.equal(r.status, 422, `${eventId} ${body}`);
      assert.deepEqual(r.json, { error: 'invalid_request' });
    }
  }
  // without a JSON content type the body is still parsed as JSON
  const r = await api.post(`/api/partner/events/${pub}/purchases`, { body: '{bad', headers: { ...auth(), 'content-type': 'text/plain' } });
  assert.equal(r.status, 422);
  assert.equal((await seatCounts(t.pool, pub)).occupied, 0);
});

test('404 event_not_available for draft, unknown and cancelled events (F05-AC3, R02, R11)', async () => {
  const draft = await newEvent({}, { publish: false });
  const cancelled = await newEvent();
  await t.pool.query(`UPDATE events SET status = 'cancelled' WHERE id = $1`, [cancelled]);
  for (const id of [draft, 'evt_nope', cancelled, 'x'.repeat(100)]) {
    const r = await buy(id);
    assert.equal(r.status, 404);
    assert.deepEqual(r.json, { error: 'event_not_available' });
  }
});

test('409 sold_out when no seat is left; 404 is checked before 409 (F05-AC3, R07)', async () => {
  const id = await newEvent({ capacity: '2' });
  for (let i = 0; i < 2; i++) assert.equal((await buy(id, { buyerEmail: `f${i}@example.com`, cardNumber: '4000000000000003' })).status, 202);
  const r = await buy(id);
  assert.equal(r.status, 409);
  assert.deepEqual(r.json, { error: 'sold_out' });
  assert.equal((await listEvents()).find((e) => e.id === id).availableSeats, 0);
  await t.pool.query(`UPDATE events SET status = 'cancelled' WHERE id = $1`, [id]);
  assert.deepEqual((await buy(id)).json, { error: 'event_not_available' });
});

test('ticket lookup: exact fields, status follows the gateway, any channel (F05-AC4, R09, XF-06)', async () => {
  const id = await newEvent({ capacity: '5' });
  const declined = (await buy(id, { buyerEmail: 'd@example.com', cardNumber: '4000000000000002' })).json;
  const r1 = await lookup(declined.ticketId);
  assert.equal(r1.status, 200);
  assert.match(r1.headers.get('content-type'), /^application\/json; charset=utf-8/);
  assert.deepEqual(keys(r1.json), ['checkedIn', 'code', 'eventId', 'status', 'ticketId']);
  assert.equal(r1.json.ticketId, declined.ticketId);
  assert.equal(r1.json.code, declined.code);
  assert.equal(r1.json.eventId, id);
  assert.equal(r1.json.checkedIn, false);
  await waitFor(async () => (await lookup(declined.ticketId)).json.status === 'declined');

  // storefront ticket is visible through the API too
  const p = t.client();
  await p.post('/register', { form: { name: 'Vitrine', email: uniqueEmail('pf'), password: 'segredo1' } });
  assert.equal((await p.post(`/events/${id}/purchase`, { form: { cardNumber: '4000000000000001' } })).status, 303);
  const { rows } = await t.pool.query(`SELECT * FROM tickets WHERE event_id = $1 AND channel = 'storefront'`, [id]);
  const sf = await waitFor(async () => {
    const r = await lookup(rows[0].id);
    return r.json.status === 'confirmed' && r.json;
  });
  assert.deepEqual(sf, { ticketId: rows[0].id, code: rows[0].code, eventId: id, status: 'confirmed', checkedIn: false });

  // checkedIn mirrors tickets.checked_in as a boolean
  await t.pool.query('UPDATE tickets SET checked_in = true, checked_in_at = now() WHERE id = $1', [rows[0].id]);
  assert.equal((await lookup(rows[0].id)).json.checkedIn, true);
});

test('404 ticket_not_found for unknown tickets (F05-AC4)', async () => {
  for (const id of ['tkt_nope', 'x'.repeat(100)]) {
    const r = await lookup(id);
    assert.equal(r.status, 404);
    assert.deepEqual(r.json, { error: 'ticket_not_found' });
  }
});

test('unknown path under /api/partner with a valid key is 404 not_found', async () => {
  for (const path of ['/api/partner', '/api/partner/nope', '/api/partner/events/x']) {
    const r = await api.get(path, { headers: auth() });
    assert.equal(r.status, 404);
    assert.deepEqual(r.json, { error: 'not_found' });
  }
  const r = await api.post('/api/partner/events', { json: {}, headers: auth() });
  assert.equal(r.status, 404);
  assert.deepEqual(r.json, { error: 'not_found' });
});

test('API tickets are not linked to participant accounts (F05-AC6)', async () => {
  const id = await newEvent({ capacity: '3' });
  const p = t.client();
  const email = uniqueEmail('owner');
  await p.post('/register', { form: { name: 'Dono', email, password: 'segredo1' } });
  // even when the buyer email equals a participant's email
  const bought = (await buy(id, { buyerEmail: email, cardNumber: '4000000000000001' })).json;
  assert.ok(bought.ticketId);
  const { rows } = await t.pool.query(`SELECT count(*)::int AS n FROM tickets WHERE channel = 'partner' AND user_id IS NOT NULL`);
  assert.equal(rows[0].n, 0);
  const mine = await p.get('/my-tickets');
  assert.equal(mine.status, 200);
  assert.doesNotMatch(mine.text, new RegExp(bought.code));
});

test('two rounds of 30 concurrent API purchases on capacity 5: exactly 5x202 and 25x409 (XF-06, R07)', async () => {
  for (let round = 0; round < 2; round++) {
    const id = await newEvent({ capacity: '5', price: '10,00' });
    const results = await Promise.all(
      Array.from({ length: 30 }, (_, i) => buy(id, { buyerEmail: `carga${i}@example.com`, cardNumber: '4000000000000001' })),
    );
    const codes = results.map((r) => r.status);
    assert.equal(codes.filter((s) => s === 202).length, 5, `round ${round}: ${codes}`);
    assert.equal(codes.filter((s) => s === 409).length, 25, `round ${round}: ${codes}`);
    assert.equal((await seatCounts(t.pool, id)).occupied, 5);
    await waitFor(async () => {
      const { rows } = await t.pool.query(`SELECT count(*)::int AS n FROM tickets WHERE event_id = $1 AND status = 'confirmed'`, [id]);
      return rows[0].n === 5;
    });
  }
});

test('storefront and partner purchases share capacity', async () => {
  const buyers = await Promise.all(
    Array.from({ length: 15 }, async () => {
      const c = t.client();
      await c.post('/register', { form: { name: 'Mix', email: uniqueEmail('mix'), password: 'segredo1' } });
      return c;
    }),
  );
  for (let round = 0; round < 3; round++) {
    const id = await newEvent({ capacity: '5' });
    const web = buyers.map((c) => c.post(`/events/${id}/purchase`, { form: { cardNumber: '4000000000000001' } }).then((r) => r.status === 303));
    const viaApi = Array.from({ length: 15 }, (_, i) =>
      buy(id, { buyerEmail: `mix${i}@example.com`, cardNumber: '4000000000000001' }).then((r) => {
        assert.ok(r.status === 202 || r.status === 409, `unexpected ${r.status}`);
        return r.status === 202;
      }),
    );
    const ok = (await Promise.all([...web, ...viaApi])).filter(Boolean).length;
    assert.equal(ok, 5, `round ${round}`);
    assert.equal((await seatCounts(t.pool, id)).occupied, 5);
    assert.equal((await listEvents()).find((e) => e.id === id).availableSeats, 0);
    // after a storefront sale the API sees the seat as taken and answers sold_out
    assert.deepEqual((await buy(id)).json, { error: 'sold_out' });
  }
});

test('validatePurchaseBody unit cases', () => {
  assert.equal(validatePurchaseBody(VALID), true);
  assert.equal(validatePurchaseBody({ ...VALID, extra: 1 }), true);
  for (const bad of [null, undefined, [], 'x', 1, {}, { ...VALID, cardNumber: '123' }, { ...VALID, buyerEmail: 'a@b' }, { ...VALID, buyerEmail: ['a@b.co'] }]) {
    assert.equal(validatePurchaseBody(bad), false, JSON.stringify(bad));
  }
});
