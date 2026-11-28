# F07 — Event Cancellation · Plan

1. Initial commit on branch `feat/f07-event-cancellation` (service skeleton) — marks the start of parallel work.
2. `cancellation/service.js` (`cancelEvent` under event lock, bulk ticket transition).
3. `cancellation/routes.js` (`POST /organizer/events/:id/cancel`) + section (order 30).
4. Wire in `src/app.js`.
5. Tests: draft/cancelled rejected, cancel transitions both channels (`purchaseTicket` with `channel: 'partner'` and storefront), storefront/listing exclusion, purchase after cancel → `event_not_available`, edit/publish rejected, available seats 0, late approval/decline ignored, race (many purchases + cancel concurrently: no ticket ends `pending`/`confirmed`), other organizer 404.
6. Verify on the running stack with default timings (slow `0003` card).
