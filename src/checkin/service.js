import { withTransaction } from '../db/pool.js';
import { lockEvent } from '../events/service.js';

export const CHECKIN_MESSAGES = {
  invalid: 'Ingresso inválido para este evento',
  cancelled: 'Evento cancelado',
  not_confirmed: 'Ingresso não confirmado',
  used: 'Ingresso já utilizado',
  ok: 'Entrada liberada',
};

const outcome = (result) => ({ result, message: CHECKIN_MESSAGES[result] });

/**
 * Check-in (R10). The first true condition, in order, decides the message.
 * Locks the event row (serializes with cancellation) and then the ticket row, so two
 * concurrent check-ins of one code yield exactly one `Entrada liberada`.
 * The ticket status never changes; only checked_in / checked_in_at are set.
 */
export async function checkIn(pool, eventId, rawCode) {
  const code = String(rawCode ?? '').trim().toUpperCase();
  return withTransaction(pool, async (client) => {
    const event = await lockEvent(client, eventId);
    if (!event) return outcome('invalid');
    const { rows } = code
      ? await client.query('SELECT * FROM tickets WHERE code = $1 FOR UPDATE', [code])
      : { rows: [] };
    const ticket = rows[0];
    if (!ticket || ticket.event_id !== event.id) return outcome('invalid');
    if (event.status === 'cancelled') return outcome('cancelled');
    if (ticket.status !== 'confirmed') return outcome('not_confirmed');
    if (ticket.checked_in) return outcome('used');
    await client.query('UPDATE tickets SET checked_in = true, checked_in_at = now(), updated_at = now() WHERE id = $1', [ticket.id]);
    return outcome('ok');
  });
}
