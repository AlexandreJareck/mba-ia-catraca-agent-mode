import express from 'express';
import { createEvent, listOrganizerEvents, updateEvent, publishEvent, getOwnedEvent } from './service.js';
import { loadOwnedEvent, notFoundPage } from './middleware.js';
import { seatCounts, availableSeats } from './seats.js';
import { renderSections } from './sections.js';
import { organizerListPage, newEventPage, managementPage } from './views.js';

/**
 * Renders the management page for req.event (fresh from DB). Exported for F06/F07 POST handlers:
 *   renderManagementPage(pool, req, res, { status, flash })
 */
export async function renderManagementPage(pool, req, res, { status = 200, flash = null, formValues, formErrors } = {}) {
  const event = (await getOwnedEvent(pool, req.user.id, req.event?.id ?? req.params.id)) ?? null;
  if (!event) return notFoundPage(res, req.user);
  const counts = await seatCounts(pool, event.id);
  const available = availableSeats(event, counts);
  const ctx = { event, user: req.user, req, counts, available, flash, pool };
  const sections = await renderSections(ctx);
  res.status(status).type('html').send(managementPage({ user: req.user, event, counts, available, flash, formValues, formErrors, sections }));
}

/** Organizer area routes (mounted after requireOrganizer on /organizer). */
export function eventsRouter({ pool }) {
  const router = express.Router();
  const owned = loadOwnedEvent(pool);

  router.get('/organizer', async (req, res, next) => {
    try {
      res.type('html').send(organizerListPage({ user: req.user, events: await listOrganizerEvents(pool, req.user.id) }));
    } catch (err) {
      next(err);
    }
  });

  router.get('/organizer/events/new', (req, res) => res.type('html').send(newEventPage({ user: req.user })));

  router.post('/organizer/events', async (req, res, next) => {
    try {
      const result = await createEvent(pool, req.user.id, req.body);
      if (result.errors) {
        return res.status(422).type('html').send(newEventPage({ user: req.user, values: result.raw, errors: result.errors }));
      }
      res.redirect(303, `/organizer/events/${result.event.id}`);
    } catch (err) {
      next(err);
    }
  });

  router.get('/organizer/events/:id', owned, async (req, res, next) => {
    try {
      const flash = req.query.ok ? { type: 'ok', text: String(req.query.ok), section: req.query.s ? String(req.query.s) : 'event' } : null;
      await renderManagementPage(pool, req, res, { flash });
    } catch (err) {
      next(err);
    }
  });

  router.post('/organizer/events/:id', owned, async (req, res, next) => {
    try {
      const result = await updateEvent(pool, req.user.id, req.event.id, req.body);
      if (result.notFound) return notFoundPage(res, req.user);
      if (result.errors) {
        return renderManagementPage(pool, req, res, {
          status: result.conflict ? 409 : 422,
          formValues: result.raw,
          formErrors: result.errors,
          flash: { type: 'error', text: result.errors[0], section: 'event' },
        });
      }
      res.redirect(303, `/organizer/events/${req.event.id}?ok=${encodeURIComponent('Evento atualizado')}`);
    } catch (err) {
      next(err);
    }
  });

  router.post('/organizer/events/:id/publish', owned, async (req, res, next) => {
    try {
      const result = await publishEvent(pool, req.user.id, req.event.id);
      if (result.notFound) return notFoundPage(res, req.user);
      if (result.error) return renderManagementPage(pool, req, res, { status: 409, flash: { type: 'error', text: result.error, section: 'event' } });
      res.redirect(303, `/organizer/events/${req.event.id}?ok=${encodeURIComponent('Evento publicado')}`);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
