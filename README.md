# Catraca

Ticket sales for small events (bar shows, workshops, meetups), built **in agent mode** from a
one-page brief: PRD → per-feature spec/plan/contract → implementation by agents in waves (one wave
in parallel, integrated through PRs) → independent evaluation of every feature by an agent that did
not implement it → integrated evaluator workflow on `main`.

- Brief (source of truth): [docs/brief.md](docs/brief.md) · Agent entry point: [AGENTS.md](AGENTS.md)

## How to run

**Prerequisites** (evaluator machine): Linux or macOS with **Docker** (Compose v2), **Git** and
**Node.js LTS**. Nothing else runs on the host — PostgreSQL and the app run in containers. Port
`3000` must be free (override with `CATRACA_PORT=<port>`). On Windows, use WSL.

| What | Command |
|---|---|
| Start everything from a clean clone (build, DB, schema, **seed**) | `npm run up` |
| Stop everything `up` started | `npm run down` |
| Gates (syntax check + all automated tests, in containers) | `npm run gates` |
| Automated evaluator workflow, steps 2–16 (stack must be up, ~2 min) | `node scripts/evaluator-flow.mjs` |
| Concurrency burst of brief step 15 on N fresh events | `bash scripts/burst.sh 5` |

```bash
git clone https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode catraca && cd catraca
npm run up        # docker compose up -d --build --wait  → ready when it returns
npm run gates     # isolated compose project, throwaway DB, exits 0 on success
npm run down      # docker compose down --remove-orphans → no container, no port left
```

- `up` needs no `npm install` and no other step: migrations and the idempotent seed run when the app container boots, and `--wait` returns only when the app is healthy.
- `down` removes containers and network; the database volume is kept, so `up` again restarts with the same data and the seed re-runs without errors or duplicates. For a fully clean state: `docker compose down -v`.
- Default mode uses the **simulated gateway** with the brief's timings; there is no payment key anywhere.

## Addresses

| | Address |
|---|---|
| Product (`$WEB`) | http://localhost:3000 |
| Partner API (`$API`) | http://localhost:3000 (routes under `/api/partner/…`) |
| Health | http://localhost:3000/health |

## Credentials (from the seed)

| Account | E-mail | Password |
|---|---|---|
| Organizer A | `organizador.a@catraca.test` | `catraca123` |
| Organizer B | `organizador.b@catraca.test` | `catraca123` |
| Seed participant | `participante@catraca.test` | `catraca123` |
| Partner API key (`$KEY`, header `X-Api-Key`) | `catraca-partner-key-2026` | |

```bash
WEB=http://localhost:3000; API=http://localhost:3000; KEY=catraca-partner-key-2026
curl -s -H "X-Api-Key: $KEY" "$API/api/partner/events"
```

Main screens: `/` storefront · `/register`, `/login` · `/my-tickets` (participant) ·
`/organizer` (organizer's own events) · `/organizer/events/new` · `/organizer/events/{id}` (management
page: edit, publish, dashboard, check-in, cancel).

## Artifact map

| Artifact | Where |
|---|---|
| Brief (verbatim) and execution instructions | [docs/brief.md](docs/brief.md), [docs/challenge-instructions.md](docs/challenge-instructions.md) |
| **PRD** — 8 features with provides/consumes, acceptance criteria, 14 cross-feature criteria (one per graph edge), R01–R13 coverage table, dependency graph, waves, out of scope | [docs/prd.md](docs/prd.md) |
| Agent entry point (commands, rules, artifact map) | [AGENTS.md](AGENTS.md) (`CLAUDE.md` points to it) |
| Evaluation guide (isolation rules + report format) | [docs/evaluation-guide.md](docs/evaluation-guide.md) |
| **Project state** (status + latest report per feature) | [docs/project-state.json](docs/project-state.json) |
| Final integrated verification on `main` (evaluator workflow 1–18, clean clone, Linux) | [docs/verification/2026-11-28-main-cee4861.md](docs/verification/2026-11-28-main-cee4861.md) (+ raw logs) |

