#!/usr/bin/env node
// F08 — automated replica of the evaluator workflow, steps 2–16 (docs/brief.md "Fluxo do avaliador").
// Drives the web forms like a browser (cookie jar) and the partner API with fetch. Default (real)
// gateway timings: the run takes ~3 minutes. Usage: node scripts/evaluator-flow.mjs
const WEB = (process.env.WEB || 'http://localhost:3000').replace(/\/$/, '');
const API = (process.env.API || WEB).replace(/\/$/, '');
const KEY = process.env.KEY || 'catraca-partner-key-2026';
const PASSWORD = 'catraca123';
const ORG_A = 'organizador.a@catraca.test';
const ORG_B = 'organizador.b@catraca.test';
const PARTICIPANT = 'participante@catraca.test';

const RUN = Date.now().toString(36).toUpperCase();
const results = [];
const t0 = Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const since = (t) => ((Date.now() - t) / 1000).toFixed(1) + 's';

function check(step, description, ok, evidence = '') {
  results.push({ step, description, ok });
  const line = `${ok ? 'PASS' : 'FAIL'} [step ${String(step).padStart(2)}] ${description}${evidence ? ` — ${evidence}` : ''}`;
  console.log(line);
  return ok;
}

class Client {
  constructor() {
    this.cookies = new Map();
  }
  async req(method, path, { form, headers = {} } = {}) {
    const h = { ...headers };
    if (this.cookies.size) h.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    let body;
    if (form) {
      h['content-type'] = 'application/x-www-form-urlencoded';
      body = new URLSearchParams(form).toString();
    }
    const res = await fetch(WEB + path, { method, headers: h, body, redirect: 'manual' });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      const k = pair.slice(0, i).trim();
      const v = pair.slice(i + 1).trim();
      if (!v || /expires=thu, 01 jan 1970/i.test(c)) this.cookies.delete(k);
      else this.cookies.set(k, v);
    }
    return { status: res.status, location: res.headers.get('location'), text: await res.text() };
  }
  get(p) {
    return this.req('GET', p);
  }
  post(p, form = {}) {
    return this.req('POST', p, { form });
  }
  async login(email) {
    const r = await this.post('/login', { email, password: PASSWORD });
    if (![302, 303].includes(r.status)) throw new Error(`login ${email} -> ${r.status}`);
  }
}

async function api(method, path, { key = KEY, body, raw } = {}) {
  const headers = {};
  if (key !== null) headers['X-Api-Key'] = key;
  if (body !== undefined || raw !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(API + path, { method, headers, body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined) });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = undefined;
  }
  return { status: res.status, json, text };
}

const listEvents = async () => (await api('GET', '/api/partner/events')).json;
const findEvent = async (id) => (await listEvents()).find((e) => e.id === id);
const buy = (eventId, cardNumber, buyerEmail = `flow.${RUN}.${Math.random().toString(36).slice(2, 8)}@example.com`) =>
  api('POST', `/api/partner/events/${eventId}/purchases`, { body: { buyerEmail, cardNumber } });
const ticket = async (id) => (await api('GET', `/api/partner/tickets/${id}`)).json;

function localDate(days) {
  return new Date(Date.now() + days * 86400000 - 3 * 3600000).toISOString().slice(0, 16);
}
const eventForm = (name, capacity, price, startsAt = localDate(30)) => ({ name, venue: 'Bar do Fluxo', startsAt, capacity: String(capacity), price });

async function createEvent(client, name, capacity, price, { publish = true } = {}) {
  const r = await client.post('/organizer/events', eventForm(name, capacity, price));
  if (r.status !== 303) throw new Error(`create ${name} -> ${r.status}`);
  const id = r.location.split('/').pop();
  if (publish) {
    const p = await client.post(`/organizer/events/${id}/publish`);
    if (p.status !== 303) throw new Error(`publish ${name} -> ${p.status}`);
  }
  return id;
}

const metricRe = (m) => new RegExp(`data-metric="${m}">([^<]*)<`);
async function dashboard(client, id) {
  const page = (await client.get(`/organizer/events/${id}`)).text;
  const get = (m) => (page.match(metricRe(m)) || [])[1]?.trim();
  return { confirmed: get('confirmed'), pending: get('pending'), checkins: get('checkins'), available: get('available'), revenue: get('revenue'), refunded: get('refunded') };
}
const fmt = (d) => `Confirmados ${d.confirmed}, Pendentes ${d.pending}, Check-ins ${d.checkins}, Vagas disponíveis ${d.available}, Receita ${d.revenue}, Estornados ${d.refunded}`;
async function checkin(client, id, code) {
  const r = await client.post(`/organizer/events/${id}/checkin`, { code });
  return (r.text.match(/<p id="checkin-result">([^<]*)</) || [])[1];
}
async function poll(fn, timeoutMs, intervalMs = 250) {
  const start = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return { ok: true, value: v, ms: Date.now() - start };
    if (Date.now() - start > timeoutMs) return { ok: false, ms: Date.now() - start };
    await sleep(intervalMs);
  }
}
async function waitUntil(ts) {
  const ms = ts - Date.now();
  if (ms > 0) {
    console.log(`      … waiting ${(ms / 1000).toFixed(0)}s`);
    await sleep(ms);
  }
}

