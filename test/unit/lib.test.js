import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newId, newTicketCode, CODE_ALPHABET } from '../../src/lib/ids.js';
import { parseReais, formatBRL } from '../../src/lib/money.js';
import { parseLocalDateTime, toApiDateTime, formatDisplay, toInputValue } from '../../src/lib/time.js';
import { html, raw } from '../../src/lib/html.js';
import { hashPassword, verifyPassword } from '../../src/lib/passwords.js';

test('newId has prefix and is a string', () => {
  const id = newId('evt');
  assert.match(id, /^evt_[a-z2-9]{12}$/);
});

test('ticket codes: 8 chars, alphabet without Z/O/0/I/1/L, effectively unique (R09)', () => {
  assert.ok(!CODE_ALPHABET.includes('Z'));
  const seen = new Set();
  for (let i = 0; i < 20000; i++) {
    const c = newTicketCode();
    assert.match(c, /^[A-HJKMNP-Y2-9]{8}$/);
    seen.add(c);
  }
  assert.equal(seen.size, 20000);
});

test('parseReais accepts brazilian and dotted formats', () => {
  assert.equal(parseReais('100,00'), 10000);
  assert.equal(parseReais('150'), 15000);
  assert.equal(parseReais('20.5'), 2050);
  assert.equal(parseReais('1.500,00'), 150000);
  assert.equal(parseReais('R$ 50,00'), 5000);
  assert.equal(parseReais('0,01'), 1);
  assert.equal(parseReais('abc'), null);
  assert.equal(parseReais(''), null);
  assert.equal(parseReais('-5'), null);
  assert.equal(parseReais('1,234'), null);
});

test('formatBRL', () => {
  assert.equal(formatBRL(35000), 'R$ 350,00');
  assert.equal(formatBRL(0), 'R$ 0,00');
  assert.equal(formatBRL(150000), 'R$ 1.500,00');
});

test('time helpers use -03:00', () => {
  const d = parseLocalDateTime('2026-12-05T21:00');
  assert.equal(d.toISOString(), '2026-12-06T00:00:00.000Z');
  assert.equal(toApiDateTime(d), '2026-12-05T21:00:00-03:00');
  assert.equal(toInputValue(d), '2026-12-05T21:00');
  assert.equal(formatDisplay(d), '05/12/2026 21:00');
  assert.equal(parseLocalDateTime('2026-02-31T10:00'), null);
  assert.equal(parseLocalDateTime('amanhã'), null);
  assert.equal(parseLocalDateTime(undefined), null);
});

test('html escapes interpolations', () => {
  assert.equal(html`<p>${'<b>x</b>'}</p>`.value, '<p>&lt;b&gt;x&lt;/b&gt;</p>');
  assert.equal(html`<p>${raw('<b>x</b>')}</p>`.value, '<p><b>x</b></p>');
  assert.equal(html`<p>${[html`<i>a</i>`, 'b&']}</p>`.value, '<p><i>a</i>b&amp;</p>');
});

test('passwords hash and verify', async () => {
  const h = await hashPassword('segredo1');
  assert.ok(await verifyPassword('segredo1', h));
  assert.ok(!(await verifyPassword('errada', h)));
  assert.ok(!(await verifyPassword('x', 'garbage')));
});
