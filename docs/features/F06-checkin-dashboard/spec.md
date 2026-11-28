# F06 — Check-in & Dashboard · Spec

PRD: [../../prd.md#f06--check-in--dashboard](../../prd.md) · Rules: R03, R04, R05, R10, R12, R13 · Wave W5 (parallel) · Consumes F03, F04

## Check-in (`src/checkin/service.js`)

`checkIn(eventId, rawCode)` — `code = rawCode.trim().toUpperCase()`. In one transaction:

```
SELECT * FROM events WHERE id = $event FOR UPDATE            -- serialize with cancel
SELECT * FROM tickets WHERE code = $code FOR UPDATE
1. ticket missing OR ticket.event_id <> eventId → 'Ingresso inválido para este evento'
2. event.status = 'cancelled'                    → 'Evento cancelado'
3. ticket.status <> 'confirmed'                  → 'Ingresso não confirmado'
4. ticket.checked_in                             → 'Ingresso já utilizado'
5. UPDATE tickets SET checked_in = true, checked_in_at = now() → 'Entrada liberada'
```

Returns `{ result: 'invalid'|'cancelled'|'not_confirmed'|'used'|'ok', message }`. Status never
changes; `checkedIn` becomes visible in the partner API. The ticket row lock makes two concurrent
check-ins of the same code yield exactly one `Entrada liberada`.

Route `POST /organizer/events/:id/checkin` (`requireOrganizer`, `loadOwnedEvent`, field `code`):
re-renders the management page (status 200) with the message in `<p id="checkin-result">…</p>`.
Section `checkin` (order 20): form with input `code` and the last result. The field stays available
for cancelled events (so the R10 list applies, giving `Evento cancelado` from step 2).

## Dashboard (`src/dashboard/service.js`)

`getDashboard(eventId)` — single query over `tickets` of the event:

| Metric | Definition | Element |
|---|---|---|
| Confirmados | `count(*) filter (status='confirmed')` (includes checked-in) | `<dd data-metric="confirmed">` |
| Pendentes | `count(*) filter (status='pending')` | `data-metric="pending"` |
| Check-ins | `count(*) filter (status='confirmed' and checked_in)` | `data-metric="checkins"` |
| Vagas disponíveis | `availableSeats(event, counts)` (0 if cancelled) | `data-metric="available"` |
| Receita | `sum(price_cents) filter (status='confirmed')` → `formatBRL` (`R$ 350,00`) | `data-metric="revenue"` |
| Estornados | `count(*) filter (status='refunded')` | `data-metric="refunded"` |

Section `dashboard` (order 10), titled `Painel`, `<dl id="dashboard">` with label `<dt>` + value `<dd>`.
Both channels count because both write to `tickets`.

## Files

`src/checkin/{service,routes,section}.js`, `src/dashboard/{service,section}.js`, registration +
router wiring in `src/app.js`; tests `test/integration/checkin.test.js`, `test/integration/dashboard.test.js`.
