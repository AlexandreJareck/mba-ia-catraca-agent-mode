// Updates docs/project-state.json: node scripts/set-state.mjs F01 status=done pr=1 branch=feat/x latestReport=path
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const file = 'docs/project-state.json';
const [id, ...pairs] = process.argv.slice(2);
const state = JSON.parse(readFileSync(file, 'utf8'));
const f = state.features.find((x) => x.id === id);
if (!f) throw new Error(`unknown feature ${id}`);
for (const p of pairs) {
  const [k, ...rest] = p.split('=');
  let v = rest.join('=');
  if (k === 'pr') v = Number(v);
  if (k === 'latestReport' && !existsSync(v)) throw new Error(`report path does not exist: ${v}`);
  f[k] = v === 'null' ? null : v;
}
state.updatedAt = new Date().toISOString();
writeFileSync(file, JSON.stringify(state, null, 2) + '\n');
console.log(JSON.stringify(f));
