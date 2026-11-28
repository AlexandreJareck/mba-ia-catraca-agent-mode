import { availableSeats } from '../events/seats.js';

/**
 * Event panel (R12), one query over the event's tickets (both channels write to `tickets`).
 * Revenue sums each ticket's own price_cents (price at purchase time, R03).
 * Available seats follow R05 via F03's availableSeats (0 when cancelled).
 */
export async function getDashboard(pool, event) {
  const { rows } = await pool.query(
    `SELECT count(*) FILTER (WHERE status = 'confirmed')::int                    AS confirmed,
            count(*) FILTER (WHERE status = 'pending')::int                      AS pending,
            count(*) FILTER (WHERE status = 'confirmed' AND checked_in)::int     AS checkins,
            count(*) FILTER (WHERE status = 'refunded')::int                     AS refunded,
            coalesce(sum(price_cents) FILTER (WHERE status = 'confirmed'), 0)::bigint AS revenue_cents
       FROM tickets WHERE event_id = $1`,
    [event.id],
  );
  const r = rows[0];
  const counts = { pending: r.pending, confirmed: r.confirmed, occupied: r.pending + r.confirmed };
  return {
    confirmed: r.confirmed,
    pending: r.pending,
    checkins: r.checkins,
    available: availableSeats(event, counts),
    revenueCents: Number(r.revenue_cents),
    refunded: r.refunded,
  };
}
