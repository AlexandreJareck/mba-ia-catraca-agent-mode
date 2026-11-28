# F02 — Accounts & Access · Plan

1. `sessions.js`: `createSession(userId)`, `findSessionUser(token)`, `deleteSession(token)`.
2. `middleware.js`: cookie parsing, `loadSession`, `requireOrganizer`, `requireParticipant`.
3. `views.js` + `routes.js`: register, login, logout pages and handlers.
4. Wire into `app.js` (urlencoded parser, `loadSession` for every web route, auth router); add a placeholder `/organizer` route guarded by `requireOrganizer` (F03 replaces its content).
5. Tests: register/duplicate/invalid, login ok/wrong, logout invalidates cookie, guards for visitor/participant/organizer, seed accounts log in.
6. Verify against the running stack with `curl` cookie jars.
