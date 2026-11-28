// Shared test harness (F01): in-process app against the gates database + cookie-aware client.
import { loadConfig } from '../src/config.js';
import { createPool } from '../src/db/pool.js';
import { migrate } from '../src/db/migrate.js';
import { seed, SEED_PASSWORD } from '../src/db/seed.js';
import { createApp } from '../src/app.js';
import { startBackground } from '../src/background.js';

export { SEED_PASSWORD };
export const SEED = {
  organizerA: 'organizador.a@catraca.test',
  organizerB: 'organizador.b@catraca.test',
  participant: 'participante@catraca.test',
};

/** Starts migrations, seed, background workers and an HTTP server on a random port. */
export async function startTestApp({ background = true } = {}) {
  const config = loadConfig();
  const pool = createPool(config.databaseUrl, { max: 30 });
  await migrate(pool);
  await seed(pool);
  const bg = background ? startBackground({ pool, config }) : { stop: async () => {} };
  const app = createApp({ pool, config });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  return {
    pool,
    config,
    baseUrl,
    client: () => new Client(baseUrl),
    async close() {
      await bg.stop();
      await new Promise((r) => server.close(r));
      await pool.end();
    },
  };
}

/** Minimal browser-like client: keeps cookies, does not follow redirects. */
export class Client {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.cookies = new Map();
  }

  cookieHeader() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  }

  async request(method, path, { form, json, headers = {}, body } = {}) {
    const h = { ...headers };
    if (this.cookies.size) h.cookie = this.cookieHeader();
    let payload = body;
    if (form) {
      h['content-type'] = 'application/x-www-form-urlencoded';
      payload = new URLSearchParams(form).toString();
    } else if (json !== undefined) {
      h['content-type'] = 'application/json';
      payload = JSON.stringify(json);
    }
    const res = await fetch(this.baseUrl + path, { method, headers: h, body: payload, redirect: 'manual' });
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair] = c.split(';');
      const idx = pair.indexOf('=');
      const name = pair.slice(0, idx).trim();
      const value = pair.slice(idx + 1).trim();
      if (value === '' || /max-age=0/i.test(c) || /expires=thu, 01 jan 1970/i.test(c)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    const text = await res.text();
    return { status: res.status, headers: res.headers, text, location: res.headers.get('location'), json: safeJson(text) };
  }

  get(path, opts) {
    return this.request('GET', path, opts);
  }

  post(path, opts) {
    return this.request('POST', path, opts);
  }

  async login(email, password = SEED_PASSWORD) {
    const r = await this.post('/login', { form: { email, password } });
    if (r.status !== 302 && r.status !== 303) throw new Error(`login failed for ${email}: ${r.status}`);
    return r;
  }
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Polls fn until it returns truthy or the timeout expires. */
export async function waitFor(fn, { timeoutMs = 5000, intervalMs = 25 } = {}) {
  const start = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - start > timeoutMs) throw new Error('waitFor timed out');
    await sleep(intervalMs);
  }
}

let counter = 0;
export function uniqueEmail(prefix = 'user') {
  counter += 1;
  return `${prefix}.${Date.now()}.${process.pid}.${counter}@example.com`;
}

/** "YYYY-MM-DDTHH:MM" at -03:00, `days` from now. */
export function localDateTime(days) {
  const d = new Date(Date.now() + days * 86400000 - 3 * 3600000);
  return d.toISOString().slice(0, 16);
}
