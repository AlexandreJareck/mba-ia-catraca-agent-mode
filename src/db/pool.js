import pg from 'pg';

export function createPool(databaseUrl, { max = 20 } = {}) {
  return new pg.Pool({ connectionString: databaseUrl, max });
}

/** Runs fn(client) inside BEGIN/COMMIT; rolls back on error. */
export async function withTransaction(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback errors; the original error is more useful
    }
    throw err;
  } finally {
    client.release();
  }
}

/** Waits until the database accepts connections (used on boot). */
export async function waitForDatabase(pool, { attempts = 60, delayMs = 1000 } = {}) {
  for (let i = 1; i <= attempts; i++) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (err) {
      if (i === attempts) throw err;
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}
