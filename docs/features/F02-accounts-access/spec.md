# F02 — Accounts & Access · Spec

PRD: [../../prd.md#f02--accounts--access](../../prd.md) · Rules: R13 · Wave W2 · Consumes F01

## Decisions

| Topic | Decision |
|---|---|
| Sessions | random 32-byte token (hex) stored in `sessions`, cookie `catraca_sid`, `HttpOnly`, `SameSite=Lax`, `Path=/`, 7-day expiry. Logout deletes the row and clears the cookie. |
| Single login | `/login` serves participants and organizers (role comes from `users.role`). After login: organizer → `/organizer`, participant → `/`. |
| Registration | fields `name`, `email`, `password`; e-mail lower-cased and validated with `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`; password ≥ 6 chars; role is always `participant` (no organizer sign-up — R13 / out of scope). Success signs in and redirects to `/` (303). Errors re-render the form with status 422. Duplicate → `E-mail já cadastrado`. |
| Login error | status 401 + `E-mail ou senha inválidos` (same message for unknown e-mail and wrong password). |
| Guards | `requireOrganizer`: no user → `302 /login`; non-organizer → `403` page `Acesso restrito a organizadores`. `requireParticipant`: no user → `302 /login`; non-participant → `403` `Apenas participantes podem comprar ingressos`. Guards render nothing event-related. |
| Cross-site POSTs (review hardening, F02-AC5) | `rejectCrossSite` (`src/auth/same-origin.js`) runs first for every web request: for non-GET/HEAD/OPTIONS, `Sec-Fetch-Site` `cross-site`/`same-site` → 403; else an `Origin` header (including `null`) whose host differs from `Host` → 403 page `Envio de formulário a partir de outro site não é permitido`. No header → allowed (curl/scripts). Not mounted on `/api`. Complements `SameSite=Lax`. |
| Body parsing | `express.urlencoded({ extended: false })` for web forms. |
| Nav | `layout()` receives `user`; shows `Vitrine`, and `Meus ingressos` (participant) or `Área do organizador` (organizer), `Sair` (POST form), or `Entrar` / `Criar conta`. |

## Files

`src/auth/sessions.js` (create/find/delete), `src/auth/middleware.js`, `src/auth/routes.js`,
`src/auth/views.js`, wiring in `src/app.js`, tests `test/integration/auth.test.js`, `test/integration/hardening.test.js`.
