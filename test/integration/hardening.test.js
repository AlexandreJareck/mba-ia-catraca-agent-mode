// Review hardening: cross-site form POSTs, fixed flash messages, past events off sale.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, SEED, SEED_PASSWORD, localDateTime, uniqueEmail } from '../helpers.js';
import { isCrossSite } from '../../src/auth/same-origin.js';
import { isOnSale } from '../../src/sales/service.js';

let t;
let a;
let KEY;
before(async () => {
  t = await startTestApp();
  KEY = t.config.partnerApiKey;
  a = t.client();
  await a.login(SEED.organizerA);
});
after(async () => {
  await t.close();
});

const form = (patch = {}) => ({ name: 'Endurecido', venue: 'Bar', startsAt: localDateTime(30), capacity: '5', price: '10,00', ...patch });

async function newEvent({ publish = true } = {}) {
  const r = await a.post('/organizer/events', { form: form() });
  const id = r.location.split('/').pop();
  if (publish) assert.equal((await a.post(`/organizer/events/${id}/publish`)).status, 303);
  return id;
}

const eventStatus = async (id) => (await t.pool.query('SELECT status FROM events WHERE id = $1', [id])).rows[0].status;

// --- 1. cross-site form POSTs (CSRF) ---------------------------------------------------

test('isCrossSite: safe methods, missing headers and same origin pass; other sites are rejected', () => {
  const req = (method, headers) => ({ method, get: (h) => headers[h.toLowerCase()] });
  const host = { host: 'localhost:3000' };
  assert.equal(isCrossSite(req('GET', { ...host, origin: 'http://evil.example' })), false);
  assert.equal(isCrossSite(req('POST', host)), false);
  assert.equal(isCrossSite(req('POST', { ...host, origin: 'http://localhost:3000' })), false);
  assert.equal(isCrossSite(req('POST', { ...host, origin: 'http://localhost:3000', 'sec-fetch-site': 'same-origin' })), false);
  assert.equal(isCrossSite(req('POST', { ...host, 'sec-fetch-site': 'none' })), false);
  assert.equal(isCrossSite(req('POST', { ...host, origin: 'http://evil.example' })), true);
  assert.equal(isCrossSite(req('POST', { ...host, origin: 'http://localhost:4000' })), true);
  assert.equal(isCrossSite(req('POST', { ...host, origin: 'null' })), true);
  assert.equal(isCrossSite(req('POST', { ...host, origin: 'not a url' })), true);
  assert.equal(isCrossSite(req('POST', { ...host, 'sec-fetch-site': 'cross-site' })), true);
  assert.equal(isCrossSite(req('POST', { ...host, 'sec-fetch-site': 'same-site' })), true);
});

test('a cross-site POST to the organizer area is rejected with 403 and changes nothing', async () => {
  const id = await newEvent();
  for (const headers of [{ origin: 'http://evil.example' }, { 'sec-fetch-site': 'cross-site' }]) {
    const r = await a.post(`/organizer/events/${id}/cancel`, { headers });
    assert.equal(r.status, 403);
    assert.match(r.text, /Envio de formulário a partir de outro site não é permitido/);
    assert.equal(await eventStatus(id), 'published');
  }
  const same = await a.post(`/organizer/events/${id}/cancel`, { headers: { origin: t.baseUrl, 'sec-fetch-site': 'same-origin' } });
  assert.equal(same.status, 303);
  assert.equal(await eventStatus(id), 'cancelled');
});

test('cross-site login and registration are rejected; same-origin ones work', async () => {
  const c = t.client();
  const evil = { origin: 'http://evil.example' };
  const login = await c.post('/login', { headers: evil, form: { email: SEED.participant, password: SEED_PASSWORD } });
  assert.equal(login.status, 403);
  assert.equal(c.cookies.size, 0);
  const email = uniqueEmail('csrf');
  const reg = await c.post('/register', { headers: evil, form: { name: 'X', email, password: 'segredo1' } });
  assert.equal(reg.status, 403);
  assert.equal((await t.pool.query('SELECT 1 FROM users WHERE email = $1', [email])).rowCount, 0);
  const ok = await c.post('/login', { headers: { origin: t.baseUrl }, form: { email: SEED.participant, password: SEED_PASSWORD } });
  assert.equal(ok.status, 303);
});

