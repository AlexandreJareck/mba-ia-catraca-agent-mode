# F05 — Partner API · Evaluation contract

## Prerequisites

- Fresh clone at the evaluated commit, `npm run up`, `API=http://localhost:3000`, `KEY=catraca-partner-key-2026`, `WEB=$API`.
- Organizer A jar `ja` to create/publish events (`POST /organizer/events`, `POST /organizer/events/$E/publish`); a registered participant jar `jn`.
- `jq` optional (or `node -e` to parse JSON).

## Items

| # | Item | How to verify | Pass when |
|---|---|---|---|
| C1 | 401 on all routes (missing / wrong key) | for each of `GET $API/api/partner/events`, `POST $API/api/partner/events/x/purchases` (valid body), `GET $API/api/partner/tickets/x`: `curl -s -w " %{http_code}"` without header and with `-H "X-Api-Key: wrong"` | 6 × `{"error":"unauthorized"} 401` |
| C2 | Key precedence over body | `curl -s -w " %{http_code}" -X POST -H "X-Api-Key: wrong" -H "Content-Type: application/json" -d '{bad' $API/api/partner/events/x/purchases` | `{"error":"unauthorized"} 401` |
| C3 | Event list contract (R02, R05) | create draft D and published P (cap 2, `100,00`, start `2026-12-05T21:00`); `curl -s -H "X-Api-Key: $KEY" $API/api/partner/events` | 200 JSON array; P present with exactly keys `id,name,startsAt,priceCents,availableSeats`, `id` string, `priceCents` 10000 (number), `availableSeats` 2 (number), `startsAt` `2026-12-05T21:00:00-03:00`; D absent |
| C4 | Purchase 202 (R06) | `curl -s -w " %{http_code}" -X POST -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d '{"buyerEmail":"t2@example.com","cardNumber":"4000000000000004"}' $API/api/partner/events/$P/purchases` | `202`, body exactly keys `ticketId,code,status` with `status` `pending`; list now shows `availableSeats` 1 |
| C5 | 422 cases | bodies: `{"cardNumber":"123","buyerEmail":"a@b.co"}`, missing `buyerEmail`, `"buyerEmail":"nope"`, `cardNumber` 17 digits, `cardNumber` as number, `[]`, invalid JSON — on a **draft** or nonexistent event id | each `422 {"error":"invalid_request"}` (422 wins over 404) |
| C6 | 404 event_not_available (R02) | valid body to draft D, to `evt_nope` | `404 {"error":"event_not_available"}` |
| C7 | 409 sold_out wins after 404 check (R07) | fill P (cap 2) with `…0003` purchases; buy again with valid body | `409 {"error":"sold_out"}` |
| C8 | Ticket lookup (R09) | `GET /api/partner/tickets/$T` for the C4 ticket; after ~35–40 s again; storefront ticket: `jn` buys P2 with `…0001`, take its id from DB (`select id from tickets where channel='storefront' order by created_at desc limit 1`) and look it up after 5 s | 200 with exactly `ticketId,code,eventId,status,checkedIn`; C4 ticket `pending` then `declined`; storefront ticket `confirmed`, `checkedIn` false |
| C9 | 404 ticket_not_found | `GET /api/partner/tickets/tkt_nope` with key | `404 {"error":"ticket_not_found"}` |
| C10 | API tickets not linked to accounts | `select count(*) from tickets where channel='partner' and user_id is not null`; `jn` `/my-tickets` | `0`; API tickets absent from My Tickets |
| C11 | Concurrency through the API (XF-06, R07) | two fresh published events cap 5; for each run the evaluator burst: `seq 30 \| xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\n" -X POST "$API/api/partner/events/$E/purchases" -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d '{"buyerEmail":"carga{}@example.com","cardNumber":"4000000000000001"}' \| sort \| uniq -c` | each round: exactly `5 202` and `25 409` |
| C12 | Mixed channels share capacity (XF-06) | `npm run gates` → test `storefront and partner purchases share capacity` | passes |
| C13 | Configured key works (XF-07) | C3 with `$KEY` from README succeeds; `docker compose exec app printenv PARTNER_API_KEY` equals README key | 200; equal |
| C14 | Automated tests | `npm run gates` | exit 0, `partner-api.test.js` passes |

## Mapping

| Criterion | Items |
|---|---|
| F05-AC1 | C3 |
| F05-AC2 | C4 |
| F05-AC3 | C5, C6, C7 |
| F05-AC4 | C8, C9 |
| F05-AC5 | C1, C2 |
| F05-AC6 | C10 |
| XF-06 (F04 → F05) | C8 (storefront ticket), C11, C12 |
| XF-07 (F01 → F05) | C1, C13 |
| all | C14 |
