# Catraca — Product Requirements Document

Source of truth: [brief.md](brief.md) (rules R01–R13, gateway table, partner API contract,
acceptance criteria, evaluator workflow). This PRD splits the brief into features with explicit
interfaces (**Provides / Consumes**), a dependency graph, waves and acceptance criteria.
Every criterion cites the rules it proves. Literal texts (UI messages, API values) are copied from
the brief and must not be paraphrased.

## 1. Product summary

Catraca sells tickets for small events. Four roles:

| Role | How it authenticates | What it does |
|---|---|---|
| Visitor | none | sees the storefront (`/`) and event pages |
| Participant | self-registration (name, e-mail, password), sign-in, sign-out | buys tickets on the storefront, sees "Meus ingressos" |
| Organizer | accounts created by the seed only | creates and operates **own** events on the management page |
| Partner | `X-Api-Key` header | lists events, buys and looks up tickets via the partner API |

Ticket statuses (UI label → API value): pendente → `pending`, confirmado → `confirmed`,
recusado → `declined`, cancelado → `cancelled`, estornado → `refunded`. Check-in is the separate
boolean `checkedIn`, never a status.

## 2. Shared technical decisions (binding for every feature)

- **Stack**: Node.js 22 (ESM JavaScript) + Express 4, server-rendered HTML, PostgreSQL 16. Everything
  runs in Docker Compose; the host only needs Docker, Git and Node.js LTS.
- **One HTTP server** serves the web product and the partner API: `$WEB = $API = http://localhost:3000`.
- **Data model** (owned by F01, `src/db/schema.sql`): `users`, `sessions`, `events`, `tickets`,
  `gateway_charges`. Money is stored as integer cents; dates as `timestamptz`; the product time zone
  is fixed at `-03:00` (America/Sao_Paulo, no DST).
- **Seat accounting (R05)** is computed from `tickets` (never a cached counter):
  `occupied = count(status in (pending, confirmed))`, `available = cancelled ? 0 : capacity − occupied`.
- **Concurrency (R07, R03, R11)**: every operation that reads seats and then writes (purchase,
  capacity edit, cancellation) runs inside a transaction that first takes `SELECT … FOR UPDATE` on
  the event row, so all of them are serialized per event.
- **Gateway**: simulated, asynchronous, persisted in `gateway_charges` and delivered by a worker; a
  response only changes a ticket that is still `pending` (conditional update).

## 3. Features

### F01 — Platform & Harness

**Responsibilities**: repository harness (start/stop/gates commands), Docker images and Compose
files, PostgreSQL schema and migration, idempotent seed, configuration, shared libraries, HTTP app
skeleton and test harness, `AGENTS.md`.

**Provides**
- `npm run up` / `npm run down` / `npm run gates` (`scripts/up.mjs`, `scripts/down.mjs`, `scripts/gates.mjs`).
- `src/config.js` (`port`, `databaseUrl`, `partnerApiKey`, `gateway` delay windows).
- `src/db/pool.js` (`createPool`, `withTransaction(pool, fn)`, `waitForDatabase`), `src/db/schema.sql`, `src/db/migrate.js`, `src/db/seed.js`.
- `src/lib/ids.js` (`newId(prefix)`, `newTicketCode()`), `src/lib/money.js` (`parseReais`, `formatBRL`),
  `src/lib/time.js` (`parseLocalDateTime`, `toApiDateTime`, `formatDisplay`, `toInputValue`),
  `src/lib/html.js` (`html` tagged template with escaping, `layout()`), `src/lib/passwords.js`.
- `src/app.js` (`createApp({ pool, config })`, mounting point for every router), `GET /health`.
- `test/helpers.js` (start an in-process app against the gates database, cookie-aware HTTP client).

**Consumes**: nothing.

