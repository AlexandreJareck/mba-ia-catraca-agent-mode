import { readFile } from 'node:fs/promises';

const SCHEMA_URL = new URL('./schema.sql', import.meta.url);
// Serializes concurrent migrations (e.g. app + tests starting together).
const MIGRATION_LOCK = 724_001;

export async function migrate(pool) {
  const sql = await readFile(SCHEMA_URL, 'utf8');
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK]);
    await client.query(sql);
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK]).catch(() => {});
    client.release();
  }
}
