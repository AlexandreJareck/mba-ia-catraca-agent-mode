import { withTransaction } from '../db/pool.js';
import { lockEvent } from '../events/service.js';

export const NOT_PUBLISHED_MESSAGE = 'Só eventos publicados podem ser cancelados';

/**
 * Cancels a published event (R11) in one transaction under the event row lock (same lock as
 * purchases, edits and check-in), so a racing purchase either commits before (its pending ticket
 * is cancelled here) or sees status 'cancelled' and fails with event_not_available.
 *   confirmed -> refunded, pending -> cancelled (both channels), in a single UPDATE.
 * Late gateway responses are ignored by F04's worker (it only updates status = 'pending').
 * Returns { refunded, cancelled } or { error: 'not_found' | 'not_published' }.
 */
export async function cancelEvent(pool, organizerId, eventId) {
  return withTransaction(pool, async (client) => {
    const event = await lockEvent(client, eventId);
    if (!event || event.organizer_id !== organizerId) return { error: 'not_found' };
    if (event.status !== 'published') return { error: 'not_published' };
    await client.query(
      `UPDATE events SET status = 'cancelled', cancelled_at = now(), updated_at = now() WHERE id = $1`,
      [eventId],
    );
    const { rows } = await client.query(
      `UPDATE tickets
          SET status = CASE status WHEN 'confirmed' THEN 'refunded' WHEN 'pending' THEN 'cancelled' END,
              updated_at = now()
        WHERE event_id = $1 AND status IN ('pending', 'confirmed')
        RETURNING status`,
      [eventId],
    );
    return {
      refunded: rows.filter((r) => r.status === 'refunded').length,
      cancelled: rows.filter((r) => r.status === 'cancelled').length,
    };
  });
}
