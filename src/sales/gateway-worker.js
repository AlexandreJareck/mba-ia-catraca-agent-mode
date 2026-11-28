import { withTransaction } from '../db/pool.js';

/**
 * Delivers one gateway response. Conditional on status = 'pending' (R08, R11):
 * a ticket already cancelled/refunded (event cancelled) or otherwise final is never changed.
 * Returns the new status, or null when the response was ignored.
 */
export async function applyGatewayResult(client, charge) {
  const next = charge.outcome === 'approved' ? 'confirmed' : 'declined';
  const { rows } = await client.query(
    `UPDATE tickets SET status = $2, updated_at = now()
      WHERE id = $1 AND status = 'pending'
      RETURNING status`,
    [charge.ticket_id, next],
  );
  await client.query('UPDATE gateway_charges SET delivered_at = now() WHERE id = $1', [charge.id]);
  return rows[0]?.status ?? null;
}

/**
 * Delivers every due response (respond_at <= now). Each response is applied in its own short
 * transaction that locks a single ticket row, so the worker can never deadlock with a
 * cancellation (which locks the event row and then that event's tickets).
 * Safe with several workers (SKIP LOCKED + delivered_at check).
 */
export async function processDueCharges(pool, { limit = 200 } = {}) {
  const { rows: due } = await pool.query(
    `SELECT id FROM gateway_charges
      WHERE delivered_at IS NULL AND respond_at <= now()
      ORDER BY respond_at
      LIMIT $1`,
    [limit],
  );
  let delivered = 0;
  for (const { id } of due) {
    await withTransaction(pool, async (client) => {
      const { rows } = await client.query(
        `SELECT id, ticket_id, outcome FROM gateway_charges
          WHERE id = $1 AND delivered_at IS NULL
          FOR UPDATE SKIP LOCKED`,
        [id],
      );
      if (rows[0]) {
        await applyGatewayResult(client, rows[0]);
        delivered += 1;
      }
    });
  }
  return delivered;
}

/** Polls for due responses every config.gateway.pollMs. */
export function startGatewayWorker({ pool, config }) {
  let stopped = false;
  let running = null;
  const tick = async () => {
    if (stopped) return;
    try {
      running = processDueCharges(pool);
      await running;
    } catch (err) {
      if (!stopped) console.error('[gateway-worker]', err.message);
    } finally {
      running = null;
      if (!stopped) timer = setTimeout(tick, config.gateway.pollMs);
    }
  };
  let timer = setTimeout(tick, config.gateway.pollMs);
  return {
    async stop() {
      stopped = true;
      clearTimeout(timer);
      if (running) await running.catch(() => {});
    },
  };
}
