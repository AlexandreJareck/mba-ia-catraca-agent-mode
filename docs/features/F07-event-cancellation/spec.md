# F07 — Event Cancellation · Spec

PRD: [../../prd.md#f07--event-cancellation](../../prd.md) · Rules: R02, R04, R05, R08, R11, R13 · Wave W5 (parallel) · Consumes F03, F04

## Service `src/cancellation/service.js`

`cancelEvent(organizerId, eventId)` — one transaction, synchronous (well inside the 10 s window):

```
BEGIN
SELECT * FROM events WHERE id=$1 AND organizer_id=$2 FOR UPDATE      -- F03 lockEvent
missing                    → { error: 'not_found' }
status <> 'published'      → { error: 'not_published' }   ('Só eventos publicados podem ser cancelados')
UPDATE events SET status='cancelled', cancelled_at=now(), updated_at=now()
UPDATE tickets SET status = CASE status WHEN 'confirmed' THEN 'refunded' WHEN 'pending' THEN 'cancelled' END,
                   updated_at = now()
 WHERE event_id=$1 AND status IN ('pending','confirmed')
COMMIT → { refunded: n1, cancelled: n2 }
```

- Purchases lock the same event row, so a purchase either commits before (its pending ticket is
  then cancelled) or sees `status='cancelled'` and fails with `event_not_available`.
- Late gateway responses: F04's worker only updates `WHERE status='pending'`, so `cancelled`
  and `refunded` are final (R08, R11). For a response racing the cancellation, PostgreSQL row locks
  order the two UPDATEs on the ticket row: worker first → `confirmed` → cancellation turns it into
  `refunded`; cancellation first → worker's predicate re-check fails → no change.
- Irreversibility: F03's `updateEvent` and `publishEvent` already reject `cancelled`; F07 adds no
  path back. Seats: `availableSeats` returns 0 for cancelled (R05).

## UI

Section `cancel` (order 30) on the management page:
- published → `<form method="post" action="/organizer/events/:id/cancel">` with button `Cancelar evento` (and `onsubmit` confirm);
- cancelled → `<p id="cancelled-banner">Evento cancelado</p>` (the check-in field stays available, R10);
- draft → note `Publique o evento para poder cancelá-lo`.

`POST /organizer/events/:id/cancel` (`requireOrganizer`, `loadOwnedEvent`): success → `303` back to
the management page (`?ok=cancelled`, a key F07 registers with F03's `registerFlash`) showing the flash `Evento cancelado. Ingressos confirmados foram estornados e pendentes cancelados.` in the `cancel` section;
not published → `409` management page with `Só eventos publicados podem ser cancelados`.

## Files

`src/cancellation/{service,routes,section}.js`, wiring in `src/app.js`; tests
`test/integration/cancellation.test.js`.