test('the partner API is not affected by the web guard (it uses X-Api-Key)', async () => {
  const id = await newEvent();
  const r = await t.client().post(`/api/partner/events/${id}/purchases`, {
    headers: { 'x-api-key': KEY, origin: 'http://evil.example' },
    json: { buyerEmail: 'p@example.com', cardNumber: '4000000000000001' },
  });
  assert.equal(r.status, 202);
});

// --- 2. fixed flash messages ------------------------------------------------------------

test('redirects carry a flash key, and the page shows only registered texts', async () => {
  const id = await newEvent({ publish: false });
  const pub = await a.post(`/organizer/events/${id}/publish`);
  assert.equal(pub.location, `/organizer/events/${id}?ok=published`);
  assert.match((await a.get(pub.location)).text, /Evento publicado/);

  const edit = await a.post(`/organizer/events/${id}`, { form: form({ name: 'Renomeado' }) });
  assert.equal(edit.location, `/organizer/events/${id}?ok=updated`);
  assert.match((await a.get(edit.location)).text, /Evento atualizado/);

  const crafted = await a.get(`/organizer/events/${id}?ok=${encodeURIComponent('Pague R$ 50 no pix 123')}&s=cancel`);
  assert.equal(crafted.status, 200);
  assert.doesNotMatch(crafted.text, /Pague R\$ 50/);
  assert.doesNotMatch(crafted.text, /class="flash/);
  const unknown = await a.get(`/organizer/events/${id}?ok=nope`);
  assert.doesNotMatch(unknown.text, /nope/);
});

// --- 3. events that already started are not on sale --------------------------------------

test('isOnSale: published and in the future only', () => {
  const now = new Date('2026-12-01T12:00:00Z');
  assert.equal(isOnSale({ status: 'published', starts_at: new Date('2026-12-01T12:00:01Z') }, now), true);
  assert.equal(isOnSale({ status: 'published', starts_at: new Date('2026-12-01T12:00:00Z') }, now), false);
  assert.equal(isOnSale({ status: 'draft', starts_at: new Date('2027-01-01T00:00:00Z') }, now), false);
  assert.equal(isOnSale({ status: 'cancelled', starts_at: new Date('2027-01-01T00:00:00Z') }, now), false);
});

test('a published event whose start has passed leaves the storefront and the API and refuses purchases', async () => {
  const id = await newEvent();
  const api = (path, opts = {}) => t.client().request(opts.method ?? 'GET', `/api/partner${path}`, { headers: { 'x-api-key': KEY }, json: opts.json });
  assert.ok((await api('/events')).json.some((e) => e.id === id));

  // The organizer cannot set a past date (R01), so time passing is simulated in the database.
  await t.pool.query(`UPDATE events SET starts_at = now() - interval '1 hour' WHERE id = $1`, [id]);

  assert.ok(!(await api('/events')).json.some((e) => e.id === id));
  assert.doesNotMatch((await t.client().get('/')).text, new RegExp(id));
  assert.equal((await t.client().get(`/events/${id}`)).status, 404);
  const buy = await api(`/events/${id}/purchases`, { method: 'POST', json: { buyerEmail: 'p@example.com', cardNumber: '4000000000000001' } });
  assert.equal(buy.status, 404);
  assert.deepEqual(buy.json, { error: 'event_not_available' });

  const p = t.client();
  await p.login(SEED.participant);
  const store = await p.post(`/events/${id}/purchase`, { form: { cardNumber: '4000000000000001' } });
  assert.equal(store.status, 404);
  assert.equal((await t.pool.query('SELECT count(*)::int AS n FROM tickets WHERE event_id = $1', [id])).rows[0].n, 0);

  // The organizer still manages it (check-in at the door, dashboard).
  assert.equal((await a.get(`/organizer/events/${id}`)).status, 200);
});
