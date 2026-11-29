import { withTransaction } from '../db/pool.js';
import { newId, newTicketCode } from '../lib/ids.js';
import { lockEvent } from '../events/service.js';
import { seatCounts, availableSeats } from '../events/seats.js';
import { isValidCardNumber, simulateGateway } from './gateway.js';

/** On sale = published (not draft, not cancelled) and not yet started. */
export const isOnSale = (event, now = new Date()) => event.status === 'published' && new Date(event.starts_at).getTime() > now.getTime();

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Published, non-cancelled events with their available seats (R02, R05). One query, no N+1.
 * An event whose start time has passed is no longer on sale, so it is left out too.
 */
export async function listAvailableEvents(pool) {
  const { rows } = await pool.query(`
    SELECT e.*,
           count(t.id) FILTER (WHERE t.status IN ('pending', 'confirmed'))::int AS occupied
      FROM events e
      LEFT JOIN tickets t ON t.event_id = e.id
     WHERE e.status = 'published' AND e.starts_at > now()
     GROUP BY e.id
     ORDER BY e.starts_at, e.created_at`);
  return rows.map((e) => ({ ...e, available: availableSeats(e, { occupied: e.occupied }) }));
}

/** A published, not yet started event with its available seats, or null (drafts, cancelled and past events are not public). */
export async function getPublicEvent(pool, eventId) {
  const { rows } = await pool.query(`SELECT * FROM events WHERE id = $1 AND status = 'published' AND starts_at > now()`, [eventId]);
  const event = rows[0];
  if (!event) return null;
  const counts = await seatCounts(pool, eventId);
  return { ...event, occupied: counts.occupied, available: availableSeats(event, counts) };
}

/**
 * The single purchase path for both channels (storefront and partner API).
 * R06: one ticket, born pending, occupies a seat, answered without waiting for the gateway.
 * R07: the event row lock (SELECT ... FOR UPDATE) serializes the read-count-insert per event,
 *      so occupied seats can never exceed capacity under concurrency.
 */
export async function purchaseTicket(pool, config, { eventId, channel, userId = null, buyerEmail, cardNumber }) {
  if (!isValidCardNumber(cardNumber) || typeof buyerEmail !== 'string' || !EMAIL_RE.test(buyerEmail.trim())) {
    return { error: 'invalid_request' };
  }
  if (typeof eventId !== 'string' || eventId.length > 64) return { error: 'event_not_available' };
  const gateway = simulateGateway(cardNumber, config.gateway);

  return withTransaction(pool, async (client) => {
    const event = await lockEvent(client, eventId);
    if (!event || !isOnSale(event)) return { error: 'event_not_available' };
    const counts = await seatCounts(client, eventId);
    if (counts.occupied >= event.capacity) return { error: 'sold_out' };

    const ticketId = newId('tkt');
    let ticket;
    for (let attempt = 0; !ticket; attempt++) {
      await client.query('SAVEPOINT code_attempt');
      try {
        const { rows } = await client.query(
          `INSERT INTO tickets (id, event_id, code, channel, user_id, buyer_email, card_last4, price_cents, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending') RETURNING *`,
          [ticketId, eventId, newTicketCode(), channel, userId, buyerEmail.trim().toLowerCase(), cardNumber.slice(-4), event.price_cents],
        );
        ticket = rows[0];
        await client.query('RELEASE SAVEPOINT code_attempt');
      } catch (err) {
        await client.query('ROLLBACK TO SAVEPOINT code_attempt');
        if (err.code !== '23505' || attempt >= 5) throw err; // retry only on code collision
      }
    }

    await client.query(
      `INSERT INTO gateway_charges (id, ticket_id, outcome, respond_at)
       VALUES ($1, $2, $3, now() + ($4 || ' milliseconds')::interval)`,
      [newId('chg'), ticket.id, gateway.outcome, String(gateway.delayMs)],
    );
    return { ticket };
  });
}

export async function getTicketById(pool, ticketId) {
  if (typeof ticketId !== 'string' || ticketId.length > 64) return null;
  const { rows } = await pool.query('SELECT * FROM tickets WHERE id = $1', [ticketId]);
  return rows[0] ?? null;
}

export async function listUserTickets(pool, userId) {
  const { rows } = await pool.query(
    `SELECT t.*, e.name AS event_name, e.starts_at AS event_starts_at
       FROM tickets t JOIN events e ON e.id = t.event_id
      WHERE t.user_id = $1
      ORDER BY t.created_at DESC`,
    [userId],
  );
  return rows;
}