async function main() {
  console.log(`Evaluator flow against WEB=${WEB} API=${API} (run ${RUN})\n`);
  const A = new Client();
  await A.login(ORG_A);
  const visitor = new Client();

  // Step 1
  const health = await fetch(`${WEB}/health`);
  check(1, 'product reachable with seed loaded (organizer A signed in)', health.status === 200, `health ${health.status}`);

  // Step 2
  const e1Name = `E1 Flow ${RUN}`;
  const E1 = await createEvent(A, e1Name, 2, '100,00', { publish: false });
  check(2, 'draft E1 absent from storefront (signed out)', !(await visitor.get('/')).text.includes(e1Name));
  check(2, 'draft E1 absent from API list', !(await findEvent(E1)), E1);

  // Step 3
  const past = await A.post('/organizer/events', eventForm(`Past ${RUN}`, 2, '100,00', localDate(-1)));
  check(3, 'event dated yesterday is rejected', past.status === 422 && past.text.includes('A data de início precisa estar no futuro'), `HTTP ${past.status}`);

  // Step 4
  await A.post(`/organizer/events/${E1}/publish`);
  const e1 = await findEvent(E1);
  check(4, 'published E1 on storefront', (await visitor.get('/')).text.includes(e1Name));
  check(4, 'E1 in API with availableSeats 2 and priceCents 10000', e1?.availableSeats === 2 && e1?.priceCents === 10000, JSON.stringify(e1));

  // Step 5
  const P = new Client();
  const pEmail = `flow.${RUN.toLowerCase()}@example.com`;
  const reg = await P.post('/register', { name: 'Participante Fluxo', email: pEmail, password: 'segredo1' });
  check(5, 'new participant registered through the UI', reg.status === 303, `HTTP ${reg.status}`);
  const tBuy = Date.now();
  const sf = await P.post(`/events/${E1}/purchase`, { cardNumber: '4000000000000001' });
  const rowRe = new RegExp(`<td class="event">${e1Name}</td><td class="status" data-status="(\\w+)">([^<]+)</td><td class="code"><code>(\\w+)</code>`);
  const first = (await P.get('/my-tickets')).text.match(rowRe);
  check(5, 'storefront purchase answered and shows pendente in Meus ingressos', sf.status === 303 && first?.[1] === 'pending' && first?.[2] === 'pendente', `HTTP ${sf.status}, ${first?.[2]}`);
  const conf = await poll(async () => {
    const m = (await P.get('/my-tickets')).text.match(rowRe);
    return m?.[1] === 'confirmed' ? m : null;
  }, 5000, 300);
  const C1 = conf.value?.[3];
  check(5, 'ticket confirmado within 5 s (reloading), with event, status and code', conf.ok && Date.now() - tBuy <= 5000 + 300, `after ${since(tBuy)}, code C1=${C1}`);

  // Step 6
  const t6 = Date.now();
  const r2 = await buy(E1, '4000000000000004', 't2@example.com');
  const T2 = r2.json?.ticketId;
  const C2 = r2.json?.code;
  check(6, 'API purchase 0004 -> 202 pending', r2.status === 202 && r2.json?.status === 'pending' && Object.keys(r2.json).join() === 'ticketId,code,status', `${r2.status} ${r2.text}`);
  check(6, 'E1 availableSeats 0', (await findEvent(E1))?.availableSeats === 0);

  // Step 7
  const r7 = await buy(E1, '4000000000000001');
  check(7, 'API purchase before 30 s -> 409 sold_out', r7.status === 409 && r7.json?.error === 'sold_out' && Date.now() - t6 < 30000, `${r7.status} ${r7.text} at ${since(t6)}`);
  check(7, 'storefront shows Ingressos esgotados to the participant', (await P.get(`/events/${E1}`)).text.includes('Ingressos esgotados'));

  // Step 8
  await waitUntil(t6 + 45000);
  const t2 = await ticket(T2);
  check(8, 'T2 declined after 45 s', t2?.status === 'declined', JSON.stringify(t2));
  check(8, 'E1 availableSeats back to 1', (await findEvent(E1))?.availableSeats === 1);
  const r3 = await buy(E1, '4000000000000001');
  const T3 = r3.json?.ticketId;
  const c3 = await poll(async () => (await ticket(T3))?.status === 'confirmed', 5000);
  check(8, 'T3 confirmed within 5 s', r3.status === 202 && c3.ok, `after ${(c3.ms / 1000).toFixed(1)}s`);

  // Step 9
  const low = await A.post(`/organizer/events/${E1}`, eventForm(e1Name, 1, '100,00'));
  check(9, 'reducing E1 capacity to 1 is rejected', low.status === 422 && low.text.includes('A lotação não pode ser menor que as vagas ocupadas'), `HTTP ${low.status}`);
  const edit = await A.post(`/organizer/events/${E1}`, eventForm(e1Name, 3, '150,00'));
  check(9, 'price 150,00 + capacity 3 accepted', edit.status === 303, `HTTP ${edit.status}`);
  const r4 = await buy(E1, '4000000000000001');
  const c4 = await poll(async () => (await ticket(r4.json?.ticketId))?.status === 'confirmed', 5000);
  check(9, 'T4 confirmed', r4.status === 202 && c4.ok);
  const d9 = await dashboard(A, E1);
  check(9, 'E1 dashboard: Confirmados 3, Pendentes 0, Check-ins 0, Vagas 0, Receita R$ 350,00, Estornados 0',
    d9.confirmed === '3' && d9.pending === '0' && d9.checkins === '0' && d9.available === '0' && d9.revenue === 'R$ 350,00' && d9.refunded === '0', fmt(d9));

  // Step 10
  const m1 = await checkin(A, E1, C1);
  const m2 = await checkin(A, E1, C1);
  const m3 = await checkin(A, E1, C2);
  const m4 = await checkin(A, E1, 'ZZZZZZZZ');
  check(10, 'C1 -> Entrada liberada', m1 === 'Entrada liberada', m1);
  check(10, 'C1 again -> Ingresso já utilizado', m2 === 'Ingresso já utilizado', m2);
  check(10, 'C2 -> Ingresso não confirmado', m3 === 'Ingresso não confirmado', m3);
  check(10, 'ZZZZZZZZ -> Ingresso inválido para este evento', m4 === 'Ingresso inválido para este evento', m4);
  const d10 = await dashboard(A, E1);
  check(10, 'dashboard Check-ins 1', d10.checkins === '1', fmt(d10));
  const e1Url = `/organizer/events/${E1}`;

  // Step 11
  const B = new Client();
  await B.login(ORG_B);
  const bList = (await B.get('/organizer')).text;
  check(11, 'organizer B list does not show E1', !bList.includes(e1Name) && !bList.includes(E1));
  const leaks = (text) => text.includes(e1Name) || /data-metric=|checkin-result|Bar do Fluxo/.test(text) || text.includes(C1);
  const bDirect = await B.get(e1Url);
  check(11, 'organizer B opening E1 URL sees no E1 data', !leaks(bDirect.text), `HTTP ${bDirect.status}`);
  const e2Name = `E2 Flow ${RUN}`;
  await createEvent(B, e2Name, 1, '20,00');
  const E2 = (await listEvents()).find((e) => e.name === e2Name)?.id;
  const rC3 = await buy(E2, '4000000000000001');
  const C3 = rC3.json?.code;
  check(11, 'E2 bought via API (C3)', rC3.status === 202 && Boolean(C3), `${E2} ${C3}`);
  const S = new Client();
  await S.login(PARTICIPANT);
  const sDirect = await S.get(e1Url);
  check(11, 'seed participant opening E1 URL sees no E1 data', !leaks(sDirect.text), `HTTP ${sDirect.status}`);
  const vDirect = await visitor.get(e1Url);
  check(11, 'visitor opening E1 URL sees no E1 data', !leaks(vDirect.text), `HTTP ${vDirect.status} -> ${vDirect.location}`);
  const m5 = await checkin(A, E1, C3);
  check(11, 'C3 at E1 check-in -> Ingresso inválido para este evento', m5 === 'Ingresso inválido para este evento', m5);

  // Step 12
  const e3Name = `E3 Flow ${RUN}`;
  await createEvent(A, e3Name, 5, '50,00');
  const E3 = (await listEvents()).find((e) => e.name === e3Name)?.id;
  const t5 = Date.now();
  const r5 = await buy(E3, '4000000000000003');
  const r6 = await buy(E3, '4000000000000001');
  const T5 = r5.json?.ticketId;
  const T6 = r6.json?.ticketId;
  const C6 = r6.json?.code;
  const c6 = await poll(async () => (await ticket(T6))?.status === 'confirmed', 5000);
  check(12, 'T6 confirmed, T5 still pending', c6.ok && (await ticket(T5))?.status === 'pending');
  const cancel = await A.post(`/organizer/events/${E3}/cancel`);
  check(12, 'E3 cancelled before 30 s from T5', [302, 303].includes(cancel.status) && Date.now() - t5 < 30000, `HTTP ${cancel.status} at ${since(t5)}`);

  // Step 13
  check(13, 'E3 absent from storefront', !(await visitor.get('/')).text.includes(e3Name));
  check(13, 'E3 absent from API list', !(await findEvent(E3)));
  const r13 = await buy(E3, '4000000000000001');
  check(13, 'API purchase of E3 -> 404 event_not_available', r13.status === 404 && r13.json?.error === 'event_not_available', `${r13.status} ${r13.text}`);
  const tc = Date.now();
  const fin = await poll(async () => (await ticket(T6))?.status === 'refunded' && (await ticket(T5))?.status === 'cancelled', 10000);
  check(13, 'within 10 s T6 refunded and T5 cancelled', fin.ok, `after ${since(tc)}`);
  const page3 = await A.get(`/organizer/events/${E3}`);
  const edit3 = await A.post(`/organizer/events/${E3}`, eventForm(e3Name, 9, '50,00'));
  check(13, 'E3 management page does not allow editing', !page3.text.includes('id="edit-form"') && edit3.status >= 400, `edit POST HTTP ${edit3.status}`);

  // Step 14
  await waitUntil(t5 + 45000);
  const t5Final = await ticket(T5);
  check(14, 'T5 still cancelled 45 s after its purchase', t5Final?.status === 'cancelled', JSON.stringify(t5Final));
  const m6 = await checkin(A, E3, C6);
  check(14, 'C6 at E3 check-in -> Evento cancelado', m6 === 'Evento cancelado', m6);
  const d14 = await dashboard(A, E3);
  check(14, 'E3 dashboard: 0, 0, 0, 0, R$ 0,00, Estornados 1',
    d14.confirmed === '0' && d14.pending === '0' && d14.checkins === '0' && d14.available === '0' && d14.revenue === 'R$ 0,00' && d14.refunded === '1', fmt(d14));

  // Step 15
  for (const label of ['E4', 'E5']) {
    const name = `${label} Flow ${RUN}`;
    await createEvent(A, name, 5, '10,00');
    const id = (await listEvents()).find((e) => e.name === name)?.id;
    const codes = await Promise.all(
      Array.from({ length: 30 }, (_, i) => buy(id, '4000000000000001', `carga${i + 1}@example.com`).then((r) => r.status)),
    );
    const n202 = codes.filter((c) => c === 202).length;
    const n409 = codes.filter((c) => c === 409).length;
    check(15, `${label}: 30 concurrent API purchases -> 5 x 202, 25 x 409`, n202 === 5 && n409 === 25, `${n202} x 202, ${n409} x 409`);
    const d = await poll(async () => {
      const x = await dashboard(A, id);
      return x.confirmed === '5' && x.available === '0' ? x : null;
    }, 10000, 500);
    check(15, `${label}: dashboard Confirmados 5 and Vagas disponíveis 0 within 10 s`, d.ok, d.value ? fmt(d.value) : 'timeout');
  }

  // Step 16
  const routes = [
    ['GET', '/api/partner/events', undefined],
    ['POST', `/api/partner/events/${E1}/purchases`, { buyerEmail: 'x@example.com', cardNumber: '4000000000000001' }],
    ['GET', `/api/partner/tickets/${T2}`, undefined],
  ];
  for (const [method, path, body] of routes) {
    for (const key of [null, 'chave-errada']) {
      const r = await api(method, path, { key, body });
      check(16, `${method} ${path.replace(/evt_\w+|tkt_\w+/, ':id')} ${key ? 'wrong key' : 'no key'} -> 401 unauthorized`, r.status === 401 && r.text === '{"error":"unauthorized"}', `${r.status} ${r.text}`);
    }
  }
  const bad = await api('POST', `/api/partner/events/${E1}/purchases`, { body: { buyerEmail: 'x@example.com', cardNumber: '123' } });
  check(16, 'cardNumber "123" -> 422 invalid_request', bad.status === 422 && bad.text === '{"error":"invalid_request"}', `${bad.status} ${bad.text}`);
  const nf = await api('GET', '/api/partner/tickets/tkt_inexistente');
  check(16, 'unknown ticketId -> 404 ticket_not_found', nf.status === 404 && nf.text === '{"error":"ticket_not_found"}', `${nf.status} ${nf.text}`);
}

main()
  .catch((err) => {
    check('!', `flow aborted: ${err.message}`, false);
  })
  .finally(() => {
    const failed = results.filter((r) => !r.ok).length;
    console.log(`\n${results.length} checks, ${results.length - failed} passed, ${failed} failed (${since(t0)})`);
    process.exit(failed ? 1 : 0);
  });
