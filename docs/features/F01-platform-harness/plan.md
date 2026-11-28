# F01 — Platform & Harness · Plan

1. Repository hygiene: `.gitattributes` (LF), `.gitignore`, `.dockerignore`, `package.json` (scripts `up`, `down`, `gates`, `test`), `npm install express pg` → lockfile.
2. Shared libs `src/lib/*` (ids, money, time, html, passwords) + unit tests `test/unit/lib.test.js`.
3. Database: `schema.sql`, `pool.js` (`withTransaction`), `migrate.js`, idempotent `seed.js`.
4. App skeleton: `config.js`, `app.js` (`createApp`, `/health`, 404 page, error handler), `server.js` (migrate → seed → worker hook → listen, graceful SIGTERM).
5. Containers: `Dockerfile` (node:22-alpine, `npm ci --omit=dev`), `docker-compose.yml` (db + app with healthchecks, `--wait`), `docker-compose.gates.yml` (tmpfs Postgres + runner).
6. Harness scripts: `scripts/up.mjs`, `scripts/down.mjs`, `scripts/gates.mjs`, `scripts/check-syntax.mjs`.
7. Test harness `test/helpers.js` (in-process app on random port, cookie jar client, DB reset helper) + `test/integration/platform.test.js` (health, seed idempotency).
8. `AGENTS.md` + `CLAUDE.md` pointer.
9. Verify: `npm run up` → `curl /health`; `npm run down` → `docker ps` empty for project; `npm run up` again; `npm run gates`.
