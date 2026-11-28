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

const form = (patch = {}) => ({ name: 'Show', venue: 'Bar', startsAt: localDateTime(30), capacity: '20', price: '100,00', ...patch });

async function newEvent(org = a, patch) {
  const r = await org.post('/organizer/events', { form: form(patch) });
  const id = r.location.split('/').pop();
  assert.equal((await org.post(`/organizer/events/${id}/publish`)).status, 303);
  return id;
}

const statusOf = async (id) => (await t.pool.query('SELECT status FROM tickets WHERE id = $1', [id])).rows[0].status;
const rowOf = async (id) => (await t.pool.query('SELECT status, checked_in, checked_in_at FROM tickets WHERE id = $1', [id])).rows[0];

/** Buys through F04's single purchase path. `hold` keeps the ticket pending (gateway answer pushed 1 h ahead). */
async function buy(eventId, { card = '4000000000000001', channel = 'storefront', hold = false } = {}) {
  const r = await purchaseTicket(t.pool, t.config, { eventId, channel, buyerEmail: uniqueEmail('ci'), cardNumber: card });
  assert.ok(r.ticket, `purchase failed: ${r.error}`);
  if (hold) await t.pool.query("UPDATE gateway_charges SET respond_at = now() + interval '1 hour' WHERE ticket_id = $1", [r.ticket.id]);
  return r.ticket;
}

async function confirmed(eventId, opts) {
  const ticket = await buy(eventId, opts);
  await waitFor(async () => (await statusOf(ticket.id)) === 'confirmed');
  return ticket;
}

async function declined(eventId) {
  const ticket = await buy(eventId, { card: '4000000000000002' });
  await waitFor(async () => (await statusOf(ticket.id)) === 'declined');
  return ticket;
}

// Cancellation (F07) is built in parallel: simulate a cancelled event directly in the database.
const cancelEvent = (id) => t.pool.query("UPDATE events SET status = 'cancelled' WHERE id = $1", [id]);

const postCheckin = (client, eventId, code) => client.post(`/organizer/events/${eventId}/checkin`, { form: { code } });
const resultOf = (r) => r.text.match(/<p id="checkin-result">([^<]*)<\/p>/)?.[1];

test('management page shows the check-in form (R04, XF-08)', async () => {
  const id = await newEvent();
  const r = await a.get(`/organizer/events/${id}`);
  assert.equal(r.status, 200);
  assert.match(r.text, new RegExp(`action="/organizer/events/${id}/checkin"`));
  assert.match(r.text, /name="code"/);
  assert.doesNotMatch(r.text, /checkin-result/);
});

test('Entrada liberada then Ingresso já utilizado; status kept, flag set (R10, F06-AC1, AC2)', async () => {
  const id = await newEvent();
  const ticket = await confirmed(id);
  const first = await postCheckin(a, id, ticket.code);
  assert.equal(first.status, 200);
  assert.match(first.text, /<p id="checkin-result">Entrada liberada<\/p>/);
  const row = await rowOf(ticket.id);
  assert.equal(row.status, 'confirmed');
  assert.equal(row.checked_in, true);
  assert.ok(row.checked_in_at);
  const second = await postCheckin(a, id, ticket.code);
  assert.equal(second.status, 200);
  assert.equal(resultOf(second), 'Ingresso já utilizado');
  const after = await rowOf(ticket.id);
  assert.equal(after.status, 'confirmed');
  assert.equal(after.checked_in_at.getTime(), row.checked_in_at.getTime());
});

test('code is trimmed and case-insensitive', async () => {
  const id = await newEvent();
  const ticket = await confirmed(id);
  assert.equal(resultOf(await postCheckin(a, id, `  ${ticket.code.toLowerCase()} `)), 'Entrada liberada');
});

test('Ingresso não confirmado for pending, declined and refunded tickets (R10)', async () => {
  const id = await newEvent();
  const pending = await buy(id, { card: '4000000000000004', hold: true });
  assert.equal(resultOf(await postCheckin(a, id, pending.code)), 'Ingresso não confirmado');
  const dec = await declined(id);
  assert.equal(resultOf(await postCheckin(a, id, dec.code)), 'Ingresso não confirmado');
  const refunded = await confirmed(id);
  await t.pool.query("UPDATE tickets SET status = 'refunded' WHERE id = $1", [refunded.id]);
  assert.equal(resultOf(await postCheckin(a, id, refunded.code)), 'Ingresso não confirmado');
  for (const tk of [pending, dec, refunded]) assert.equal((await rowOf(tk.id)).checked_in, false);
  assert.equal(await statusOf(pending.id), 'pending');
});

