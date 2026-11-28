# F08 — Integrated Acceptance Flow · Plan

1. Cookie-jar HTTP client + HTML extractors inside `scripts/evaluator-flow.mjs`.
2. Steps 2–4 (draft invisible, past date rejected, publish visible with seats/price).
3. Steps 5–8 (storefront purchase confirm ≤ 5 s, API slow decline, sold out both channels, release after 45 s, T3).
4. Steps 9–10 (capacity rules, price change, dashboard E1, check-in messages).
5. Step 11 (organizer B isolation, E2/C3, participant + visitor on A's URL, C3 on E1).
6. Steps 12–14 (E3 cancellation before slow response, API/storefront exclusion, refunded/cancelled, check-in `Evento cancelado`, dashboard E3).
7. Steps 15–16 (two bursts E4/E5 through the script's own parallel fetch, dashboard; 401/422/404).
8. `scripts/burst.sh` with the brief's exact `xargs` pipeline.
9. Run both against `main` after the W5 merges; fix any integration failure found (in the owning feature).
