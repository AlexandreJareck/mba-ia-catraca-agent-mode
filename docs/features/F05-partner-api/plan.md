# F05 — Partner API · Plan

1. Initial commit on branch `feat/f05-partner-api` (router skeleton returning 401 for missing key) — marks the start of parallel work.
2. `requireApiKey` middleware (timing-safe compare) + JSON parser with 422 on syntax errors.
3. `GET /events` mapping `listAvailableEvents()` → contract fields.
4. `validation.js` (`validatePurchaseBody`) + `POST /events/:eventId/purchases` mapping `purchaseTicket` errors to 422/404/409 and success to 202.
5. `GET /tickets/:ticketId`.
6. Wire `app.use('/api/partner', partnerRouter(...))` in `src/app.js`.
7. Tests: 401 precedence on 3 routes (missing, wrong, wrong + invalid body), list fields/types/filtering, 202 body, 422 cases, 404 draft/unknown, 409, ticket lookup both channels, 404 ticket, API tickets not in My Tickets, 30-concurrent ×2 rounds, mixed storefront/API capacity.
8. Verify on the running stack with `curl` (default timings).
