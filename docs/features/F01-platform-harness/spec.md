# F01 — Platform & Harness · Spec

PRD: [../../prd.md#f01--platform--harness](../../prd.md) · Rules: R09 (code generator) · Wave W1

## Decisions

| Topic | Decision | Why |
|---|---|---|
| Runtime | Node.js 22 (ESM, plain JavaScript, no build step) | evaluator host already has Node LTS; no transpiler keeps agents fast |
| Web framework | Express 4 + server-rendered HTML (tagged template `html\`\`` with auto-escaping) | minimal surface, no SPA build, forms work with `curl` |
| Database | PostgreSQL 16 (container) | row locks (`SELECT … FOR UPDATE`) give a provable capacity guarantee (R07) |
| Driver | `pg` (node-postgres) pool, max 20 connections | |
| Passwords | `crypto.scrypt` with random salt (`scrypt$<salt>$<hash>`) | no native dependency |
| IDs | `evt_`, `tkt_`, `usr_`, `chg_` + 12 base32 chars (`crypto.randomBytes`) | IDs are strings (API contract) |
| Ticket code | 8 chars from `ABCDEFGHJKMNPQRSTUVWXY23456789` (no Z/O/0/I/1/L); `UNIQUE` constraint + retry | `ZZZZZZZZ` can never be a valid code (evaluator step 10) |
| Time | product offset fixed at `-03:00`; forms use `datetime-local` (`YYYY-MM-DDTHH:MM`) interpreted at `-03:00`; API prints `YYYY-MM-DDTHH:MM:SS-03:00` | brief allows any time zone |
| Money | integer cents; `parseReais` accepts `100`, `100,00`, `100.00`, `1.500,00`, `R$ 100,00`; `formatBRL(35000)` → `R$ 350,00` | |
| Ports | one container port 3000 published as `${CATRACA_PORT:-3000}`; Postgres **not** published | fewer host conflicts; `down` leaves no port |
| Compose | project `name: catraca`; services `db` (healthcheck `pg_isready`, named volume `catraca-db`) and `app` (healthcheck `GET /health`, `depends_on: db healthy`) | `docker compose up -d --build --wait` returns only when healthy |
| Startup | `node src/server.js` → run `schema.sql` (idempotent `CREATE … IF NOT EXISTS`) → run seed → start gateway worker → listen | no extra step after `up` |
| Seed | upsert by e-mail (`ON CONFLICT (email) DO UPDATE SET name, role, password_hash`) | re-runnable without error, credentials always valid |
| Gates | `docker compose -p catraca-gates -f docker-compose.gates.yml up --build --abort-on-container-exit --exit-code-from gates`, then `down -v`; runner does `node scripts/check-syntax.mjs && node --test --test-concurrency=1 test/` | runs from any host with Docker, does not touch the product stack or its ports |
| Line endings | `.gitattributes` forces LF | scripts must run on Linux/macOS |

## Data model (`src/db/schema.sql`)

- `users(id, name, email UNIQUE, password_hash, role CHECK in ('participant','organizer'), created_at)`
- `sessions(token PK, user_id → users, created_at, expires_at)`
- `events(id, organizer_id → users, name, venue, starts_at timestamptz, capacity int CHECK ≥ 1, price_cents int CHECK > 0, status CHECK in ('draft','published','cancelled') DEFAULT 'draft', created_at, updated_at, published_at, cancelled_at)`
- `tickets(id, event_id → events, code UNIQUE, channel CHECK in ('storefront','partner'), user_id NULL → users, buyer_email, card_last4, price_cents, status CHECK in ('pending','confirmed','declined','cancelled','refunded') DEFAULT 'pending', checked_in bool DEFAULT false, checked_in_at, created_at, updated_at)`; index `(event_id, status)`
- `gateway_charges(id, ticket_id UNIQUE → tickets, outcome CHECK in ('approved','declined'), respond_at, delivered_at NULL, created_at)`; partial index on `respond_at WHERE delivered_at IS NULL`

## Configuration (`src/config.js`)

| Env var | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | HTTP port inside the container |
| `DATABASE_URL` | `postgres://catraca:catraca@db:5432/catraca` | |
| `PARTNER_API_KEY` | `catraca-partner-key-2026` | partner key (documented in README) |
| `GATEWAY_FAST_MIN_MS` / `GATEWAY_FAST_MAX_MS` | `2000` / `4300` | 2–5 s window (margin for polling + reload) |
| `GATEWAY_SLOW_MIN_MS` / `GATEWAY_SLOW_MAX_MS` | `30500` / `39500` | 30–40 s window |
| `GATEWAY_POLL_MS` | `200` | worker polling interval |

## Seed accounts

| Role | Name | E-mail | Password |
|---|---|---|---|
| Organizer A | Organizadora A | `organizador.a@catraca.test` | `catraca123` |
| Organizer B | Organizador B | `organizador.b@catraca.test` | `catraca123` |
| Participant | Participante Seed | `participante@catraca.test` | `catraca123` |

## Files

`package.json`, `package-lock.json`, `Dockerfile`, `.dockerignore`, `.gitattributes`, `.gitignore`,
`docker-compose.yml`, `docker-compose.gates.yml`, `scripts/{up,down,gates,check-syntax}.mjs`,
`src/{server,app,config}.js`, `src/db/{pool,migrate,seed}.js`, `src/db/schema.sql`,
`src/lib/{ids,money,time,html,passwords}.js`, `test/helpers.js`, `test/unit/lib.test.js`,
`test/integration/platform.test.js`, `AGENTS.md`, `CLAUDE.md`.
