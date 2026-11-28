# F06 — Check-in & Dashboard · Plan

1. Initial commit on branch `feat/f06-checkin-dashboard` (empty section modules registered) — marks the start of parallel work.
2. `dashboard/service.js` + section (order 10).
3. `checkin/service.js` with the R10 order under row locks.
4. `checkin/routes.js` (`POST /organizer/events/:id/checkin`, owner only) + section (order 20).
5. Wire sections and router in `src/app.js`.
6. Tests: every R10 message in order (incl. code of another event, cancelled event set directly in DB, pending/declined tickets, reuse), concurrent double check-in, dashboard figures with both channels, check-ins only for confirmed, revenue with different purchase prices, declined ignored, other organizer gets 404.
7. Verify on the running stack (default timings) with `curl`.
