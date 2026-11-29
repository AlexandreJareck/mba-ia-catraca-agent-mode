# F03 — Event Management · Spec

PRD: [../../prd.md#f03--event-management](../../prd.md) · Rules: R01, R02, R03, R04, R05, R13 · Wave W3 · Consumes F01, F02

## Routes (all behind `requireOrganizer`)

| Method & path | Behavior |
|---|---|
| `GET /organizer` | table of **own** events: name, start, status label (`Rascunho`, `Publicado`, `Cancelado`), link to management page; link `Novo evento` |
| `GET /organizer/events/new` | form `name`, `venue`, `startsAt` (`datetime-local`), `capacity`, `price` (reais, e.g. `100,00`) |
| `POST /organizer/events` | validate → insert as `draft` → `303 /organizer/events/{id}`; invalid → `422` form with errors, nothing inserted |
| `GET /organizer/events/:id` | management page (owner only, via `loadOwnedEvent`): title `#event-name`, status `#event-status`, details, edit form `#edit-form` (absent when cancelled), publish button (draft only), then registered sections (F06/F07) sorted by `order` |
| `POST /organizer/events/:id` | edit (same validation + R03 capacity check) → `303` back with `Evento atualizado`; invalid → `422` page with error |
| `POST /organizer/events/:id/publish` | draft → published, `303` back; otherwise `409` page with error |

`loadOwnedEvent` loads `events where id = :id and organizer_id = req.user.id`; if absent (nonexistent **or**
another organizer's) it answers `404` with the page `Evento não encontrado` and no event data (R13).

## Validation (R01) — `src/events/validation.js`

| Field | Rule | Message |
|---|---|---|
| name | trimmed, 1–120 chars | `Informe o nome do evento` |
| venue | trimmed, 1–200 chars | `Informe o local do evento` |
| startsAt | `YYYY-MM-DDTHH:MM` at `-03:00`, strictly after `now()` (create **and** edit) | `A data de início precisa estar no futuro` / `Data e hora inválidas` |
| capacity | `/^\d+$/`, integer ≥ 1 | `A lotação deve ser um número inteiro maior ou igual a 1` |
| price | `parseReais` > 0 | `O preço deve ser maior que zero` |

## Edit under lock (R03)

```
BEGIN
SELECT * FROM events WHERE id=$1 AND organizer_id=$2 FOR UPDATE      -- lockEvent
if status = 'cancelled' → reject 'Evento cancelado não pode ser editado'
{pending, confirmed} = seatCounts(client, id)
if capacity < pending + confirmed → reject 'A lotação não pode ser menor que as vagas ocupadas (N)'
UPDATE events SET name, venue, starts_at, capacity, price_cents, updated_at
COMMIT
```

Purchases (F04) and cancellation (F07) take the same row lock, so the capacity check can never race
with a purchase. Price changes only touch `events.price_cents`; existing tickets keep their own
`price_cents` (R03).

## Section registry (`src/events/sections.js`) — interface for W5

```js
registerSection({ id, order, render: async ({ event, user, req, counts, flash }) => htmlString })
renderSections(ctx)      // used by the management page
```
`counts` = `seatCounts` result; `flash` = `{ type, text, section }` passed by POST handlers that
re-render the page via `renderManagementPage(req, res, { status, flash })` (exported by
`src/events/routes.js`).

## Redirect confirmations (`src/events/flash.js`) — review hardening, F03-AC8

POST handlers that redirect use `flashUrl(eventId, key)` → `/organizer/events/:id?ok=<key>`; the GET
handler resolves the text with `flashFor(req.query.ok)` from a fixed registry (`updated` → `Evento atualizado`,
`published` → `Evento publicado`; F07 registers `cancelled`). Unknown keys or free text show nothing.

## Seats (`src/events/seats.js`)

`seatCounts(db, eventId)` → `{ pending, confirmed, occupied }` (counts by status);
`availableSeats(event, counts)` → `event.status === 'cancelled' ? 0 : max(0, capacity − occupied)` (R05).

## Files

`src/events/{service,validation,seats,sections,middleware,routes,views}.js`, wiring in `src/app.js`,
tests `test/integration/events.test.js`, `test/unit/validation.test.js`.
