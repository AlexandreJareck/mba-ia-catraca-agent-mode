import express from 'express';
import { layout, html } from './lib/html.js';
import { loadSession, requireOrganizer } from './auth/middleware.js';
import { rejectCrossSite } from './auth/same-origin.js';
import { authRouter } from './auth/routes.js';
import { eventsRouter } from './events/routes.js';
import { salesRouter } from './sales/routes.js';
import { cancellationRouter } from './cancellation/routes.js';
import { registerCancelSection } from './cancellation/section.js';
import { partnerRouter } from './partner/routes.js';
import { checkinRouter } from './checkin/routes.js';
import { registerCheckinSection } from './checkin/section.js';
import { registerDashboardSection } from './dashboard/section.js';

/**
 * Composition root. Every feature mounts its routers here (see docs/prd.md "Provides").
 * Keep this file to wiring only.
 */
export function createApp({ pool, config }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', false);
  app.locals.pool = pool;
  app.locals.config = config;

  app.get('/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'db_unavailable' });
    }
  });

  // --- web (non-API) middleware: forms + session (F02) ---
  const web = express.Router();
  web.use(rejectCrossSite); // CSRF: no state-changing form POST from another site
  web.use(express.urlencoded({ extended: false, limit: '20kb' }));
  web.use(loadSession(pool));
  app.use((req, res, next) => (req.path.startsWith('/api/') ? next() : web(req, res, next)));

  // --- feature routers (wired by each feature) ---
  web.use(authRouter({ pool, config }));
  // Whole organizer area is guarded (R13): visitor -> /login, participant -> 403.
  web.use('/organizer', requireOrganizer);
  web.use(eventsRouter({ pool, config })); // F03
  web.use(salesRouter({ pool, config })); // F04 storefront
  registerCancelSection(); // F07 management-page section "cancel"
  web.use(cancellationRouter({ pool, config })); // F07
  app.use('/api/partner', partnerRouter({ pool, config })); // F05 partner API
  registerDashboardSection(); // F06 management-page sections
  registerCheckinSection();
  web.use(checkinRouter({ pool, config })); // F06 check-in

  // --- fallbacks ---
  app.use((req, res) => {
    if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'not_found' });
    res.status(404).type('html').send(layout({ title: 'Não encontrado', user: req.user, body: html`<h2>Página não encontrada</h2>` }));
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    console.error(err);
    if (req.path.startsWith('/api/')) return res.status(500).json({ error: 'internal_error' });
    res.status(500).type('html').send(layout({ title: 'Erro', user: req.user, body: html`<h2>Erro inesperado</h2>` }));
  });

  return app;
}
