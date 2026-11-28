# F04 — Ticket Sales & Simulated Gateway · Evaluation contract

## Prerequisites

- Fresh clone at the evaluated commit, `npm run up` (default gateway timings), `WEB=http://localhost:3000`.
- Jars: `ja` (organizer A), new participant jar `jn` created via `/register`, seed participant jar `jp`.
- Helper to create + publish an event as A: `POST /organizer/events` (fields `name, venue, startsAt, capacity, price`) then `POST /organizer/events/$E/publish`.
- DB checks via `docker compose exec -T db psql -U catraca -d catraca -tAc "<sql>"`.

## Items

| # | Item | How to verify | Pass when |
|---|---|---|---|
| C1 | Storefront shows only published (R02, R05) | create draft D and published P (capacity 2); `curl -s $WEB/` ; `curl -s -o /dev/null -w "%{http_code}" $WEB/events/$D` | `/` lists P with `Vagas disponíveis: 2`, not D; `/events/$D` → 404 |
| C2 | Purchase answers immediately as pending (R06, R05) | `time curl -s -b jn -o /dev/null -w "%{http_code}" -d cardNumber=4000000000000001 $WEB/events/$P/purchase`; immediately `curl -s -b jn $WEB/my-tickets`; `curl -s $WEB/` | 303 in < 1 s; ticket row shows `pendente`; P shows `Vagas disponíveis: 1` |
| C3 | `0001` confirmed within 5 s (R08, R09) | reload `/my-tickets` every second for 5 s | `confirmado` appears ≤ 5 s after purchase; row shows event name, status and an 8-char code |
| C4 | Gateway windows (R08) | buy with `…0002`, `…0009`, `…0003`, `…0004`; poll status in DB (`select status, updated_at - created_at from tickets where …`) | `0002` and `0009` declined in 2–5 s; `0003` confirmed and `0004` declined in 30–40 s; stays `pending` before that |
| C5 | Decline releases seat (R05, R08) | event cap 1: buy `…0002`; check `/events/$X` immediately and after 6 s | immediately `Ingressos esgotados`; after decline the purchase form is back and storefront shows `Vagas disponíveis: 1` |
| C6 | Invalid card rejected before ticket (R06) | `-d cardNumber=123`, `-d cardNumber=40000000000000011`, `-d cardNumber=4000-0000-0000-0001`; count tickets before/after | 422 `Número do cartão deve ter 16 dígitos`; ticket count unchanged |
| C7 | Sold out on storefront (R07) | event cap 1 with one pending `…0003` ticket: `curl -s -b jp $WEB/events/$X`; `curl -s -b jp -w "%{http_code}" -d cardNumber=4000000000000001 $WEB/events/$X/purchase` | page shows `Ingressos esgotados` and no card form; POST → 409 with `Ingressos esgotados` |
| C8 | Concurrency (R07, R03) | `npm run gates` → `concurrency.test.js` (10 rounds × 30 parallel purchases on cap 5, mixed-channel round, capacity-edit race) | all pass; asserts exactly 5 accepted per round and DB `occupied ≤ capacity` |
| C9 | My tickets isolation (R09) | seed participant `jp` opens `/my-tickets` | does not show `jn`'s tickets; codes unique (`select count(*) - count(distinct code) from tickets` = 0) |
| C10 | Price recorded at purchase (R03) | buy P at R$ 100,00; as A edit price to `150,00`; buy again; `select price_cents from tickets where event_id='$P' order by created_at` | `10000` then `15000` |
| C11 | Visitor cannot buy (R06) | `curl -s $WEB/events/$P`; `curl -s -o /dev/null -w "%{http_code} %{redirect_url}" -d cardNumber=4000000000000001 $WEB/events/$P/purchase` | page shows `Entre para comprar` and no form; POST → 302 `/login`; no ticket created |
| C12 | Late gateway result ignored (R08, R11) | `npm run gates` → test `late gateway result does not change a non-pending ticket` | passes |
| C13 | Registered participant end to end (XF-04) | C2–C3 with the participant created through `/register` | passes |
| C14 | F03 → F04 integration (XF-05) | draft D not purchasable (`POST /events/$D/purchase` → 404); publish D → listed and purchasable; C10 price; on a sold-out event, A raises capacity by 1 → storefront shows the form again | all as described |
| C15 | Automated tests | `npm run gates` | exit 0 |

## Mapping

| Criterion | Items |
|---|---|
| F04-AC1 | C1 |
| F04-AC2 | C2 |
| F04-AC3 | C3, C4 |
| F04-AC4 | C5 |
| F04-AC5 | C6 |
| F04-AC6 | C7 |
| F04-AC7 | C8 |
| F04-AC8 | C3, C9 |
| F04-AC9 | C10 |
| F04-AC10 | C11 |
| F04-AC11 | C12 |
| XF-04 (F02 → F04) | C11, C13 |
| XF-05 (F03 → F04) | C1, C10, C14 |
| all | C15 |
