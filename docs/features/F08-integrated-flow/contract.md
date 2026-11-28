# F08 — Integrated Acceptance Flow · Evaluation contract

## Prerequisites

- Fresh clone of `main` at the evaluated commit, `npm run up` (default timings), bash, curl.
- `WEB=API=http://localhost:3000`, `KEY=catraca-partner-key-2026`.

## Items

| # | Item | How to verify | Pass when |
|---|---|---|---|
| C1 | Automated evaluator flow, steps 2–16 | `node scripts/evaluator-flow.mjs` | exit 0, every line `PASS`, final summary `0 failed` |
| C2 | Burst with the brief's exact pipeline (R07) | `bash scripts/burst.sh 5` | each of the 5 rounds prints `5 202` and `25 409`, followed by dashboard `Confirmados 5` / `Vagas disponíveis 0` within 10 s |
| C3 | API after cancellation (XF-12, R02, R11) | flow steps 13 lines: E3 absent from `GET /api/partner/events`, purchase `404 event_not_available`, `T6 refunded`, `T5 cancelled` | those lines `PASS` |
| C4 | Check-in + dashboard after cancellation (XF-13, R10, R12) | flow step 14 lines: `C6 → Evento cancelado`, E3 dashboard 0/0/0/0/`R$ 0,00`/1 | those lines `PASS` |
| C5 | Cancellation before slow response (XF-14, R08, R11) | flow step 14 line `T5 still cancelled 45 s after purchase` | `PASS` |
| C6 | Cross-feature figures and isolation (XF-14, R03, R12, R13) | flow step 9 dashboard line (Confirmados 3 … Receita R$ 350,00) and step 11 lines (B list, B/participant/visitor direct URL, C3 invalid on E1) | `PASS` |
| C7 | Independent manual spot check | in a browser: as organizer A open an E1-like event management page, run one check-in; as organizer B open that URL | messages and 404 page as in the flow; screenshot or HTML evidence |

## Mapping

| Criterion | Items |
|---|---|
| F08-AC1 | C1, C7 |
| F08-AC2 | C2 |
| XF-12 (F05 → F08) | C3 |
| XF-13 (F06 → F08) | C4 |
| XF-14 (F07 → F08) | C5, C6 |
