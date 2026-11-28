# F03 — Event Management · Plan

1. `validation.js` (R01 rules) + unit tests.
2. `seats.js` (`seatCounts`, `availableSeats`).
3. `service.js`: `createEvent`, `listOrganizerEvents`, `getOwnedEvent`, `lockEvent`, `updateEvent` (locked R03 check), `publishEvent`.
4. `middleware.js` `loadOwnedEvent` (404 without data).
5. `sections.js` registry + `views.js` (list, form, management page) + `routes.js` (`renderManagementPage` export).
6. Wire router in `app.js` replacing the F02 placeholder.
7. Integration tests: create valid/invalid/past date, draft status, edit future-date rule, capacity reduce/increase with seeded tickets, publish rules, organizer isolation (GET and POST), participant/visitor access.
8. Verify on the running stack with `curl`.
