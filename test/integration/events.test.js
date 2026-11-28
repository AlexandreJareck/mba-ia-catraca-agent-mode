import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, SEED, localDateTime } from '../helpers.js';
import { withTransaction } from '../../src/db/pool.js';
import { lockEvent } from '../../src/events/service.js';
import { seatCounts } from '../../src/events/seats.js';
import { newId, newTicketCode } from '../../src/lib/ids.js';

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

const form = (patch = {}) => ({ name: 'E1 Show', venue: 'Bar do Zé', startsAt: localDateTime(30), capacity: '2', price: '100,00', ...patch });

async function createEvent(client, patch) {
  const r = await client.post('/organizer/events', { form: form(patch) });
  assert.equal(r.status, 303, r.text);
  const id = r.location.split('/').pop();
  assert.match(id, /^evt_/);
  return id;
}

async function insertTicket(eventId, status) {
  await t.pool.query(
    `INSERT INTO tickets (id, event_id, code, channel, price_cents, status) VALUES ($1, $2, $3, 'partner', 10000, $4)`,
    [newId('tkt'), eventId, newTicketCode(), status],
  );
}

test('create valid event: draft, cents, own management URL (F03-AC1, AC2, AC6, XF-02)', async () => {
  const id = await createEvent(a);
  const { rows } = await t.pool.query('SELECT * FROM events WHERE id = $1', [id]);
  assert.equal(rows[0].status, 'draft');
  assert.equal(rows[0].price_cents, 10000);
  assert.equal(rows[0].organizer_id, 'usr_organizer_a');
  const page = await a.get(`/organizer/events/${id}`);
  assert.equal(page.status, 200);
  assert.match(page.text, /id="event-name">E1 Show</);
  assert.match(page.text, /Rascunho/);
  assert.match(page.text, /id="edit-form"/);
  assert.match(page.text, /id="publish-form"/);
  const list = await a.get('/organizer');
  assert.match(list.text, new RegExp(id));
});

test('past start date and other R01 violations are rejected on create (F03-AC1)', async () => {
  const before = (await t.pool.query('SELECT count(*)::int n FROM events')).rows[0].n;
  for (const patch of [{ startsAt: localDateTime(-1) }, { capacity: '0' }, { capacity: '1.5' }, { price: '0' }, { name: '' }, { venue: '' }]) {
    const r = await a.post('/organizer/events', { form: form(patch) });
    assert.equal(r.status, 422, JSON.stringify(patch));
  }
  const past = await a.post('/organizer/events', { form: form({ startsAt: localDateTime(-1) }) });
  assert.match(past.text, /A data de início precisa estar no futuro/);
  const after = (await t.pool.query('SELECT count(*)::int n FROM events')).rows[0].n;
  assert.equal(after, before);
});

test('edit re-applies R01 including future date (F03-AC3)', async () => {
  const id = await createEvent(a);
  const r = await a.post(`/organizer/events/${id}`, { form: form({ startsAt: localDateTime(-1) }) });
  assert.equal(r.status, 422);
  assert.match(r.text, /A data de início precisa estar no futuro/);
  const ok = await a.post(`/organizer/events/${id}`, { form: form({ name: 'Renamed', price: '150,00' }) });
  assert.equal(ok.status, 303);
  const { rows } = await t.pool.query('SELECT name, price_cents FROM events WHERE id = $1', [id]);
  assert.deepEqual(rows[0], { name: 'Renamed', price_cents: 15000 });
});

test('capacity cannot go below occupied seats; increase accepted (F03-AC4, R03)', async () => {
  const id = await createEvent(a, { capacity: '2' });
  await a.post(`/organizer/events/${id}/publish`);
  await insertTicket(id, 'pending');
  await insertTicket(id, 'confirmed');
  await insertTicket(id, 'declined'); // does not occupy
  const low = await a.post(`/organizer/events/${id}`, { form: form({ capacity: '1' }) });
  assert.equal(low.status, 422);
  assert.match(low.text, /A lotação não pode ser menor que as vagas ocupadas/);
  const same = await a.post(`/organizer/events/${id}`, { form: form({ capacity: '2' }) });
  assert.equal(same.status, 303);
  const up = await a.post(`/organizer/events/${id}`, { form: form({ capacity: '3' }) });
  assert.equal(up.status, 303);
  assert.equal((await t.pool.query('SELECT capacity FROM events WHERE id = $1', [id])).rows[0].capacity, 3);
});

