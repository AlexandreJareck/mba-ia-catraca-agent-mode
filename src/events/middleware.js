import { getOwnedEvent } from './service.js';
import { layout, html } from '../lib/html.js';

export function notFoundPage(res, user) {
  return res
    .status(404)
    .type('html')
    .send(layout({ title: 'Evento não encontrado', user, body: html`<h2>Evento não encontrado</h2><p><a href="/organizer">Voltar para meus eventos</a></p>` }));
}

/**
 * Loads req.event for /organizer/events/:id/* only when it belongs to req.user (R13).
 * Another organizer's event and a nonexistent event look the same: 404 with no event data.
 * Must run after requireOrganizer.
 */
export function loadOwnedEvent(pool) {
  return async (req, res, next) => {
    try {
      const event = await getOwnedEvent(pool, req.user.id, req.params.id);
      if (!event) return notFoundPage(res, req.user);
      req.event = event;
      next();
    } catch (err) {
      next(err);
    }
  };
}
