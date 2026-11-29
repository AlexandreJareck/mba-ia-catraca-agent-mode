# F03 — Event Management · Evaluation contract

## Prerequisites

- Fresh clone at the evaluated commit, `npm run up`, `WEB=http://localhost:3000`.
- Jars: `ja` (organizer A), `jb` (organizer B), `jp` (seed participant), logged in via `curl -c <jar> -b <jar> -d "email=…&password=catraca123" $WEB/login`.
- `FUT=$(date -d '+30 days' +%Y-%m-%dT20:00)` (macOS: `date -v+30d +%Y-%m-%dT20:00`), `PAST=$(date -d 'yesterday' +%Y-%m-%dT20:00)`.
- DB access for checks: `docker compose exec -T db psql -U catraca -d catraca -tAc "<sql>"`.

## Items

| # | Item | How to verify | Pass when |
|---|---|---|---|
| C1 | Create valid event as draft | `curl -s -b ja -o /dev/null -w "%{http_code} %{redirect_url}" -d "name=E1&venue=Bar&startsAt=$FUT&capacity=2&price=100,00" $WEB/organizer/events`; open the redirect URL | 303 to `/organizer/events/evt_…`; page shows `E1`, status `Rascunho`; DB row has `status='draft'`, `price_cents=10000` |
| C2 | Past date rejected (R01) | same POST with `startsAt=$PAST` | 422, body contains `A data de início precisa estar no futuro`; no new row in `events` |
| C3 | Other R01 validations | POST with `capacity=0`, `capacity=1.5`, `price=0`, empty `name`, empty `venue` | each 422 with its message; no row created |
| C4 | Edit re-validates future date (R01) | `curl -s -b ja -d "name=E1&venue=Bar&startsAt=$PAST&capacity=2&price=100,00" $WEB/organizer/events/$E` | 422 with the future-date message; DB unchanged |
| C5 | Capacity vs occupied (R03, R05) | publish E (C6), insert 2 pending/confirmed tickets: `insert into tickets(id,event_id,code,channel,price_cents,status) values ('tkt_t1','$E','TSTAAAA1','partner',10000,'pending'),('tkt_t2','$E','TSTAAAA2','partner',10000,'confirmed')`; edit with `capacity=1` then `capacity=3` | `capacity=1` → 422 `A lotação não pode ser menor que as vagas ocupadas`; `capacity=3` → 303 and DB capacity 3 |
| C6 | Publish (R02) | `curl -s -b ja -X POST -o /dev/null -w "%{http_code}" $WEB/organizer/events/$E/publish`; repeat | first 303 and status `Publicado`; second 409 |
| C7 | Management URL per event (R04) | `curl -s -b ja $WEB/organizer/events/$E` | 200; contains `#edit-form` and the event data; URL contains the event id |
| C8 | Organizer isolation (R13) | `curl -s -b jb $WEB/organizer` (list); `curl -s -b jb -w "%{http_code}" $WEB/organizer/events/$E`; `curl -s -b jb -w "%{http_code}" -d "name=Hack&venue=x&startsAt=$FUT&capacity=9&price=1" $WEB/organizer/events/$E`; same for `/publish` | B's list lacks E; every request → 404 `Evento não encontrado`, body has no `E1`/venue/numbers; DB row unchanged |
| C9 | Participant/visitor blocked (XF-03, R13) | `curl -s -b jp -w "%{http_code}" $WEB/organizer/events/$E`; without cookie same URL | 403 / 302 to `/login`; no event data in body |
| C10 | Persistence across restart (XF-02) | `npm run down && npm run up`; `curl -s -b <fresh A jar> $WEB/organizer` | E still listed with same data; price displayed `R$ 100,00` |
| C11 | Capacity edit races purchases (R07) | `npm run gates` → test `capacity edit racing purchases never exceeds capacity` | passes |
| C13 | Fixed confirmations (F03-AC8) | publish a draft: `curl -s -b ja -o /dev/null -w "%{redirect_url}" -X POST $WEB/organizer/events/$E/publish`, open it; edit with valid data and open the redirect; `curl -s -b ja "$WEB/organizer/events/$E?ok=Pague%20no%20pix&s=cancel"` | redirects end in `?ok=published` / `?ok=updated` and the pages show `Evento publicado` / `Evento atualizado`; the crafted URL returns 200 and its body contains neither `Pague no pix` nor a `class="flash` element |
| C12 | Automated tests | `npm run gates` | exit 0, `events.test.js` and `validation.test.js` pass |

## Mapping

| Criterion | Items |
|---|---|
| F03-AC1 | C1, C2, C3 |
| F03-AC2 | C1, C8 |
| F03-AC3 | C4 |
| F03-AC4 | C5, C11 |
| F03-AC5 | C6 |
| F03-AC6 | C7 |
| F03-AC7 | C8 |
| F03-AC8 | C13, C12 (`hardening.test.js`) |
| XF-02 (F01 → F03) | C1 (cents), C10 |
| XF-03 (F02 → F03) | C7, C9 |
| all | C12 |
