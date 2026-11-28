import express from 'express';
import { requireParticipant } from '../auth/middleware.js';
import { listAvailableEvents, getPublicEvent, purchaseTicket, listUserTickets } from './service.js';
import { storefrontPage, eventPage, eventUnavailablePage, myTicketsPage, SOLD_OUT } from './views.js';

export function salesRouter({ pool, config }) {
  const router = express.Router();

  router.get('/', async (req, res, next) => {
    try {
      res.type('html').send(storefrontPage({ user: req.user, events: await listAvailableEvents(pool) }));
    } catch (err) {
      next(err);
    }
  });

  router.get('/events/:id', async (req, res, next) => {
    try {
      const event = await getPublicEvent(pool, req.params.id);
      if (!event) return res.status(404).type('html').send(eventUnavailablePage({ user: req.user }));
      res.type('html').send(eventPage({ user: req.user, event }));
    } catch (err) {
      next(err);
    }
  });

  router.post('/events/:id/purchase', requireParticipant, async (req, res, next) => {
    try {
      const cardNumber = String(req.body.cardNumber ?? '').trim();
      const result = await purchaseTicket(pool, config, {
        eventId: req.params.id,
        channel: 'storefront',
        userId: req.user.id,
        buyerEmail: req.user.email,
        cardNumber,
      });
      if (result.ticket) return res.redirect(303, '/my-tickets');
      const event = await getPublicEvent(pool, req.params.id);
      if (result.error === 'event_not_available' || !event) {
        return res.status(404).type('html').send(eventUnavailablePage({ user: req.user }));
      }
      if (result.error === 'sold_out') {
        return res.status(409).type('html').send(eventPage({ user: req.user, event, error: SOLD_OUT, status: 409 }));
      }
      return res
        .status(422)
        .type('html')
        .send(eventPage({ user: req.user, event, error: 'Número do cartão deve ter 16 dígitos', status: 422 }));
    } catch (err) {
      next(err);
    }
  });

  router.get('/my-tickets', requireParticipant, async (req, res, next) => {
    try {
      res.type('html').send(myTicketsPage({ user: req.user, tickets: await listUserTickets(pool, req.user.id) }));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
