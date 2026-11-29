#!/usr/bin/env bash
# Step 18 checks on a fresh clone of main: reports, state, PRD/specs/contracts, AGENTS.md, W5 PRs.
set -u
D="$1"; rm -rf "$D"; git clone -q https://github.com/AlexandreJareck/mba-ia-catraca-agent-mode "$D" && cd "$D" || exit 1
echo "## Step 18 — artifacts, reports, state, PRs (main at $(git rev-parse HEAD))"

echo; echo "### Every report: created in exactly one commit, never modified"
for r in docs/features/*/evaluations/*.md; do
  n=$(git log --format=%h -- "$r" | wc -l)
  echo "$(git log --format='%h %ad' --date=iso -- "$r" | tail -1) | commits=$n | $r"
done

echo; echo "### Project state: latest report per feature, its header fields and verdict"
node -e '
const fs=require("fs");const s=JSON.parse(fs.readFileSync("docs/project-state.json","utf8"));
for(const f of s.features){const ok=fs.existsSync(f.latestReport);const t=ok?fs.readFileSync(f.latestReport,"utf8"):"";
const fields=["Date:","Evaluated commit:","Evaluator:","Environment:"].filter(k=>t.includes(k)).length;
const v=(t.match(/Overall verdict:\s*\**\s*([A-Z ]+)/)||[])[1]||"?";
const newest=fs.readdirSync(f.latestReport.replace(/[^/]+$/,"")).sort().pop();
console.log(f.id,f.status,ok?"EXISTS":"MISSING","fields="+fields+"/4","verdict="+v.trim(),"isNewest="+(f.latestReport.endsWith(newest)),f.latestReport);}'

echo; echo "### Spec/plan/contract per feature"
for d in docs/features/*/; do echo "$d: $(ls "$d" | tr '\n' ' ')"; done

echo; echo "### PRD checks"
echo "features: $(grep -c '^### F0' docs/prd.md)"
for i in 01 02 03 04 05 06 07 08 09 10 11 12 13; do printf "R$i criteria-cites=%s  " "$(grep -E '^(- \*\*F0[0-9]-AC[0-9]+\*\*|\| XF-[0-9]+ \|)' docs/prd.md | grep -c "R$i")"; done; echo
echo "graph edges: $(grep -cE '^ +F0[0-9].* --> ' docs/prd.md)  XF criteria: $(grep -cE '^\| XF-[0-9]+ \|' docs/prd.md)"
for x in $(grep -oE '^\| XF-[0-9]+ ' docs/prd.md | grep -oE 'XF-[0-9]+'); do
  printf "%s in contracts: %s | " "$x" "$(grep -l "$x" docs/features/*/contract.md | cut -d/ -f3 | tr '\n' ' ')"; done; echo
echo "criteria without a contract mapping row:"
for c in $(grep -oE '^\- \*\*F0[0-9]-AC[0-9]+' docs/prd.md | grep -oE 'F0[0-9]-AC[0-9]+'); do
  f=$(echo $c | cut -c1-3); grep -q "| $c" docs/features/$f-*/contract.md || echo "  MISSING $c"; done; echo "  (end)"

echo; echo "### Out of scope section"; grep -n '^## .*Out of scope' docs/prd.md

echo; echo "### AGENTS.md / CLAUDE.md"
grep -nE 'npm run (up|down|gates)' AGENTS.md | head -3; grep -n '^## Artifact map' AGENTS.md; cat CLAUDE.md | tail -1

echo; echo "### README sections"; grep -nE '^#{2,3} ' README.md

echo; echo "### Parallel wave W5 PR commits (GitHub API)"
for pr in 6 5 7; do
  gh pr view $pr --json number,title,state,mergedAt -q '"PR #\(.number) \(.title) | \(.state) \(.mergedAt)"'
  gh api repos/AlexandreJareck/mba-ia-catraca-agent-mode/pulls/$pr/commits -q '.[] | "  \(.sha[0:7]) \(.commit.author.date) \(.commit.author.name) | \(.commit.message | split("\n")[0])"'
done
