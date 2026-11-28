# F06 — Check-in & Dashboard · Evaluation contract

F06 is built in parallel with F05 (partner API) and F07 (cancellation), so on its own branch the
partner HTTP API and the cancel button do not exist yet. Items therefore create tickets through
the storefront (F04) or directly through F04's `purchaseTicket({ channel: 'partner' })` (in the
automated tests), and simulate a cancelled event with SQL. End-to-end cross checks with F05/F07 are
in F08's contract.

## Prerequisites

- Fresh clone at the evaluated commit, `npm run up` (default gateway timings), `WEB=http://localhost:3000`.
- Jars: `ja` (organizer A), `jb` (organizer B), `jn` and `jn2` (two participants registered via `/register`).
- SQL: `docker compose exec -T db psql -U catraca -d catraca -tAc "<sql>"`.
- Read a metric: `curl -s -b ja $WEB/organizer/events/$E | grep -o 'data-metric="confirmed">[^<]*'` (also `pending`, `checkins`, `available`, `revenue`, `refunded`).
- Check-in: `curl -s -b ja -d "code=$C" $WEB/organizer/events/$E/checkin | grep -o '<p id="checkin-result">[^<]*'`.

## Items

| # | Item | How to verify | Pass when |
|---|---|---|---|
| C1 | Sections on the management page (R04) | `curl -s -b ja $WEB/organizer/events/$E` | contains `Painel`, `<dl id="dashboard">` with the six `data-metric` values and the check-in form (`name="code"`) |
| C2 | `Entrada liberada` then `Ingresso já utilizado` (R10) | E published cap 3 at `100,00`; `jn` buys with `4000000000000001`; after 5 s read its code C1 in `/my-tickets` (`confirmado`); check-in C1 twice | first `Entrada liberada`, second `Ingresso já utilizado` |
| C3 | `Ingresso não confirmado` (R10) | `jn2` buys E with `4000000000000004` (pending ~35 s) → code C2; check-in C2; later (after ~40 s, `recusado`) check-in C2 again | both `Ingresso não confirmado` |
| C4 | `Ingresso inválido para este evento` (R10) | check-in `ZZZZZZZZ`; organizer B creates/publishes F, `jn` buys F with `…0001`, use that code on E | both `Ingresso inválido para este evento` |
| C5 | `Evento cancelado` and order (R10) | event G published, `jn` buys with `…0001`, wait 5 s (code C7); `update events set status='cancelled' where id='$G'`; check-in C7, `ZZZZZZZZ`, and C4's F code on G; `npm run gates` → `checkin.test.js` order tests | C7 → `Evento cancelado`; the other two → `Ingresso inválido para este evento`; tests pass |
| C6 | Check-in keeps status, sets flag (R10) | `select status, checked_in from tickets where code='$C1'` | `confirmed|t` |
| C7 | Concurrent check-in | `npm run gates` → `concurrent check-ins of one code allow exactly one entry` | passes |
| C8 | Dashboard figures (R05, R12) | on E after C2–C3: read the six metrics; after C2's ticket declines read again | first: Confirmados 1, Pendentes 1, Check-ins 1, Vagas disponíveis 1, Receita `R$ 100,00`, Estornados 0; later: Pendentes 0, Vagas disponíveis 2, Confirmados 1 |
| C9 | Revenue per purchase price (R03, R12, XF-09) | H published cap 3 at `100,00`; two storefront `…0001` purchases; A edits price to `150,00`; third purchase `…0001`; wait 5 s | Confirmados 3, Vagas disponíveis 0, Receita `R$ 350,00` |
| C10 | Refunded counted, not revenue (R12) | `update tickets set status='refunded' where code='$C1'` (simulated cancellation effect) and read E metrics | Estornados 1, Confirmados 0, Check-ins 0, Receita `R$ 0,00` |
| C11 | Both channels counted, partner codes accepted (XF-09, R09) | `npm run gates` → `dashboard counts storefront and partner tickets` and `check-in accepts partner-channel codes` | pass |
| C12 | Owner only (XF-08, R13) | `curl -s -b jb -w "%{http_code}" -d "code=$C1" $WEB/organizer/events/$E/checkin`; `curl -s -b jb $WEB/organizer/events/$E` | 404 `Evento não encontrado`; no `checkin-result`, no metric values; `checked_in` unchanged |
| C13 | Automated tests | `npm run gates` | exit 0, `checkin.test.js` and `dashboard.test.js` pass |

## Mapping

| Criterion | Items |
|---|---|
| F06-AC1 | C2, C3, C4, C5 |
| F06-AC2 | C6, C7 |
| F06-AC3 | C1, C8, C9, C10 |
| XF-08 (F03 → F06) | C1, C12 |
| XF-09 (F04 → F06) | C3 (declined frees seat), C8, C9, C11 |
| all | C13 |
