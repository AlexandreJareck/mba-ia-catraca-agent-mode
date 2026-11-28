// Starts the whole product (DB + app; migrations and seed run on app boot) and waits until healthy.
import { run } from './run.mjs';

const code = run('docker', ['compose', 'up', '-d', '--build', '--wait']);
if (code !== 0) {
  run('docker', ['compose', 'logs', '--tail', '80']);
  process.exit(code);
}
const port = process.env.CATRACA_PORT || '3000';
console.log(`\nCatraca is up.\n  WEB = http://localhost:${port}\n  API = http://localhost:${port}/api/partner\n  Partner key: ${process.env.PARTNER_API_KEY || 'catraca-partner-key-2026'}`);
