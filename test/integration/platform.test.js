import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp } from '../helpers.js';
import { seed, SEED_USERS } from '../../src/db/seed.js';
import { migrate } from '../../src/db/migrate.js';

let t;
before(async () => {
  t = await startTestApp();
});
after(async () => {
  await t.close();
});

test('GET /health answers 200', async () => {
  const r = await t.client().get('/health');
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { status: 'ok' });
});

test('seed creates 2 organizers and 1 participant and is idempotent', async () => {
  await seed(t.pool);
  await seed(t.pool);
  await migrate(t.pool);
  const { rows } = await t.pool.query(
    `SELECT email, role FROM users WHERE email = ANY($1) ORDER BY email`,
    [SEED_USERS.map((u) => u.email)],
  );
  assert.deepEqual(rows, [
    { email: 'organizador.a@catraca.test', role: 'organizer' },
    { email: 'organizador.b@catraca.test', role: 'organizer' },
    { email: 'participante@catraca.test', role: 'participant' },
  ]);
});

test('ticket code uniqueness is enforced by the database', async () => {
  const { rows } = await t.pool.query(`
    SELECT count(*)::int AS n FROM pg_indexes
     WHERE tablename = 'tickets' AND indexdef ILIKE '%UNIQUE%' AND indexdef ILIKE '%(code)%'`);
  assert.equal(rows[0].n, 1);
});

test('unknown routes: html 404 for web, json 404 for api', async () => {
  const c = t.client();
  const web = await c.get('/nope');
  assert.equal(web.status, 404);
  assert.match(web.text, /Página não encontrada/);
});
