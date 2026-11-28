import { newId } from '../lib/ids.js';
import { withTransaction } from '../db/pool.js';
import { seatCounts } from './seats.js';
import { validateEventInput } from './validation.js';

export const STATUS_LABELS = { draft: 'Rascunho', published: 'Publicado', cancelled: 'Cancelado' };

/** Locks the event row for the rest of the transaction (serializes purchases, edits, cancellation). */
export async function lockEvent(client, eventId) {
  const { rows } = await client.query('SELECT * FROM events WHERE id = $1 FOR UPDATE', [eventId]);
  return rows[0] ?? null;
}

export async function createEvent(pool, organizerId, body) {
  const { errors, values, raw } = validateEventInput(body);
  if (errors.length) return { errors, raw };
  const id = newId('evt');
  const { rows } = await pool.query(
    `INSERT INTO events (id, organizer_id, name, venue, starts_at, capacity, price_cents, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'draft') RETURNING *`,
    [id, organizerId, values.name, values.venue, values.startsAt, values.capacity, values.priceCents],
  );
  return { event: rows[0] };
}

export async function listOrganizerEvents(pool, organizerId) {
  const { rows } = await pool.query(
    'SELECT * FROM events WHERE organizer_id = $1 ORDER BY starts_at, created_at',
    [organizerId],
  );
  return rows;
}

/** Returns the event only when it belongs to the organizer (R13); otherwise null. */
export async function getOwnedEvent(pool, organizerId, eventId) {
  const { rows } = await pool.query('SELECT * FROM events WHERE id = $1 AND organizer_id = $2', [eventId, organizerId]);
  return rows[0] ?? null;
}

/**
 * Edit (R01 + R03). Runs under the event row lock so the capacity check cannot race purchases.
 */
export async function updateEvent(pool, organizerId, eventId, body) {
  const { errors, values, raw } = validateEventInput(body);
  return withTransaction(pool, async (client) => {
    const event = await lockEvent(client, eventId);
    if (!event || event.organizer_id !== organizerId) return { notFound: true };
    if (event.status === 'cancelled') return { errors: ['Evento cancelado não pode ser editado'], raw, conflict: true };
    if (errors.length) return { errors, raw };
    const counts = await seatCounts(client, eventId);
    if (values.capacity < counts.occupied) {
      return { errors: [`A lotação não pode ser menor que as vagas ocupadas (${counts.occupied})`], raw };
    }
    const { rows } = await client.query(
      `UPDATE events SET name = $2, venue = $3, starts_at = $4, capacity = $5, price_cents = $6, updated_at = now()
        WHERE id = $1 RETURNING *`,
      [eventId, values.name, values.venue, values.startsAt, values.capacity, values.priceCents],
    );
    return { event: rows[0] };
  });
}

/** draft -> published (R02). Published or cancelled events cannot be (re)published (R11). */
export async function publishEvent(pool, organizerId, eventId) {
  return withTransaction(pool, async (client) => {
    const event = await lockEvent(client, eventId);
    if (!event || event.organizer_id !== organizerId) return { notFound: true };
    if (event.status === 'cancelled') return { error: 'Evento cancelado não pode ser publicado novamente' };
    if (event.status !== 'draft') return { error: 'O evento já está publicado' };
    const { rows } = await client.query(
      `UPDATE events SET status = 'published', published_at = now(), updated_at = now() WHERE id = $1 RETURNING *`,
      [eventId],
    );
    return { event: rows[0] };
  });
}
