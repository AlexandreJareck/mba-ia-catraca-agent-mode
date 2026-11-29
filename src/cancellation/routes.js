import express from 'express';
import { loadOwnedEvent, notFoundPage } from '../events/middleware.js';
import { renderManagementPage } from '../events/routes.js';
import { registerFlash, flashUrl } from '../events/flash.js';
import { cancelEvent, NOT_PUBLISHED_MESSAGE } from './service.js';

export const CANCELLED_MESSAGE = 'Evento cancelado. Ingressos confirmados foram estornados e pendentes cancelados.';
registerFlash('cancelled', { text: CANCELLED_MESSAGE, section: 'cancel' });

/** POST /organizer/events/:id/cancel (mounted after requireOrganizer; owner only via loadOwnedEvent, R13). */
export function cancellationRouter({ pool }) {
  const router = express.Router();

  router.post('/organizer/events/:id/cancel', loadOwnedEvent(pool), async (req, res, next) => {
    try {
      const result = await cancelEvent(pool, req.user.id, req.event.id);
      if (result.error === 'not_found') return notFoundPage(res, req.user);
      if (result.error === 'not_published') {
        return renderManagementPage(pool, req, res, { status: 409, flash: { type: 'error', text: NOT_PUBLISHED_MESSAGE, section: 'cancel' } });
      }
      res.redirect(303, flashUrl(req.event.id, 'cancelled'));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