test('Ingresso inválido para este evento: unknown code, empty code, code of another event (R10)', async () => {
  const id = await newEvent();
  const other = await newEvent(b);
  const foreign = await confirmed(other);
  assert.equal(resultOf(await postCheckin(a, id, 'ZZZZZZZZ')), 'Ingresso inválido para este evento');
  assert.equal(resultOf(await postCheckin(a, id, '')), 'Ingresso inválido para este evento');
  assert.equal(resultOf(await postCheckin(a, id, foreign.code)), 'Ingresso inválido para este evento');
  assert.equal((await rowOf(foreign.id)).checked_in, false);
});

test('Evento cancelado for a ticket of a cancelled event; form stays available (R10)', async () => {
  const id = await newEvent();
  const ticket = await confirmed(id);
  await cancelEvent(id);
  const page = await a.get(`/organizer/events/${id}`);
  assert.match(page.text, /name="code"/);
  const r = await postCheckin(a, id, ticket.code);
  assert.equal(r.status, 200);
  assert.equal(resultOf(r), 'Evento cancelado');
  assert.equal((await rowOf(ticket.id)).checked_in, false);
});

test('order: other-event code on cancelled event is invalid', async () => {
  const id = await newEvent();
  const other = await newEvent();
  const foreign = await confirmed(other);
  await cancelEvent(id);
  assert.equal(resultOf(await postCheckin(a, id, foreign.code)), 'Ingresso inválido para este evento');
  assert.equal(resultOf(await postCheckin(a, id, 'ZZZZZZZZ')), 'Ingresso inválido para este evento');
  assert.equal((await rowOf(foreign.id)).checked_in, false);
});

test('order: cancelled wins over not confirmed and used', async () => {
  // Before ticket statuses change: cancelled event beats "used" and "not confirmed".
  const id = await newEvent();
  const used = await confirmed(id);
  assert.equal(resultOf(await postCheckin(a, id, used.code)), 'Entrada liberada');
  const pending = await buy(id, { card: '4000000000000004', hold: true });
  const dec = await declined(id);
  await cancelEvent(id);
  for (const code of [used.code, pending.code, dec.code]) {
    assert.equal(resultOf(await postCheckin(a, id, code)), 'Evento cancelado');
  }
  // After the simulated cancellation effect (F07): confirmed -> refunded, pending -> cancelled.
  await t.pool.query("UPDATE tickets SET status = 'refunded' WHERE id = $1", [used.id]);
  await t.pool.query("UPDATE tickets SET status = 'cancelled' WHERE id = $1", [pending.id]);
  for (const code of [used.code, pending.code, dec.code]) {
    assert.equal((await checkIn(t.pool, id, code)).message, 'Evento cancelado');
  }
});

test('concurrent check-ins of one code allow exactly one entry', async () => {
  const id = await newEvent();
  const ticket = await confirmed(id);
  const results = await Promise.all(Array.from({ length: 10 }, () => postCheckin(a, id, ticket.code)));
  const messages = results.map(resultOf);
  assert.equal(messages.filter((m) => m === 'Entrada liberada').length, 1);
  assert.equal(messages.filter((m) => m === 'Ingresso já utilizado').length, 9);
  const direct = await Promise.all(Array.from({ length: 10 }, () => checkIn(t.pool, id, ticket.code)));
  assert.ok(direct.every((r) => r.result === 'used'));
  assert.equal((await rowOf(ticket.id)).checked_in, true);
});

test('check-in accepts partner-channel codes', async () => {
  const id = await newEvent();
  const ticket = await confirmed(id, { channel: 'partner' });
  assert.equal(ticket.channel, 'partner');
  assert.equal(resultOf(await postCheckin(a, id, ticket.code)), 'Entrada liberada');
  assert.equal(resultOf(await postCheckin(a, id, ticket.code)), 'Ingresso já utilizado');
  const row = await rowOf(ticket.id);
  assert.equal(row.status, 'confirmed');
  assert.equal(row.checked_in, true);
  const pending = await buy(id, { channel: 'partner', card: '4000000000000004', hold: true });
  assert.equal(resultOf(await postCheckin(a, id, pending.code)), 'Ingresso não confirmado');
});

test('another organizer gets 404 and no message; ticket unchanged (R13, XF-08)', async () => {
  const id = await newEvent();
  const ticket = await confirmed(id);
  const r = await postCheckin(b, id, ticket.code);
  assert.equal(r.status, 404);
  assert.match(r.text, /Evento não encontrado/);
  assert.doesNotMatch(r.text, /checkin-result|Entrada liberada/);
  assert.equal((await rowOf(ticket.id)).checked_in, false);
  assert.equal((await postCheckin(a, 'evt_does_not_exist', ticket.code)).status, 404);
});

test('visitors and participants cannot post check-ins (R13)', async () => {
  const id = await newEvent();
  const ticket = await confirmed(id);
  const visitor = await postCheckin(t.client(), id, ticket.code);
  assert.ok([302, 303].includes(visitor.status));
  const p = t.client();
  await p.login(SEED.participant);
  assert.equal((await postCheckin(p, id, ticket.code)).status, 403);
  assert.equal((await rowOf(ticket.id)).checked_in, false);
});
