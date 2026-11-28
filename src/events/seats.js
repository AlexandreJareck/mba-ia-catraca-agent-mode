/**
 * Seat accounting (R05), always computed from tickets (no cached counters):
 *   occupied  = pending + confirmed
 *   available = cancelled ? 0 : capacity - occupied
 * `db` is a pool or a transaction client (use the client when holding the event lock).
 */
export async function seatCounts(db, eventId) {
  const { rows } = await db.query(
    `SELECT count(*) FILTER (WHERE status = 'pending')::int   AS pending,
            count(*) FILTER (WHERE status = 'confirmed')::int AS confirmed
       FROM tickets WHERE event_id = $1`,
    [eventId],
  );
  const { pending, confirmed } = rows[0];
  return { pending, confirmed, occupied: pending + confirmed };
}

export function availableSeats(event, counts) {
  if (event.status === 'cancelled') return 0;
  return Math.max(0, event.capacity - counts.occupied);
}
