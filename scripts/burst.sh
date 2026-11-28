#!/usr/bin/env bash
# F08 — concurrency burst (brief step 15) on N fresh capacity-5 events.
# Usage: bash scripts/burst.sh [rounds]   (needs `npm run up`; env WEB, API, KEY optional)
set -euo pipefail
ROUNDS="${1:-5}"
WEB="${WEB:-http://localhost:3000}"
API="${API:-$WEB}"
KEY="${KEY:-catraca-partner-key-2026}"
JAR="$(mktemp)"
trap 'rm -f "$JAR"' EXIT

curl -s -o /dev/null -c "$JAR" -b "$JAR" -d "email=organizador.a@catraca.test&password=catraca123" "$WEB/login"
STARTS="$(node -e 'console.log(new Date(Date.now()+30*86400000-3*3600000).toISOString().slice(0,16))')"
failures=0
for round in $(seq "$ROUNDS"); do
  NAME="Burst $(date +%s)-$round"
  LOC="$(curl -s -o /dev/null -w '%{redirect_url}' -c "$JAR" -b "$JAR" \
    --data-urlencode "name=$NAME" --data-urlencode "venue=Bar" --data-urlencode "startsAt=$STARTS" \
    --data-urlencode "capacity=5" --data-urlencode "price=10,00" "$WEB/organizer/events")"
  E="${LOC##*/}"
  curl -s -o /dev/null -b "$JAR" -X POST "$WEB/organizer/events/$E/publish"
  LISTED="$(curl -s -H "X-Api-Key: $KEY" "$API/api/partner/events" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).some(e=>e.id==='$E')))")"
  echo "== round $round: event $E (listed in API: $LISTED)"
  OUT="$(seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\n" \
    -X POST "$API/api/partner/events/$E/purchases" \
    -H "X-Api-Key: $KEY" -H "Content-Type: application/json" \
    -d '{"buyerEmail":"carga{}@example.com","cardNumber":"4000000000000001"}' | sort | uniq -c)"
  echo "$OUT"
  if [[ "$(echo "$OUT" | awk '$2==202{print $1}')" == "5" && "$(echo "$OUT" | awk '$2==409{print $1}')" == "25" ]]; then
    echo "   PASS 5 x 202 / 25 x 409"
  else
    echo "   FAIL expected 5 x 202 / 25 x 409"; failures=$((failures+1))
  fi
  ok=0
  for _ in $(seq 20); do
    PAGE="$(curl -s -b "$JAR" "$WEB/organizer/events/$E")"
    CONF="$(echo "$PAGE" | grep -o 'data-metric="confirmed">[^<]*' | sed 's/.*>//')"
    AVAIL="$(echo "$PAGE" | grep -o 'data-metric="available">[^<]*' | sed 's/.*>//')"
    if [[ "$CONF" == "5" && "$AVAIL" == "0" ]]; then ok=1; break; fi
    sleep 0.5
  done
  if [[ $ok == 1 ]]; then echo "   PASS dashboard Confirmados $CONF / Vagas disponíveis $AVAIL"; else echo "   FAIL dashboard Confirmados ${CONF:-?} / Vagas disponíveis ${AVAIL:-?}"; failures=$((failures+1)); fi
done
echo "burst: $ROUNDS rounds, $failures failures"
exit $(( failures > 0 ))
