import { loadConfig } from './config.js';
import { createPool, waitForDatabase } from './db/pool.js';
import { migrate } from './db/migrate.js';
import { seed } from './db/seed.js';
import { createApp } from './app.js';
import { startBackground } from './background.js';

const config = loadConfig();
const pool = createPool(config.databaseUrl);

await waitForDatabase(pool);
await migrate(pool);
const seeded = await seed(pool);
console.log(`[catraca] schema ready, seed applied (${seeded} accounts)`);

const background = startBackground({ pool, config });
const app = createApp({ pool, config });
const server = app.listen(config.port, () => {
  console.log(`[catraca] listening on :${config.port} (web + partner API)`);
  console.log(`[catraca] gateway windows fast=${config.gateway.fastMinMs}-${config.gateway.fastMaxMs}ms slow=${config.gateway.slowMinMs}-${config.gateway.slowMaxMs}ms`);
});

async function shutdown(signal) {
  console.log(`[catraca] ${signal} received, shutting down`);
  await background.stop();
  server.close(() => pool.end().finally(() => process.exit(0)));
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
