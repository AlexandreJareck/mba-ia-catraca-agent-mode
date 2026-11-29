# F02 — Accounts & Access · Evaluation contract

## Prerequisites

- Fresh clone at the evaluated commit, `npm run up` done, `WEB=http://localhost:3000`.
- Seed credentials (password `catraca123` for all): `organizador.a@catraca.test`, `organizador.b@catraca.test`, `participante@catraca.test`.
- `curl` with cookie jars (`-c jar -b jar`).
- For C10: `API=$WEB`, `KEY=catraca-partner-key-2026`, and a draft event `E` created by organizer A (`curl -s -b ja -d "name=X&venue=Bar&startsAt=<future>&capacity=2&price=10,00" $WEB/organizer/events`, id from the redirect).

## Items

| # | Item | How to verify | Pass when |
|---|---|---|---|
| C1 | Registration creates a signed-in participant | `curl -s -c j1 -b j1 -o /dev/null -w "%{http_code}" -d "name=Ana&email=ana$RANDOM@example.com&password=segredo1" $WEB/register` then `curl -s -b j1 $WEB/` | 303; page shows the user name, `Meus ingressos` and `Sair`, no `Área do organizador` |
| C2 | Registration validation | repeat C1 with the same e-mail; then with `email=nope`; then with `password=123`; then without `name` | each returns 422 with a message (`E-mail já cadastrado` for the duplicate); no session cookie set |
| C3 | No organizer sign-up | `curl -s -c j2 -b j2 -d "name=X&email=x$RANDOM@example.com&password=segredo1&role=organizer" $WEB/register`; then `curl -s -b j2 -o /dev/null -w "%{http_code}" $WEB/organizer` | the account is a participant: `/organizer` returns 403 |
| C4 | Login with seed accounts (XF-01) | `curl -s -c ja -b ja -o /dev/null -w "%{http_code} %{redirect_url}" -d "email=organizador.a@catraca.test&password=catraca123" $WEB/login` (also B and participant) | 302/303 to `/organizer` for organizers, to `/` for the participant |
| C5 | Wrong credentials | `curl -s -w "%{http_code}" -d "email=organizador.a@catraca.test&password=errada" $WEB/login` | 401 and body contains `E-mail ou senha inválidos` |
| C6 | Logout invalidates the session | with jar `ja` from C4: `curl -s -b ja -c ja -X POST $WEB/logout`, then reuse the **old** cookie value (`curl -s -o /dev/null -w "%{http_code}" -H "Cookie: catraca_sid=<old>" $WEB/organizer`) | 302 to `/login` |
| C7 | Organizer area guarded (R13) | visitor: `curl -s -o /dev/null -w "%{http_code} %{redirect_url}" $WEB/organizer` and `$WEB/organizer/events/anything`; participant (seed) jar: same URLs | visitor 302 → `/login`; participant 403 with `Acesso restrito a organizadores`; neither body contains event data |
| C8 | Seed survives restart (XF-01) | `npm run down && npm run up`, then repeat C4 | all three logins still succeed |
| C10 | Cross-site POSTs rejected (F02-AC5) | `curl -s -c jx -b jx -D - -o /dev/null -H "Origin: http://evil.example" -d "email=participante@catraca.test&password=catraca123" $WEB/login`; same with `-H "Sec-Fetch-Site: cross-site"`; same with `-H "Origin: $WEB"`; organizer A jar: `curl -s -b ja -o /dev/null -w "%{http_code}" -H "Origin: http://evil.example" -X POST $WEB/organizer/events/$E/publish` on a draft E, then check its status; `curl -s -o /dev/null -w "%{http_code}" -H "X-Api-Key: $KEY" -H "Origin: http://evil.example" $API/api/partner/events` | evil Origin and cross-site → 403 with `Envio de formulário a partir de outro site não é permitido` and no `Set-Cookie`; same Origin → 303; publish → 403 and E still `draft`; partner API → 200 |
| C9 | Automated tests | `npm run gates` | exit 0, `test/integration/auth.test.js` passes |

## Mapping

| Criterion | Items |
|---|---|
| F02-AC1 | C1, C2, C3 |
| F02-AC2 | C4, C5 |
| F02-AC3 | C6 |
| F02-AC4 | C7 |
| F02-AC5 | C10, C9 (`hardening.test.js`) |
| XF-01 (F01 → F02) | C4, C8 |
| all | C9 |
