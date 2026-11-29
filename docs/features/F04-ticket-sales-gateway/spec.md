# F04 — Ticket Sales & Simulated Gateway · Spec

PRD: [../../prd.md#f04--ticket-sales--simulated-gateway](../../prd.md) · Rules: R02, R03, R05, R06, R07, R08, R09 · Wave W4 · Consumes F02, F03

## Purchase path (shared by storefront and partner API) — `purchaseTicket`

```
input: { eventId, channel: 'storefront'|'partner', userId|null, buyerEmail, cardNumber }
1. validate: cardNumber is a string of exactly 16 digits; buyerEmail matches e-mail regex
   → { error: 'invalid_request' }                       (nothing written)
2. BEGIN
3. SELECT * FROM events WHERE id = $1 FOR UPDATE          -- per-event serialization point
   missing or status <> 'published' → ROLLBACK, { error: 'event_not_available' }
4. counts = seatCounts(client, eventId); if counts.occupied >= capacity → ROLLBACK, { error: 'sold_out' }
5. INSERT tickets (status 'pending', price_cents = events.price_cents, code = newTicketCode(), card_last4)
   (retry with a new code on unique violation, inside a savepoint)
6. INSERT gateway_charges (outcome, respond_at = clock_timestamp() + delay) from simulateGateway(cardNumber)
   (clock_timestamp, not now(): the window starts after the event lock is acquired, not at BEGIN)
7. COMMIT → return { ticket } immediately (no gateway wait)            (R06)
```

**Why this proves R07**: step 3 takes a row-level exclusive lock on the event; every other purchase,
capacity edit (F03) and cancellation (F07) of the same event blocks on that lock until COMMIT, so the
read-count-insert sequence is atomic per event regardless of how many app processes or pool
connections exist. Proof: `test/integration/concurrency.test.js` fires 30 parallel HTTP purchases at a
capacity-5 event in 10 rounds (and a mixed storefront/partner round, and a round racing capacity
edits) and asserts exactly 5 successes per round and `occupied ≤ capacity` in the database.

## Simulated gateway (`src/sales/gateway.js`)

| Ending | Outcome | Default delay window (ms) | Brief |
|---|---|---|---|
| `0001` | approved | `GATEWAY_FAST_MIN_MS`–`GATEWAY_FAST_MAX_MS` = 2000–4300 | 2–5 s |
| `0002` | declined | 2000–4300 | 2–5 s |
| `0003` | approved | `GATEWAY_SLOW_MIN_MS`–`GATEWAY_SLOW_MAX_MS` = 30500–39500 | 30–40 s |
| `0004` | declined | 30500–39500 | 30–40 s |
| other | declined | 2000–4300 | 2–5 s |

Margins keep the observable result inside the brief window even with the 200 ms worker poll and a
page reload. The tests override the windows with env vars (e.g. 50–150 ms / 800–1000 ms); the
default mode never reads any payment key.

## Asynchronous response (`src/sales/gateway-worker.js`)

A worker started by `server.js` polls every `GATEWAY_POLL_MS` (200 ms):

```
SELECT id FROM gateway_charges WHERE delivered_at IS NULL AND respond_at <= now() ORDER BY respond_at
for each id, in its OWN short transaction (locks one ticket row only -> no deadlock with cancellation):
  BEGIN
  SELECT ... FROM gateway_charges WHERE id = $1 AND delivered_at IS NULL FOR UPDATE SKIP LOCKED
  applyGatewayResult(client, charge)
     UPDATE tickets SET status = (approved ? 'confirmed' : 'declined'), updated_at = now()
      WHERE id = $ticket AND status = 'pending'          -- conditional: R08 + R11
     UPDATE gateway_charges SET delivered_at = now() WHERE id = $id
  COMMIT
```

Because the response is persisted, it survives a restart (pending charges due in the past are
delivered on boot). The conditional `WHERE status = 'pending'` means a response that arrives after a
cancellation (ticket already `cancelled`/`refunded`) changes nothing; in PostgreSQL READ COMMITTED,
if the cancellation commits first, the worker's UPDATE re-checks the predicate on the new row
version and matches 0 rows; if the worker commits first, the cancellation sees `confirmed` and turns
it into `refunded`.

## Storefront routes

| Route | Behavior |
|---|---|
| `GET /` | `Vitrine`: published events ordered by start, each with name, date, venue, price, `Vagas disponíveis: N`, link |
| `GET /events/:id` | published only (else 404 `Evento não disponível`); if available = 0 → `<p id="sold-out">Ingressos esgotados</p>` **instead of** the form; visitor → `Entre para comprar`; participant → form `cardNumber` |
| `POST /events/:id/purchase` | `requireParticipant`; `purchaseTicket` with `channel='storefront'`, `buyerEmail = user.email`; success → `303 /my-tickets`; `invalid_request` → 422 `Número do cartão deve ter 16 dígitos`; `sold_out` → 409 page with `Ingressos esgotados`; `event_not_available` → 404 `Evento não disponível` |
| `GET /my-tickets` | `requireParticipant`; table rows `event name · status label · code` for `tickets.user_id = user.id`, newest first |

Status labels (`src/sales/status.js`): pending → `pendente`, confirmed → `confirmado`,
declined → `recusado`, cancelled → `cancelado`, refunded → `estornado`.

## Files

`src/sales/{service,gateway,gateway-worker,status,routes,views}.js`, wiring in `src/app.js` and
`src/server.js`; tests `test/unit/gateway.test.js`, `test/integration/sales.test.js`,
`test/integration/concurrency.test.js`.