Feature folders — each has `spec.md`, `plan.md`, `contract.md` and `evaluations/` (immutable reports):

| ID | Feature | Wave | Folder | PR |
|---|---|---|---|---|
| F01 | Platform & Harness | W1 | [docs/features/F01-platform-harness](docs/features/F01-platform-harness) | [#1](https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode/pull/1) |
| F02 | Accounts & Access | W2 | [docs/features/F02-accounts-access](docs/features/F02-accounts-access) | [#2](https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode/pull/2) |
| F03 | Event Management | W3 | [docs/features/F03-event-management](docs/features/F03-event-management) | [#3](https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode/pull/3) |
| F04 | Ticket Sales & Simulated Gateway | W4 | [docs/features/F04-ticket-sales-gateway](docs/features/F04-ticket-sales-gateway) | [#4](https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode/pull/4) |
| F05 | Partner API | **W5 (parallel)** | [docs/features/F05-partner-api](docs/features/F05-partner-api) | [#6](https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode/pull/6) |
| F06 | Check-in & Dashboard | **W5 (parallel)** | [docs/features/F06-checkin-dashboard](docs/features/F06-checkin-dashboard) | [#5](https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode/pull/5) |
| F07 | Event Cancellation | **W5 (parallel)** | [docs/features/F07-event-cancellation](docs/features/F07-event-cancellation) | [#7](https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode/pull/7) |
| F08 | Integrated Acceptance Flow | W6 | [docs/features/F08-integrated-flow](docs/features/F08-integrated-flow) | [#8](https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode/pull/8) |

### Parallel wave W5 — PRs

- [#6 F05 Partner API](https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode/pull/6) — commits from 16:05:01 to 16:06:54 (2026-11-28, -03:00)
- [#5 F06 Check-in & Dashboard](https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode/pull/5) — commits from 16:02:55 to 16:05:52
- [#7 F07 Event Cancellation](https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode/pull/7) — commits from 16:05:21 to 16:06:28

Each was built at the same time by its own implementer agent, in its own git worktree and branch
(`feat/f05-partner-api`, `feat/f06-checkin-dashboard`, `feat/f07-event-cancellation`), all cut from
the same `main` commit. The first commit of every W5 PR is earlier than the last commit of the other
two (see the PR "Commits" tabs). All three edited `src/app.js` (wiring) and the merges resolved the
resulting conflicts.

## Decisions

### Stack and why

- **Node.js 22 (plain ESM JavaScript, no build step) + Express 4 + server-rendered HTML** — the
  evaluator host already has Node LTS; no bundler/transpiler keeps every agent's loop fast, and plain
  HTML forms are testable with `curl` and the Node test runner. Only two dependencies: `express`, `pg`.
- **PostgreSQL 16** — row-level locks give a capacity guarantee that can be reasoned about and proven
  (R07), and `timestamptz`/integer cents keep dates and money exact.
- **Docker Compose** for everything (DB + app, and a separate compose project for the gates with a
  tmpfs database), so the host needs nothing besides Docker, Git and Node.
- Tests: Node's built-in `node:test` — unit tests plus integration tests that start the real app
  in-process against the gates database and drive it over HTTP.

### How R07 is guaranteed under concurrency — and proven

There is a **single purchase path** (`purchaseTicket` in `src/sales/service.js`) used by the storefront
and the partner API. It runs in one transaction that starts with
`SELECT * FROM events WHERE id = $1 FOR UPDATE`: the event row is the per-event serialization point.
Inside the lock it checks the status (published), counts occupied seats from `tickets`
(`pending + confirmed`, never a cached counter), and inserts the pending ticket only if
`occupied < capacity`. Every other seat-changing operation takes **the same lock**: capacity edits
(rejecting values below `pending + confirmed`), cancellation and check-in. Because it is a database
lock, the guarantee holds for any number of app processes and pool connections.

Proof, at three levels:
1. **Gates** (`test/integration/concurrency.test.js`, `partner-api.test.js`, `events.test.js`): 10 rounds of
   30 parallel storefront purchases on capacity-5 events (exactly 5 accepted each time), mixed
   storefront + partner rounds, purchases racing capacity edits, and two rounds of 30 concurrent API
   purchases — always asserting `occupied ≤ capacity` in the database.
2. **The brief's exact pipeline** (`seq 30 | xargs -P 30 curl …`) in `scripts/burst.sh`, run on many fresh
   events against the real stack (results in [docs/verification/](docs/verification/)).
3. **The evaluator flow** (`scripts/evaluator-flow.mjs`, steps 15 E4/E5) and the independent evaluators,
   who ran their own bursts.

### How the asynchronous gateway response works

The purchase never waits for the gateway (R06). Inside the purchase transaction, the simulated
gateway (`src/sales/gateway.js`) decides the outcome and delay from the card ending — `0001`
approved / `0002` declined in 2–5 s, `0003` approved / `0004` declined in 30–40 s, any other ending
declined in 2–5 s — and the charge is **persisted** in `gateway_charges` with `respond_at`. A gateway
worker (`src/sales/gateway-worker.js`, started with the server) polls every 200 ms and delivers each
due response in its own short transaction:

```sql
UPDATE tickets SET status = 'confirmed' | 'declined' WHERE id = $1 AND status = 'pending'
```

That conditional update is what makes cancellation final (R11): a response that arrives after the
event was cancelled finds the ticket `cancelled`/`refunded` and changes nothing. When a response and a
cancellation race, PostgreSQL row locks order them: approval first → the cancellation turns
`confirmed` into `refunded`; cancellation first → the worker's predicate no longer matches. Because
responses are persisted, they survive restarts. Default windows are 2.0–4.3 s and 30.5–39.5 s (inside
the brief's windows with margin for the poll and a page reload); tests shorten them only through
`GATEWAY_*` environment variables set in `docker-compose.gates.yml`.

### How evaluation was isolated from implementation

- Implementers: the orchestrating Claude Code session (Opus 5.5) implemented F01–F04 and F08; three
  separate implementer subagents built F05, F06 and F07 in parallel worktrees.
- Evaluators: **every** evaluation was a **new Claude Code subagent with empty context** (never the
  implementer, never reused), given only the repo URL, the feature ID and the commit SHA. Following
  [docs/evaluation-guide.md](docs/evaluation-guide.md), each one cloned the repo into its own fresh
  directory, checked out the commit, ran the stack on its own port / compose project, executed every
  contract item with real commands, wrote **one new report** (date, evaluated commit, tool/model,
  per-item verdict + evidence) and committed only that file, as `Catraca Evaluator Agent`. Evaluators
  were forbidden to edit code or contracts. Reports are never edited afterwards —
  `git log --format="%h %ad" --date=iso -- <report>` shows a single commit for each.
- Finally the integrated product on `main` was verified from a clean clone with the full evaluator
  workflow (steps 1–18), recorded in [docs/verification/](docs/verification/).

### Other decisions

- One server for web and API (`$WEB = $API`); API errors are JSON, web pages are HTML in pt-BR with the
  brief's literal messages.
- Fixed `-03:00` time zone; prices typed in reais (`100,00`) stored as cents; ticket codes are 8
  characters from an alphabet without `Z`, `O`, `0`, `I`, `1`, `L` (so `ZZZZZZZZ` is never valid).
- Organizer isolation: every organizer query filters `organizer_id = current user`; another
  organizer's event is indistinguishable from a nonexistent one (404 page with no data).
- The management page is extensible through a section registry (F03), which let F06 and F07 be built in
  parallel without editing F03's views.

## Out of scope

As in the brief: deployment, real gateway / e-mail / notifications, mobile and visual design,
organizer sign-up, multi-ticket purchases / seat maps / participant cancellation or transfer,
real-time updates (reload the page), time-zone handling.
