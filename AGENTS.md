# AGENTS.md — entry point for every agent

Catraca: ticket sales for small events. Source of truth: [docs/brief.md](docs/brief.md).

## Commands

| Purpose | Command | Notes |
|---|---|---|
| Start everything (build + DB + migrations + seed) | `npm run up` | `docker compose up -d --build --wait`; product at http://localhost:3000 (web **and** partner API) |
| Stop everything `up` started | `npm run down` | `docker compose down --remove-orphans` (DB volume kept; seed is idempotent) |
| Gates (syntax check + all automated tests in containers) | `npm run gates` | isolated compose project `catraca-gates`, tmpfs Postgres, fast gateway timings; exits non-zero on failure |
| Integrated evaluator flow (needs `npm run up`) | `node scripts/evaluator-flow.mjs` | replays evaluator steps 2–16, ~3 min (real gateway timings) |
| Concurrency burst (needs `npm run up`) | `bash scripts/burst.sh 5` | brief step 15 pipeline on N fresh events |

Host requirements: Docker (Compose v2), Git, Node.js LTS. Nothing else runs on the host.
Optional env: `CATRACA_PORT` (default 3000), `COMPOSE_PROJECT_NAME` (default `catraca`).

## Project rules

1. **Brief first.** Rules R01–R13, the gateway table and the partner API contract in `docs/brief.md` are literal. Never paraphrase UI messages (`Ingressos esgotados`, `Entrada liberada`, …) or API values/fields.
2. **Spec-driven.** Work only on a feature that exists in `docs/prd.md`; read its `spec.md`, `plan.md`, `contract.md` before coding. Use only interfaces listed under **Provides** of the features you consume.
3. **Every seat-changing operation locks the event row** (`SELECT … FOR UPDATE` via `lockEvent`) inside a transaction: purchase, capacity edit, cancellation, check-in.
4. **Gateway responses only change `pending` tickets** (conditional update). `cancelled` and `refunded` are final.
5. **Organizer data is always loaded with `organizer_id = req.user.id`** (`loadOwnedEvent`); not-owner = 404 without data.
6. Default mode uses the simulated gateway with the brief's timings; faster timings only via `GATEWAY_*` env vars in tests.
7. `npm run gates` must pass before opening/merging a PR. One feature per branch (`feat/fxx-…`), merged through a PR.
8. **Implementers never evaluate their own feature.** Evaluators follow [docs/evaluation-guide.md](docs/evaluation-guide.md), work in a fresh clone, and write a **new** report; reports are never edited after commit.
9. Keep [docs/project-state.json](docs/project-state.json) true: status per feature and path of its latest report.

## Artifact map

| Artifact | Path |
|---|---|
| Brief (source of truth) | [docs/brief.md](docs/brief.md) |
| Execution instructions | [docs/challenge-instructions.md](docs/challenge-instructions.md) |
| PRD (features, provides/consumes, graph, waves, criteria, out of scope) | [docs/prd.md](docs/prd.md) |
| Feature folders (spec, plan, contract, evaluations/) | [docs/features/](docs/features/) — `F01-platform-harness`, `F02-accounts-access`, `F03-event-management`, `F04-ticket-sales-gateway`, `F05-partner-api`, `F06-checkin-dashboard`, `F07-event-cancellation`, `F08-integrated-flow` |
| Evaluation guide + report format | [docs/evaluation-guide.md](docs/evaluation-guide.md) |
| Project state | [docs/project-state.json](docs/project-state.json) |
| Final integrated verification | [docs/verification/](docs/verification/) |
| Code | `src/` (one folder per feature domain), tests in `test/`, harness in `scripts/`, `docker-compose*.yml`, `Dockerfile` |
