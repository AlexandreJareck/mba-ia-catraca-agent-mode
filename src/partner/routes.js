import crypto from 'node:crypto';
import express from 'express';
import { listAvailableEvents, purchaseTicket, getTicketById } from '../sales/service.js';
import { toApiDateTime } from '../lib/time.js';
import { validatePurchaseBody } from './validation.js';

/** Timing-safe API key check (runs before body parsing: a bad key always wins). */
export function requireApiKey(expectedKey) {
  const expected = Buffer.from(String(expectedKey), 'utf8');
  return (req, res, next) => {
    const given = req.get('X-Api-Key');
    if (typeof given === 'string') {
      const buf = Buffer.from(given, 'utf8');
      if (buf.length === expected.length && crypto.timingSafeEqual(buf, expected)) return next();
    }
    res.status(401).json({ error: 'unauthorized' });
  };
}

const invalid = (res) => res.status(422).json({ error: 'invalid_request' });

const ERROR_STATUS = { invalid_request: 422, event_not_available: 404, sold_out: 409 };

const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Partner API (F05), mounted at /api/partner. Contract is literal from docs/brief.md. */
export function partnerRouter({ pool, config }) {
  const router = express.Router();

  // 1. key first: 401 wins over every other error.
  router.use(requireApiKey(config.partnerApiKey));

  // 2. JSON body (any content type) for POST; syntax / size errors -> 422.
  const jsonBody = express.json({ type: () => true, limit: '10kb', strict: false });
  const parseBody = (req, res, next) => jsonBody(req, res, (err) => (err ? invalid(res) : next()));

  router.get('/events', asyncRoute(async (_req, res) => {
    const events = await listAvailableEvents(pool);
    res.json(events.map((e) => ({
      id: e.id,
      name: e.name,
      startsAt: toApiDateTime(e.starts_at),
      priceCents: e.price_cents,
      availableSeats: e.available,
    })));
  }));

  router.post('/events/:eventId/purchases', parseBody, asyncRoute(async (req, res) => {
    // Body validated before touching the event, so 422 wins over 404/409.
    if (!validatePurchaseBody(req.body)) return invalid(res);
    const result = await purchaseTicket(pool, config, {
      eventId: req.params.eventId,
      channel: 'partner',
      userId: null,
      buyerEmail: req.body.buyerEmail,
      cardNumber: req.body.cardNumber,
    });
    if (result.error) return res.status(ERROR_STATUS[result.error] ?? 500).json({ error: result.error });
    const { ticket } = result;
    res.status(202).json({ ticketId: ticket.id, code: ticket.code, status: 'pending' });
  }));

  router.get('/tickets/:ticketId', asyncRoute(async (req, res) => {
    const ticket = await getTicketById(pool, req.params.ticketId);
    if (!ticket) return res.status(404).json({ error: 'ticket_not_found' });
    res.json({
      ticketId: ticket.id,
      code: ticket.code,
      eventId: ticket.event_id,
      status: ticket.status,
      checkedIn: ticket.checked_in === true,
    });
  }));

  router.use((_req, res) => res.status(404).json({ error: 'not_found' }));

  return router;
}
