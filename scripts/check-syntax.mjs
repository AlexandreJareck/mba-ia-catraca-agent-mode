// Gate 1: every JS file parses (node --check).
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const roots = ['src', 'scripts', 'test'];
const files = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(m?js)$/.test(name)) files.push(p);
  }
}
roots.forEach((r) => { try { walk(r); } catch { /* missing root */ } });
let failed = 0;
for (const f of files) {
  const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
  if (r.status !== 0) { failed++; console.error(`syntax error: ${f}\n${r.stderr}`); }
}
console.log(`check-syntax: ${files.length} files, ${failed} failed`);
process.exit(failed ? 1 : 0);
