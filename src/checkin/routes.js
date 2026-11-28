import express from 'express';
import { loadOwnedEvent } from '../events/middleware.js';
import { renderManagementPage } from '../events/routes.js';
import { checkIn } from './service.js';

/** F06 check-in routes (mounted on the web router after requireOrganizer; owner only via loadOwnedEvent). */
export function checkinRouter({ pool }) {
  const router = express.Router();
  const owned = loadOwnedEvent(pool);

  router.post('/organizer/events/:id/checkin', owned, async (req, res, next) => {
    try {
      const { result, message } = await checkIn(pool, req.event.id, req.body?.code);
      await renderManagementPage(pool, req, res, {
        status: 200,
        flash: { type: result === 'ok' ? 'ok' : 'error', text: message, section: 'checkin' },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
