# F07 — Event Cancellation · Evaluation contract

F07 is built in parallel with F05 (partner API) and F06 (check-in/dashboard). On its own branch,
tickets are created through the storefront (F04); API-channel behavior is covered by the automated
tests (F04 `purchaseTicket({ channel: 'partner' })`) and end to end by F08.

## Prerequisites

- Fresh clone at the evaluated commit, `npm run up` (default timings), `WEB=http://localhost:3000`.
- Jars: `ja` (organizer A), `jb` (organizer B), `jn`, `jn2` (participants registered via `/register`).
- SQL: `docker compose exec -T db psql -U catraca -d catraca -tAc "<sql>"`.

## Items

| # | Item | How to verify | Pass when |
|---|---|---|---|
| C1 | Only published can be cancelled (R11) | draft D: `curl -s -b ja -w "%{http_code}" -X POST $WEB/organizer/events/$D/cancel` | 409 with `Só eventos publicados podem ser cancelados`; D still `draft` |
| C2 | Cancel control on management page (XF-10, R04) | `curl -s -b ja $WEB/organizer/events/$P` (published) and for D | P has the `Cancelar evento` form; D has none |
| C3 | Cancel with pending + confirmed (R11, XF-11) | E3 published cap 5: `jn` buys `4000000000000003` (T5, slow), `jn2` buys `4000000000000001` (T6); wait until T6 is `confirmado` (≤ 5 s); before 30 s from T5, `curl -s -b ja -X POST $WEB/organizer/events/$E3/cancel`; then every second for 10 s `select code,status from tickets where event_id='$E3'` | 303; within 10 s T6 `refunded`, T5 `cancelled` |
| C4 | Late gateway response ignored (R08, R11) | 45 s after T5's purchase repeat the query; `select delivered_at is not null from gateway_charges where ticket_id='<T5 id>'` | T5 still `cancelled`, T6 still `refunded`; charge marked delivered (response arrived and was ignored) |
| C5 | Leaves storefront, no sales (R02, R11) | `curl -s $WEB/` ; `curl -s -o /dev/null -w "%{http_code}" $WEB/events/$E3`; `curl -s -b jn -w "%{http_code}" -d cardNumber=4000000000000001 $WEB/events/$E3/purchase` | E3 not listed; page 404; purchase 404 `Evento não disponível`, no new ticket |
| C6 | Not editable nor republishable (R11, XF-10) | `curl -s -b ja $WEB/organizer/events/$E3` (no `id="edit-form"`); POST edit with valid fields; POST `/publish`; POST `/cancel` again | edit 409/422 with `Evento cancelado não pode ser editado`; publish 409; cancel 409; DB status stays `cancelled` |
| C7 | Available seats 0 (R05) | `npm run gates` → `cancelled event has zero available seats` | passes |
| C8 | Race purchases vs cancellation | `npm run gates` → `cancellation racing purchases leaves no pending or confirmed ticket` and `late approval after cancellation is ignored` | pass |
| C9 | Partner-channel tickets transitioned (XF-11) | `npm run gates` → `cancellation transitions storefront and partner tickets` | passes |
| C10 | Owner only (R13) | `curl -s -b jb -w "%{http_code}" -X POST $WEB/organizer/events/$P/cancel` | 404 `Evento não encontrado`; P still published |
| C12 | Cancel confirmation (XF-10) | on a published event: `curl -s -b ja -o /dev/null -w "%{http_code} %{redirect_url}" -X POST $WEB/organizer/events/$P/cancel`; open the redirect URL | 303 to `/organizer/events/$P?ok=cancelled`; page shows `Evento cancelado. Ingressos confirmados foram estornados e pendentes cancelados.` and `<p id="cancelled-banner">Evento cancelado</p>` |
| C11 | Automated tests | `npm run gates` | exit 0, `cancellation.test.js` passes |

## Mapping

| Criterion | Items |
|---|---|
| F07-AC1 | C1 |
| F07-AC2 | C5 |
| F07-AC3 | C3 |
| F07-AC4 | C4, C8 |
| F07-AC5 | C6 |
| F07-AC6 | C7 |
| XF-10 (F03 → F07) | C2, C6, C10, C12 |
| XF-11 (F04 → F07) | C3, C4, C8, C9 |
| all | C11 |
