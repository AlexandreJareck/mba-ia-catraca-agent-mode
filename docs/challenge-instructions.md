# Catraca: From Brief to Product in Agent Mode — execution instructions

> These are the execution instructions the project follows. The complete brief in
> [brief.md](brief.md) is the source of truth for product behavior, the partner
> API contract, the acceptance criteria and the evaluator workflow.

Execute the "Catraca: From Brief to Product in Agent Mode" challenge. Read rules R01–R13, the partner API contract, acceptance criteria, evaluator workflow and deliverables before planning or implementing. Keep the brief available to implementation and evaluation agents. Preserve its exact required behavior and literal response text.

Required outcome: one public GitHub repository for Catraca, the complete project pushed to it, all required PRs merged, the finished product and artifacts on `main`. The 8–12 hour effort estimate is a reference, not permission to omit requirements.

## 1. Plan the features and their interfaces

A PRD with at least five features, each with an ID, responsibilities, what it provides and consumes, dependencies and acceptance criteria. A dependency graph, waves, and at least one wave with two or more features implemented in parallel. For every dependency in the graph, at least one cross-feature criterion proving that the provided behavior works in the consuming feature. Every rule R01–R13 cited in at least one criterion. An out-of-scope section consistent with the brief.

For each feature: a spec (technical decisions), a step-by-step plan, and an evaluation contract (prerequisites and items verifiable through commands or observable behavior). Every acceptance criterion of the feature maps to at least one contract item. Each relevant cross-feature criterion is covered in the contract of at least one feature involved.

## 2. Implement the complete product

Four roles: visitor without login; participant with registration, sign-in and sign-out; organizers created by the seed; partner authenticated by an API key. Participants see their own tickets. Organizers see and operate only their own events, including when someone opens another organizer's event management URL directly. Participants and visitors cannot access the organizer area.

Implement R01–R13 in full. Explicitly verify these edge cases:

- An event requires a name, a future start date and time when created and edited, a venue, integer capacity of at least 1, and a price greater than zero in reais. It starts as a draft. Only published, non-cancelled events appear in the storefront and partner API and accept purchases. Reject capacity reductions below `pending + confirmed`; allow increases. A price change does not alter prices recorded for earlier purchases.
- Each purchase is for one ticket. An accepted purchase starts as `pending`, immediately occupies a seat, and returns without waiting for the gateway. A `declined` ticket releases its seat. Available seats equal `capacity − pending − confirmed`, or zero for a cancelled event. Never exceed capacity when storefront and API purchases occur concurrently or compete with a capacity edit.
- Status labels and API values: `pending`, `confirmed`, `declined`, `cancelled`, `refunded`. Check-in is a separate field (`checkedIn`), not a status. Every ticket has a unique code. "My Tickets" displays each purchased ticket's event, status and code.
- Default-mode simulated gateway approves card endings `0001` and `0003`, declines `0002`, `0004` and every other ending, with the 2–5 s or 30–40 s response windows. Reject a card number that does not contain exactly 16 digits before creating a ticket. Shorter delays may be configurable for tests, but default mode keeps the brief's timing and requires no real payment key.
- Check-in applies the first true condition in R10's order: nonexistent code or code for another event; cancelled event; unconfirmed ticket; already used ticket; entry allowed. Exact messages from the brief. If the check-in field remains visible after cancellation, the same order applies.
- Only a published event may be cancelled. Cancellation is irreversible: remove the event from the storefront and API, prevent further purchases, edits and republication. Within 10 seconds, `confirmed` → `refunded`, `pending` → `cancelled`. Later gateway responses must not change those states, including responses arriving close to the cancellation.
- The dashboard includes sales from both channels. Confirmed counts tickets even after check-in; check-ins count only confirmed tickets that were checked in; pending, available seats and refunded per R05 and R12; revenue uses the price paid for each ticket that remains confirmed. Refunded tickets no longer contribute to revenue or the confirmed count.

## 3. Meet the fixed API contract

`GET /api/partner/events`, `POST /api/partner/events/{eventId}/purchases`, `GET /api/partner/tickets/{ticketId}` with exactly the fields, types, HTTP status codes and JSON bodies of the brief. IDs are strings. The list contains only published, non-cancelled events with real `availableSeats`. Ticket lookup works for both channels. API purchases are not linked to participant accounts but count equally toward capacity, dashboard, check-in and cancellation.

All three routes require `X-Api-Key`; missing/invalid key takes precedence: `401 {"error":"unauthorized"}`. Purchase error order after the key: invalid body → `422 invalid_request`; nonexistent, draft or cancelled event → `404 event_not_available`; no seat → `409 sold_out`. Accepted purchase → `202` with a `pending` ticket. Unknown ticket → `404 ticket_not_found`.

## 4. Build the harness and document execution

One command starts the entire product from a clean clone and loads the seed with no additional step; one command stops everything it started (no product port responding, no project container running); one command runs the project gates, including automated tests, and passes on `main`. Stop + start again works, including the seed.

The seed is idempotent and creates two organizers and one participant; credentials and the partner API key go in the README. A root `AGENTS.md` with commands, project rules and artifact map; tool-specific instruction files point to it.

README: prerequisites; start, stop and gate commands; product and API addresses; credentials and key; map of every artifact; links to the parallel wave's PRs; technical decisions (stack, how R07 is enforced and proven under concurrency, how asynchronous gateway responses work, how evaluators were isolated from implementers).

Evaluator environment: Linux or macOS with Docker, Git and Node.js LTS. Any other runtime runs in a container. Deployment, a real gateway and the brief's out-of-scope items are outside this deliverable.

## 5. Execute waves, integrate through PRs, and evaluate independently

Features implemented by agents in wave order. In at least one wave with two or more features, work concurrently, each feature on its own branch in a worktree. Open PRs, merge into `main`, keep the PRs visible. Overlap proof: the first commit of each PR in that wave precedes the last commit of the other PRs.

The implementing agent never evaluates its own feature. A separate agent (another session or a new subagent with empty context) executes the contract. Each evaluation attempt creates a new report with the date, evaluated commit, tool and model, verdict for every item and concrete evidence. Reports are never modified after the commit that created them. Failed item → fix → new evaluation, until the most recent report approves every item.

A project state file lists every feature, its actual status and the existing path to its most recent evaluation report. At delivery, all features complete and their latest reports approve all items.

## 6. Verify the integrated delivery

After the final merge, run the gates and perform all steps 1–18 of the Evaluator Workflow, in order, against `main` from a clean clone (step 18 included). Run the two required concurrency rounds (30 concurrent API purchases on a fresh capacity-5 event → exactly 5×202 and 25×409) plus additional bursts on fresh events. Verify the PRD, graph, waves, criteria and R01–R13 coverage, every spec/plan/contract, cross-feature coverage, unmodified approved reports, project state, `AGENTS.md`, README and the parallel-work proof. Do not declare delivery complete while any check or artifact is missing.
