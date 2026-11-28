# F01 — Platform & Harness · Evaluation contract

## Prerequisites

- Docker (Compose v2), Git, Node.js LTS; port 3000 free; bash (Linux/macOS, or Git Bash/WSL).
- Work from a **fresh clone** of the commit under evaluation (`git clone <repo> /tmp/x && cd /tmp/x && git checkout <sha>`).
- `WEB=http://localhost:3000`.

## Items

| # | Item | How to verify | Pass when |
|---|---|---|---|
| C1 | Single-command start from clean clone | `npm run up` in the fresh clone, then `curl -s -o /dev/null -w "%{http_code}" $WEB/health` | `up` exits 0 with no other step; health returns `200` |
| C2 | Seed loaded on start | `docker compose exec -T db psql -U catraca -d catraca -tAc "select email, role from users order by email"` | the three seed accounts exist with roles organizer, organizer, participant |
| C3 | Stop stops everything | `npm run down`; `docker ps --filter label=com.docker.compose.project=catraca -q`; `curl -s -m 3 $WEB/health` | no container listed; curl fails to connect |
| C4 | Restart + idempotent seed | `npm run up` again; repeat C2 query with `select count(*) from users where email like '%@catraca.test'` | `up` exits 0; count is exactly 3 (no duplicates, no error in `docker compose logs app`) |
| C5 | Gates run automated tests and pass | `npm run gates` | exit code 0; output shows `node --test` results with `# pass` > 0 and `# fail 0` |
| C6 | No payment key needed | `grep -riE "stripe\|pagar\|api[_-]?secret\|sk_live" docker-compose.yml src/config.js`; `.env` files absent | no real-gateway credential; product starts with defaults only |
| C7 | Ticket code properties (R09) | `node --input-type=module -e "import {newTicketCode} from './src/lib/ids.js'; const s=new Set(); for(let i=0;i<20000;i++) s.add(newTicketCode()); console.log(s.size, [...s].every(c=>/^[A-HJKMNP-Y2-9]{8}$/.test(c)))"`; check `schema.sql` for `code TEXT NOT NULL UNIQUE` | prints `20000 true`; unique constraint present |
| C8 | AGENTS.md and tool pointer | read `AGENTS.md` and `CLAUDE.md` | AGENTS.md has up/down/gates commands, project rules and artifact map; CLAUDE.md points to AGENTS.md |

## Mapping

| Criterion | Items |
|---|---|
| F01-AC1 | C1, C2 |
| F01-AC2 | C3 |
| F01-AC3 | C4 |
| F01-AC4 | C5 |
| F01-AC5 | C6, C1 |
| F01-AC6 | C8 |
| F01-AC7 | C7 |

Cross-feature criteria with F01 as provider (XF-01, XF-02, XF-07) are covered by the consumer
contracts (F02, F03, F05).
