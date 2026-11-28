# F08 — Integrated Acceptance Flow · Spec

PRD: [../../prd.md#f08--integrated-acceptance-flow](../../prd.md) · Rules: R01–R13 · Wave W6 · Consumes F05, F06, F07

## `scripts/evaluator-flow.mjs`

Node 22 script (no dependencies) that replays steps 2–16 of the evaluator workflow
([brief](../../brief.md#fluxo-do-avaliador)) against a running stack:

- `WEB`, `API` (default `http://localhost:3000`), `KEY` (default README key) from env.
- A tiny cookie-jar client drives the web forms exactly as a browser would (`/login`,
  `/register`, `/organizer/events`, `/publish`, `/checkin`, `/cancel`, `/events/:id/purchase`,
  `/my-tickets`), reading results from the HTML (`#checkin-result`, `data-metric`, `#sold-out`, list rows).
- Partner calls use `fetch` with `X-Api-Key`.
- Real default timings are used (slow cards ⇒ the run takes ~2.5 minutes). Waits are the brief's
  (e.g. "45 s after step 6", "before 30 s"), each asserted with timestamps.
- Each check prints `PASS`/`FAIL <step> <description> <evidence>`; exit code 1 if any fails.
  Output is suitable as report evidence.

## `scripts/burst.sh [rounds]`

Bash (curl + xargs, as in the brief) — for each round creates a fresh capacity-5 event as organizer A
via the web forms, publishes it, reads its id from the API list, fires
`seq 30 | xargs -P 30 … | sort | uniq -c`, asserts `5 202` / `25 409`, then waits ≤ 10 s for the
dashboard to show Confirmados 5 and Vagas disponíveis 0. Default 5 rounds.

## Files

`scripts/evaluator-flow.mjs`, `scripts/burst.sh`, README/AGENTS references.
