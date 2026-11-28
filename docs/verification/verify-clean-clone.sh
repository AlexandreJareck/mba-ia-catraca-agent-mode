#!/usr/bin/env bash
# Final integrated verification: evaluator workflow steps 1-17 on a clean clone of main (Linux).
set -u
WEB=http://localhost:3000; API=$WEB; KEY=catraca-partner-key-2026
say() { echo; echo "### $*"; echo "\$ ${CMD:-}"; }
run() { CMD="$*"; echo "\$ $*"; eval "$@"; echo "[exit $?]"; }

echo "## Environment"
run 'cat /etc/os-release | head -2; uname -sr; node -v; npm -v; git --version; docker version --format "docker server {{.Server.Version}}"; docker compose version'
echo "date: $(date -Iseconds)"

echo; echo "## Step 1 — clean clone + single start command"
D=/work/catraca-clean; rm -rf "$D"; mkdir -p /work
run "git clone -q https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode $D && cd $D && git log -1 --format='main at %H (%s)' && ls -A | head -30"
cd "$D"
run 'docker ps -a --filter label=com.docker.compose.project=catraca -q | wc -l; docker volume ls -q | grep -c "^catraca_" || true'
START=$(date +%s)
run 'npm run up 2>&1 | tail -6'
echo "up took $(( $(date +%s) - START ))s"
run 'curl -s -w " HTTP %{http_code}\n" $WEB/health'
run 'curl -s -o /dev/null -w "seed login organizer A: %{http_code} -> %{redirect_url}\n" -d "email=organizador.a@catraca.test&password=catraca123" $WEB/login'

echo; echo "## Steps 2-16 — scripts/evaluator-flow.mjs (real gateway timings)"
run 'docker compose exec -T app printenv | grep -c GATEWAY_ || true'
run 'WEB=$WEB KEY=$KEY node scripts/evaluator-flow.mjs'

echo; echo "## Step 15 extra — brief pipeline burst on 8 more fresh events"
run 'WEB=$WEB KEY=$KEY bash scripts/burst.sh 8'

echo; echo "## Step 16 — manual curl of auth/validation errors"
run 'curl -s -w " %{http_code}\n" $API/api/partner/events'
run 'curl -s -w " %{http_code}\n" -H "X-Api-Key: errada" $API/api/partner/events'
run 'curl -s -w " %{http_code}\n" -X POST -H "Content-Type: application/json" -d "{\"buyerEmail\":\"a@b.co\",\"cardNumber\":\"4000000000000001\"}" $API/api/partner/events/x/purchases'
run 'curl -s -w " %{http_code}\n" -X POST -H "X-Api-Key: errada" -H "Content-Type: application/json" -d "{\"buyerEmail\":\"a@b.co\",\"cardNumber\":\"4000000000000001\"}" $API/api/partner/events/x/purchases'
run 'curl -s -w " %{http_code}\n" $API/api/partner/tickets/tkt_x'
run 'curl -s -w " %{http_code}\n" -H "X-Api-Key: errada" $API/api/partner/tickets/tkt_x'
E=$(curl -s -H "X-Api-Key: $KEY" $API/api/partner/events | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const a=JSON.parse(s);console.log(a.length?a[0].id:'evt_none')})")
run "curl -s -w ' %{http_code}\n' -X POST -H 'X-Api-Key: $KEY' -H 'Content-Type: application/json' -d '{\"buyerEmail\":\"a@b.co\",\"cardNumber\":\"123\"}' $API/api/partner/events/$E/purchases"
run "curl -s -w ' %{http_code}\n' -H 'X-Api-Key: $KEY' $API/api/partner/tickets/tkt_inexistente"

echo; echo "## Step 17 — gates, stop, restart"
run 'npm run gates 2>&1 | grep -E "^gates-1  \| # (tests|pass|fail)|check-syntax|GATES"'
run 'npm run down 2>&1 | tail -3'
run 'echo "project containers (running or stopped): $(docker ps -a --filter label=com.docker.compose.project=catraca -q | wc -l)"; echo "gates containers: $(docker ps -a --filter label=com.docker.compose.project=catraca-gates -q | wc -l)"; docker ps --format "{{.Names}}" | grep -i catraca || echo "docker ps: no catraca container"'
run 'curl -s -m 3 $WEB/health || echo "curl exit $? — port 3000 not answering"'
run 'npm run up 2>&1 | tail -2'
run 'docker compose logs app 2>&1 | grep -E "seed applied|listening|rror" | tail -4'
for u in organizador.a organizador.b participante; do
  run "curl -s -o /dev/null -w '$u login after restart: %{http_code} -> %{redirect_url}\n' -d 'email=$u@catraca.test&password=catraca123' $WEB/login"
done
run 'docker compose exec -T db psql -U catraca -d catraca -tAc "select email, role from users where email like '"'"'%@catraca.test'"'"' order by email"'
run 'npm run down 2>&1 | tail -1; docker ps -a --filter label=com.docker.compose.project=catraca -q | wc -l'
echo "finished: $(date -Iseconds)"