test('publish only drafts (F03-AC5)', async () => {
  const id = await createEvent(a);
  const first = await a.post(`/organizer/events/${id}/publish`);
  assert.equal(first.status, 303);
  const page = await a.get(`/organizer/events/${id}`);
  assert.match(page.text, /data-status="published"/);
  const again = await a.post(`/organizer/events/${id}/publish`);
  assert.equal(again.status, 409);
  await t.pool.query(`UPDATE events SET status = 'cancelled' WHERE id = $1`, [id]);
  const cancelled = await a.post(`/organizer/events/${id}/publish`);
  assert.equal(cancelled.status, 409);
  const edit = await a.post(`/organizer/events/${id}`, { form: form() });
  assert.equal(edit.status, 409);
  assert.match(edit.text, /Evento cancelado não pode ser editado/);
});

test('organizer isolation on list, GET and POST (F03-AC7, R13)', async () => {
  const id = await createEvent(a, { name: 'Segredo de A', venue: 'Local secreto' });
  const list = await b.get('/organizer');
  assert.doesNotMatch(list.text, /Segredo de A/);
  assert.doesNotMatch(list.text, new RegExp(id));
  for (const r of [
    await b.get(`/organizer/events/${id}`),
    await b.post(`/organizer/events/${id}`, { form: form({ name: 'Hack' }) }),
    await b.post(`/organizer/events/${id}/publish`),
  ]) {
    assert.equal(r.status, 404);
    assert.match(r.text, /Evento não encontrado/);
    assert.doesNotMatch(r.text, /Segredo de A|Local secreto/);
  }
  const { rows } = await t.pool.query('SELECT name, status FROM events WHERE id = $1', [id]);
  assert.deepEqual(rows[0], { name: 'Segredo de A', status: 'draft' });
});

test('participant and visitor cannot reach the management page (XF-03, R13)', async () => {
  const id = await createEvent(a, { name: 'Privado A' });
  const p = t.client();
  await p.login(SEED.participant);
  const rp = await p.get(`/organizer/events/${id}`);
  assert.equal(rp.status, 403);
  assert.doesNotMatch(rp.text, /Privado A/);
  const rv = await t.client().get(`/organizer/events/${id}`);
  assert.equal(rv.status, 302);
  assert.equal(rv.location, '/login');
});

test('capacity edit racing purchases never exceeds capacity (R03, R07)', async () => {
  for (let round = 0; round < 5; round++) {
    const id = await createEvent(a, { capacity: '5' });
    await a.post(`/organizer/events/${id}/publish`);
    // Simulated purchases with the same locking protocol as F04's purchase path.
    const purchase = () =>
      withTransaction(t.pool, async (client) => {
        const ev = await lockEvent(client, id);
        const c = await seatCounts(client, id);
        if (c.occupied >= ev.capacity) return false;
        await client.query(
          `INSERT INTO tickets (id, event_id, code, channel, price_cents) VALUES ($1, $2, $3, 'partner', 10000)`,
          [newId('tkt'), id, newTicketCode()],
        );
        return true;
      });
    const edits = ['3', '2', '6', '4', '1'].map((cap) => a.post(`/organizer/events/${id}`, { form: form({ capacity: cap }) }));
    const results = await Promise.all([...Array.from({ length: 20 }, purchase), ...edits]);
    const { rows } = await t.pool.query('SELECT capacity FROM events WHERE id = $1', [id]);
    const counts = await seatCounts(t.pool, id);
    assert.ok(counts.occupied <= rows[0].capacity, `occupied ${counts.occupied} > capacity ${rows[0].capacity}`);
    const accepted = results.slice(0, 20).filter(Boolean).length;
    assert.equal(accepted, counts.occupied);
  }
});
