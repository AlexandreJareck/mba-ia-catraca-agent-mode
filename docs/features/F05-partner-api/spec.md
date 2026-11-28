# F05 — Partner API · Spec

PRD: [../../prd.md#f05--partner-api](../../prd.md) · Rules: R02, R05, R06, R07, R09 · Wave W5 (parallel) · Consumes F01, F04

Contract is **fixed** by the brief — field names, status codes and bodies are literal.

## Router `src/partner/routes.js` mounted at `/api/partner`

Middleware order on the router (order is the error precedence):

1. `requireApiKey` — header `X-Api-Key` compared with `config.partnerApiKey` using
   `crypto.timingSafeEqual` (length-checked). Missing/wrong → `401 {"error":"unauthorized"}`.
   Runs **before** body parsing, so a bad key with a broken body is still 401.
2. `express.json({ type: () => true, limit: '10kb' })` for POST; a JSON syntax error → `422 {"error":"invalid_request"}`.
3. Handlers.

| Route | Success | Errors (in order) |
|---|---|---|
| `GET /events` | `200` array of `{ id, name, startsAt, priceCents, availableSeats }` from `listAvailableEvents()`; `startsAt` via `toApiDateTime` (`YYYY-MM-DDTHH:MM:SS-03:00`) | 401 |
| `POST /events/:eventId/purchases` | `202 { ticketId, code, status: "pending" }` from `purchaseTicket({ channel: 'partner', userId: null, buyerEmail, cardNumber })` | 401 → 422 `invalid_request` (body not an object, `buyerEmail` missing/not string/malformed, `cardNumber` missing/not a string of exactly 16 digits) → 404 `event_not_available` → 409 `sold_out` |
| `GET /tickets/:ticketId` | `200 { ticketId, code, eventId, status, checkedIn }` from `getTicketById` (any channel) | 401 → 404 `ticket_not_found` |

Body validation is done in the route (so 422 is decided before touching the event) and again by
`purchaseTicket` (defence in depth; same result). Any other path under `/api/partner` with a valid
key → `404 {"error":"not_found"}`. Responses are `application/json; charset=utf-8`.

API tickets have `user_id = NULL`, `channel = 'partner'`, `buyer_email` stored; they count for
capacity, dashboard, check-in and cancellation through the shared F04 tables.

## Files

`src/partner/routes.js`, `src/partner/validation.js`, wiring in `src/app.js` (one line),
tests `test/integration/partner-api.test.js`.