**Acceptance criteria**
- **F01-AC1** From a clean clone, `npm run up` (single command) makes `$WEB/health` answer `200` with the seed loaded (seed accounts exist) and no other step.
- **F01-AC2** `npm run down` stops everything `up` started: no container of the project keeps running and port 3000 does not answer.
- **F01-AC3** `npm run up` after `npm run down` succeeds; the seed runs again without error and does not duplicate accounts.
- **F01-AC4** `npm run gates` runs the automated test suite (in containers) and exits `0`.
- **F01-AC5** Default mode starts with no payment key or external credential of any kind.
- **F01-AC6** `AGENTS.md` (root) lists the up/down/gates commands, project rules and the artifact map; `CLAUDE.md` points to `AGENTS.md`.
- **F01-AC7** `newTicketCode()` produces 8-character codes from an alphabet without `Z`, `O`, `0`, `I`, `1`, `L` (so `ZZZZZZZZ` never exists) and the database enforces code uniqueness (R09).

### F02 — Accounts & Access

**Responsibilities**: participant registration, sign-in and sign-out for participants and seeded
organizers, DB-backed sessions, role guards for the organizer area.

**Provides**
- Pages/routes: `GET/POST /register`, `GET/POST /login`, `POST /logout`.
- Middleware (`src/auth/middleware.js`): `loadSession` (sets `req.user = { id, name, email, role }` or `null`),
  `requireParticipant`, `requireOrganizer` (visitor → `302 /login`; participant → `403` page without data).
- Navigation bar showing the signed-in user and the links allowed for the role.
- `src/auth/same-origin.js`: `rejectCrossSite`, mounted for every web (non-`/api`) request: a state-changing form POST coming from another site gets `403` before any route runs (post-delivery review hardening).

**Consumes**: F01 (schema `users`/`sessions`, seed accounts, `passwords`, `layout`).

**Acceptance criteria**
- **F02-AC1** `/register` with name, valid e-mail and password (≥ 6 chars) creates a **participant** and signs it in; duplicate e-mail and missing/invalid fields are rejected with a message. There is no way to create an organizer (R13).
- **F02-AC2** `/login` with valid credentials starts a session (HttpOnly cookie); wrong credentials show `E-mail ou senha inválidos` and start no session.
- **F02-AC3** `POST /logout` ends the session; the old cookie no longer authenticates.
- **F02-AC4** Visitor opening any `/organizer` URL is redirected to `/login` and sees no organizer data; a participant gets `403` with no organizer data (R13).
- **F02-AC5** A web form POST whose `Origin` is another host, or whose `Sec-Fetch-Site` is `cross-site`/`same-site`, is rejected with `403` and changes nothing (no session, no account, no event change); same-origin POSTs and requests without those headers (curl) work as before; the partner API is not affected (review hardening, beyond the brief).

### F03 — Event Management

**Responsibilities**: organizer area (list of own events, create, edit, publish), validation of R01,
capacity rule of R03, management page per event (R04), ownership isolation (R13), seat accounting
helpers (R05).

**Provides**
- Pages/routes: `GET /organizer`, `GET /organizer/events/new`, `POST /organizer/events`,
  `GET /organizer/events/:id` (management page), `POST /organizer/events/:id` (edit), `POST /organizer/events/:id/publish`.
