import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, SEED, uniqueEmail } from '../helpers.js';

let t;
before(async () => {
  t = await startTestApp();
});
after(async () => {
  await t.close();
});

test('register creates a signed-in participant (F02-AC1)', async () => {
  const c = t.client();
  const email = uniqueEmail('ana');
  const r = await c.post('/register', { form: { name: 'Ana', email, password: 'segredo1' } });
  assert.equal(r.status, 303);
  assert.ok(c.cookies.get('catraca_sid'));
  const home = await c.get('/');
  assert.match(home.text, /Ana/);
  assert.match(home.text, /Meus ingressos/);
  assert.doesNotMatch(home.text, /Área do organizador/);
  const { rows } = await t.pool.query('SELECT role FROM users WHERE email = $1', [email]);
  assert.equal(rows[0].role, 'participant');
});

test('register validation and duplicate e-mail (F02-AC1)', async () => {
  const email = uniqueEmail('dup');
  await t.client().post('/register', { form: { name: 'Dup', email, password: 'segredo1' } });
  const cases = [
    [{ name: 'Dup', email, password: 'segredo1' }, /E-mail já cadastrado/],
    [{ name: 'X', email: 'nope', password: 'segredo1' }, /e-mail válido/],
    [{ name: 'X', email: uniqueEmail(), password: '123' }, /pelo menos 6/],
    [{ email: uniqueEmail(), password: 'segredo1' }, /Informe o nome/],
  ];
  for (const [form, msg] of cases) {
    const c = t.client();
    const r = await c.post('/register', { form });
    assert.equal(r.status, 422);
    assert.match(r.text, msg);
    assert.equal(c.cookies.size, 0);
  }
});

test('registration can never create an organizer (R13)', async () => {
  const c = t.client();
  await c.post('/register', { form: { name: 'X', email: uniqueEmail(), password: 'segredo1', role: 'organizer' } });
  const r = await c.get('/organizer');
  assert.equal(r.status, 403);
});

test('seed accounts log in and are redirected by role (XF-01, F02-AC2)', async () => {
  for (const [email, target] of [[SEED.organizerA, '/organizer'], [SEED.organizerB, '/organizer'], [SEED.participant, '/']]) {
    const c = t.client();
    const r = await c.login(email);
    assert.equal(r.location, target);
  }
});

test('wrong credentials (F02-AC2)', async () => {
  const c = t.client();
  const r = await c.post('/login', { form: { email: SEED.organizerA, password: 'errada' } });
  assert.equal(r.status, 401);
  assert.match(r.text, /E-mail ou senha inválidos/);
  assert.equal(c.cookies.size, 0);
});

test('logout invalidates the session (F02-AC3)', async () => {
  const c = t.client();
  await c.login(SEED.organizerA);
  const old = c.cookies.get('catraca_sid');
  assert.equal((await c.get('/organizer')).status, 200);
  await c.post('/logout');
  const replay = t.client();
  replay.cookies.set('catraca_sid', old);
  const r = await replay.get('/organizer');
  assert.equal(r.status, 302);
  assert.equal(r.location, '/login');
});

test('organizer area guarded for visitor and participant (F02-AC4, R13)', async () => {
  const visitor = t.client();
  for (const path of ['/organizer', '/organizer/events/new', '/organizer/events/evt_x']) {
    const r = await visitor.get(path);
    assert.equal(r.status, 302, path);
    assert.equal(r.location, '/login');
  }
  const p = t.client();
  await p.login(SEED.participant);
  for (const path of ['/organizer', '/organizer/events/evt_x']) {
    const r = await p.get(path);
    assert.equal(r.status, 403);
    assert.match(r.text, /Acesso restrito a organizadores/);
  }
  const post = await p.post('/organizer/events', { form: { name: 'x' } });
  assert.equal(post.status, 403);
});
