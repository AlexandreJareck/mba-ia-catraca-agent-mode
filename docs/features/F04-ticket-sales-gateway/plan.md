# F04 — Ticket Sales & Simulated Gateway · Plan

1. `status.js` labels; `gateway.js` (`simulateGateway(cardNumber, config)` → `{ outcome, delayMs }`) + unit tests for every ending and window.
2. `service.js`: `listAvailableEvents`, `getPublicEvent`, `purchaseTicket` (validation, event lock, seat check, insert ticket + charge), `getTicketById`, `listUserTickets`.
3. `gateway-worker.js`: `processDueCharges`, `applyGatewayResult` (conditional), `startGatewayWorker` (interval, stop handle); start it in `server.js` and in the test helper.
4. Storefront `views.js` + `routes.js` (`/`, `/events/:id`, purchase, `/my-tickets`); wire in `app.js`.
5. Tests: storefront visibility, purchase pending → confirmed/declined, seat release, invalid card, sold out page, my tickets isolation, price recorded at purchase, late result ignored, concurrency rounds (30 × cap 5, ×10), mixed channels, capacity edit race.
6. Verify on the running stack with default (real) timings.