- `src/events/service.js`: `createEvent`, `updateEvent`, `publishEvent`, `listOrganizerEvents`,
  `getOwnedEvent(organizerId, eventId)` (returns `null` for another organizer's event), `lockEvent(client, id)`.
- `src/events/seats.js`: `seatCounts(client, eventId)` → `{ pending, confirmed, occupied }`, `availableSeats(event, counts)` (R05).
- `src/events/middleware.js`: `loadOwnedEvent` (404 page with no event data when not the owner).
- `src/events/sections.js`: management-page section registry `registerSection({ id, order, render })` used by F06/F07 to add blocks to the management page without editing F03 views.
- `src/events/flash.js`: confirmation messages after a redirect, `registerFlash(key, { text, section })`, `flashFor(key)`, `flashUrl(eventId, key)`; the redirect carries only `?ok=<key>` (review hardening).

**Consumes**: F01 (schema, libs, layout), F02 (`requireOrganizer`, `req.user`).

**Acceptance criteria**
- **F03-AC1** Creating an event requires name, venue, start date/time **in the future**, integer capacity ≥ 1 and price in reais > 0; a past start date (e.g. yesterday) is rejected and nothing is created (R01).
- **F03-AC2** A new event is created as draft (`Rascunho`) and is listed only in its organizer's list (R02, R13).
- **F03-AC3** Editing re-applies every R01 rule, including a future start date on edit (R01).
- **F03-AC4** Reducing capacity below `pending + confirmed` is rejected with a message; increasing it (or reducing to a value ≥ occupied) is accepted. The check runs under the event row lock so it cannot race with purchases (R03, R05, R07).
- **F03-AC5** Publishing a draft makes it `published`; publishing an already published or cancelled event is rejected (R02, R11).
- **F03-AC6** Every event has its own management URL `/organizer/events/{id}` where the owner edits and publishes it and where F06/F07 sections render (R04).
- **F03-AC7** Organizer B's list never contains A's events, and B opening (GET) or posting to (POST) any URL of A's event gets a 404 page showing none of A's data (name, numbers, tickets) (R13).
- **F03-AC8** After edit/publish the management page shows a confirmation from a fixed registry (`?ok=updated`, `?ok=published`); a crafted `?ok=` with any other text shows nothing (review hardening, beyond the brief).

### F04 — Ticket Sales & Simulated Gateway

**Responsibilities**: storefront, purchase flow shared by both channels, capacity guarantee under
concurrency, simulated asynchronous gateway, "Meus ingressos".

**Provides**
- Pages/routes: `GET /` (storefront), `GET /events/:id`, `POST /events/:id/purchase`, `GET /my-tickets`.
- `src/sales/service.js`: `listAvailableEvents()`, `getPublicEvent(id)`,
  `purchaseTicket({ eventId, channel, userId, buyerEmail, cardNumber })` →
  `{ ticket }` or `{ error: 'invalid_request' | 'event_not_available' | 'sold_out' }`,
  `getTicketById(id)`, `listUserTickets(userId)`.
- `src/sales/gateway.js` (simulated gateway: outcome and delay by card ending, configurable windows),
  `src/sales/gateway-worker.js` (`startGatewayWorker`, `applyGatewayResult` — only `pending` tickets change).
- `src/sales/status.js`: `STATUS_LABELS` (pendente, confirmado, recusado, cancelado, estornado).

**Consumes**: F02 (`requireParticipant`, `req.user`), F03 (`lockEvent`, `seatCounts`, `availableSeats`, event status model).

**Acceptance criteria**
- **F04-AC1** The storefront lists only published, non-cancelled events, each with its available seats; drafts are not reachable at `/events/:id` (R02, R05).
- **F04-AC2** A participant purchase answers immediately (no gateway wait) with a new ticket in `pendente` that already occupies a seat (R05, R06).
- **F04-AC3** Gateway in default mode: ending `0001` → `confirmed` and `0002`/any other → `declined` within 2–5 s; `0003` → `confirmed` and `0004` → `declined` within 30–40 s. Faster windows exist only through environment variables used by the tests (R08).
- **F04-AC4** A declined ticket releases its seat (available seats go back up) (R05, R08).
- **F04-AC5** A card number that is not exactly 16 digits is rejected before any ticket is created (R06).
- **F04-AC6** With no available seat, the event page shows `Ingressos esgotados` instead of the purchase form, and a purchase attempt is answered with `Ingressos esgotados` (R07).
- **F04-AC7** Concurrent purchases (and purchases racing with a capacity edit) never make occupied seats exceed capacity (R07, R03).
- **F04-AC8** "Meus ingressos" lists each ticket the participant bought with event, status label and code, and only that participant's tickets; codes are unique (R09).
- **F04-AC9** Each ticket records the price in force at purchase time (`tickets.price_cents`) (R03).
- **F04-AC10** Only a signed-in participant can buy on the storefront; visitors see a sign-in link instead of the form (R06).
- **F04-AC11** A gateway response for a ticket that is no longer `pending` changes nothing (R08, R11).

### F05 — Partner API

**Responsibilities**: the fixed partner API contract.

**Provides**: `GET /api/partner/events`, `POST /api/partner/events/{eventId}/purchases`,
`GET /api/partner/tickets/{ticketId}` (`src/partner/routes.js`).

**Consumes**: F01 (`config.partnerApiKey`), F04 (`listAvailableEvents`, `purchaseTicket`, `getTicketById`).

**Acceptance criteria**
- **F05-AC1** `GET /api/partner/events` → `200` JSON array of `{ id, name, startsAt, priceCents, availableSeats }` (string id, ISO-8601 with offset, integers), only published non-cancelled events, `availableSeats` per R05 (R02, R05).
- **F05-AC2** An accepted purchase → `202 {"ticketId","code","status":"pending"}` (R06).
- **F05-AC3** Purchase errors after the key, in this order: invalid body (missing field, malformed e-mail, card without 16 digits, invalid JSON) → `422 {"error":"invalid_request"}`; nonexistent/draft/cancelled event → `404 {"error":"event_not_available"}`; no seat → `409 {"error":"sold_out"}` (R02, R07).
- **F05-AC4** `GET /api/partner/tickets/{id}` → `200 {"ticketId","code","eventId","status","checkedIn"}` for tickets of **both** channels; unknown id → `404 {"error":"ticket_not_found"}` (R09).
- **F05-AC5** Missing or wrong `X-Api-Key` → `401 {"error":"unauthorized"}` on all three routes, before any other check.
- **F05-AC6** API purchases are not linked to participant accounts (they never appear in any "Meus ingressos") (R06).

### F06 — Check-in & Dashboard

**Responsibilities**: check-in on the management page (R10) and the event dashboard (R12).

**Provides**: management sections `checkin` and `dashboard` (via F03 registry),
`POST /organizer/events/:id/checkin`, `src/checkin/service.js` (`checkIn(eventId, code)`),
`src/dashboard/service.js` (`getDashboard(eventId)`).

**Consumes**: F03 (management page, `loadOwnedEvent`, `registerSection`, `availableSeats`), F04 (tickets and statuses).

**Acceptance criteria**
- **F06-AC1** Check-in shows exactly the first true message, in order: `Ingresso inválido para este evento` (unknown code or other event), `Evento cancelado`, `Ingresso não confirmado`, `Ingresso já utilizado`, `Entrada liberada` (R10).
- **F06-AC2** `Entrada liberada` sets `checkedIn = true` without changing the status; two concurrent check-ins of one code produce exactly one `Entrada liberada` (R10).
- **F06-AC3** Dashboard shows Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita (`R$ 0,00` format) and Estornados with the R12 definitions: confirmed includes checked-in; check-ins only count confirmed + checked-in; revenue is the sum of `price_cents` of confirmed tickets (R05, R12).

### F07 — Event Cancellation

**Responsibilities**: irreversible cancellation of published events and its effect on tickets.

**Provides**: management section `cancel` (via F03 registry), `POST /organizer/events/:id/cancel`,
`src/cancellation/service.js` (`cancelEvent(organizerId, eventId)`).

**Consumes**: F03 (management page, `loadOwnedEvent`, `lockEvent`, `registerSection`, `registerFlash`/`flashUrl`, event status), F04 (ticket statuses, gateway worker conditional apply).

**Acceptance criteria**
- **F07-AC1** Only a published event can be cancelled; cancelling a draft or an already cancelled event is rejected (R11).
- **F07-AC2** A cancelled event leaves the storefront and the API list, its page no longer sells and storefront purchases are refused (R02, R11).
- **F07-AC3** Within 10 s of cancelling, `confirmed` → `refunded` and `pending` → `cancelled` (R11).
- **F07-AC4** A gateway response arriving later (or racing the cancellation) does not change `refunded`/`cancelled` tickets (R08, R11).
- **F07-AC5** A cancelled event cannot be edited or republished; the management page shows no edit form (R11).
- **F07-AC6** Available seats of a cancelled event are 0 (R05).

### F08 — Integrated Acceptance Flow

**Responsibilities**: an executable, repeatable replica of the evaluator workflow and of the
concurrency burst, run against the integrated product.

**Provides**: `scripts/evaluator-flow.mjs` (steps 2–16 over HTTP: web forms + partner API),
`scripts/burst.sh` (step 15 burst, N rounds on fresh events).

**Consumes**: F05 (API), F06 (check-in, dashboard), F07 (cancellation) — and transitively every other feature.

**Acceptance criteria**
- **F08-AC1** `node scripts/evaluator-flow.mjs` passes every check of evaluator steps 2–16 against a running stack started with `npm run up` (all rules R01–R13).
- **F08-AC2** `scripts/burst.sh 5` creates 5 fresh capacity-5 events and, for each, 30 concurrent API purchases return exactly 5 × `202` and 25 × `409`; the dashboard then shows Confirmados 5 and Vagas disponíveis 0 within 10 s (R07, R12).

## 4. Cross-feature criteria (one or more per graph edge)

| ID | Edge (provider → consumer) | Criterion | Rules | Covered in contract |
|---|---|---|---|---|
| XF-01 | F01 → F02 | The seed accounts (organizer A, organizer B, participant) sign in through F02's `/login`, and still do after `npm run down` + `npm run up`. | R13 | F02 |
| XF-02 | F01 → F03 | Events created through F03 persist in F01's database across `down`/`up`; prices typed as `100,00` are stored as `10000` cents by F01's money lib. | R01 | F03 |
| XF-03 | F02 → F03 | An organizer session from F02 opens F03's organizer area; a participant session gets 403 and a visitor is redirected to `/login`, with no event data. | R13 | F03 |
| XF-04 | F02 → F04 | A participant registered through F02 buys on the storefront and sees the ticket in "Meus ingressos"; a visitor cannot buy. | R06, R09 | F04 |
| XF-05 | F03 → F04 | A draft from F03 is absent from the storefront and not purchasable; after F03 publishes it, it is listed and purchasable; after an F03 price change, new F04 tickets record the new price while old ones keep theirs; an F03 capacity increase frees seats on the storefront. | R02, R03, R05 | F04 |
| XF-06 | F04 → F05 | API purchases use F04's locked purchase path: 30 concurrent API purchases on a fresh capacity-5 event give exactly 5 × `202` / 25 × `409` (two rounds or more); mixed storefront + API purchases never exceed capacity; a storefront ticket is found by the API lookup and its gateway result is visible there. | R07, R08, R09 | F05 |
| XF-07 | F01 → F05 | The partner key configured by F01 (Compose default, documented in README) is accepted; any other value is `401`. | — (partner API contract: `X-Api-Key`, `401 unauthorized`) | F05 |
| XF-08 | F03 → F06 | Check-in and dashboard render on F03's management page for the owner only; organizer B posting a check-in to A's event gets the 404 page and no message. | R04, R10, R13 | F06 |
| XF-09 | F04 → F06 | The dashboard counts storefront and API tickets; revenue uses each ticket's purchase price after an F03 price change; a declined ticket is not counted and its seat is available again; check-in accepts codes of tickets from both channels. | R03, R05, R08, R09, R10, R12 | F06 |
| XF-10 | F03 → F07 | The cancel control appears on F03's management page only for the owner and only while published; after cancelling, F03's edit and publish routes reject the event. | R04, R11, R13 | F07 |
| XF-11 | F04 → F07 | Cancellation transitions F04 tickets of both channels; F04's gateway worker delivering a late approval/decline leaves `refunded`/`cancelled` untouched. | R08, R11 | F07 |
| XF-12 | F05 → F08 | After F07 cancels an event, F05 excludes it from the list, answers `404 event_not_available` on purchase and reports `refunded`/`cancelled` on ticket lookup. | R02, R11 | F08 |
| XF-13 | F06 → F08 | After F07 cancels E3, F06's check-in of a refunded ticket shows `Evento cancelado` and the dashboard shows Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita R$ 0,00, Estornados 1. | R10, R11, R12 | F08 |
| XF-14 | F07 → F08 | Cancelling before a slow (`0003`) gateway response keeps the ticket `cancelled` 45 s after its purchase, while E1's figures (Confirmados 3, Receita R$ 350,00) and organizer isolation still hold in the same run. | R03, R08, R11, R12, R13 | F08 |

### Rule coverage

| Rule | Criteria |
|---|---|
| R01 | F03-AC1, F03-AC3, XF-02 |
| R02 | F03-AC2, F03-AC5, F04-AC1, F05-AC1, F05-AC3, F07-AC2, XF-05, XF-12 |
| R03 | F03-AC4, F04-AC7, F04-AC9, XF-05, XF-09, XF-14 |
| R04 | F03-AC6, XF-08, XF-10 |
| R05 | F03-AC4, F04-AC1, F04-AC2, F04-AC4, F05-AC1, F06-AC3, F07-AC6, XF-05, XF-09 |
| R06 | F04-AC2, F04-AC5, F04-AC10, F05-AC2, F05-AC6, XF-04 |
| R07 | F03-AC4, F04-AC6, F04-AC7, F05-AC3, F08-AC2, XF-06 |
| R08 | F04-AC3, F04-AC4, F04-AC11, F07-AC4, XF-06, XF-09, XF-11, XF-14 |
| R09 | F01-AC7, F04-AC8, F05-AC4, XF-04, XF-06, XF-09 |
| R10 | F06-AC1, F06-AC2, XF-08, XF-09, XF-13 |
| R11 | F03-AC5, F04-AC11, F07-AC1…AC5, XF-10, XF-11, XF-12, XF-13, XF-14 |
| R12 | F06-AC3, F08-AC2, XF-09, XF-13, XF-14 |
| R13 | F02-AC1, F02-AC4, F03-AC2, F03-AC7, XF-01, XF-03, XF-08, XF-10, XF-14 |

F08-AC1 exercises all rules R01–R13 end to end.

## 5. Dependency graph

```mermaid
graph LR
  F01[F01 Platform & Harness] --> F02[F02 Accounts & Access]
  F01 --> F03[F03 Event Management]
  F02 --> F03
  F02 --> F04[F04 Ticket Sales & Gateway]
  F03 --> F04
  F01 --> F05[F05 Partner API]
  F04 --> F05
  F03 --> F06[F06 Check-in & Dashboard]
  F04 --> F06
  F03 --> F07[F07 Event Cancellation]
  F04 --> F07
  F05 --> F08[F08 Integrated Acceptance Flow]
  F06 --> F08
  F07 --> F08
```

Edges and their cross-feature criteria: F01→F02 XF-01 · F01→F03 XF-02 · F02→F03 XF-03 ·
F02→F04 XF-04 · F03→F04 XF-05 · F04→F05 XF-06 · F01→F05 XF-07 · F03→F06 XF-08 · F04→F06 XF-09 ·
F03→F07 XF-10 · F04→F07 XF-11 · F05→F08 XF-12 · F06→F08 XF-13 · F07→F08 XF-14.

## 6. Waves

| Wave | Features | Mode | Why |
|---|---|---|---|
| W1 | F01 | sequential | everything runs on the platform |
| W2 | F02 | sequential | identity is needed by the organizer area and the storefront |
| W3 | F03 | sequential | events must exist before they can be sold |
| W4 | F04 | sequential | the purchase path and ticket state machine are shared by W5 |
| **W5** | **F05 ∥ F06 ∥ F07** | **parallel** (3 branches, 3 git worktrees, 3 implementer agents at the same time) | each consumes only F03/F04 interfaces, none consumes another; F06/F07 plug into the management page through the F03 section registry |
| W6 | F08 | sequential | needs the three W5 features integrated on `main` |

Integration rule for W5 (handoff golden rule): a W5 feature may only use the interfaces listed in
**Provides** of F01–F04; changes to F01–F04 code are limited to wiring (`src/app.js`) and must be
called out in the PR.

## 7. Out of scope

Consistent with the brief: deployment or any non-local environment; a real payment gateway, e-mail
and notifications; mobile app and visual quality (no criterion grades design); organizer sign-up
through the product; more than one ticket per purchase, seat maps, ticket cancellation or transfer
by the participant; real-time updates (reloading the page is enough); time-zone handling (the product
uses a fixed `-03:00` offset).
