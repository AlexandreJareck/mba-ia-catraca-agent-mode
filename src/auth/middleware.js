import { findSessionUser, SESSION_COOKIE } from './sessions.js';
import { layout, html } from '../lib/html.js';

export function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

/** Sets req.user = { id, name, email, role } or null, and req.sessionToken. */
export function loadSession(pool) {
  return async (req, _res, next) => {
    try {
      const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
      req.sessionToken = token ?? null;
      req.user = token ? await findSessionUser(pool, token) : null;
      next();
    } catch (err) {
      next(err);
    }
  };
}

function forbidden(res, user, message) {
  res.status(403).type('html').send(layout({ title: 'Acesso negado', user, body: html`<h2>Acesso negado</h2><p class="error">${message}</p>` }));
}

/** Organizer area guard (R13): visitor -> /login, participant -> 403 without any data. */
export function requireOrganizer(req, res, next) {
  if (!req.user) return res.redirect(302, '/login');
  if (req.user.role !== 'organizer') return forbidden(res, req.user, 'Acesso restrito a organizadores');
  next();
}

/** Storefront purchase guard: only participants buy tickets on the storefront. */
export function requireParticipant(req, res, next) {
  if (!req.user) return res.redirect(302, '/login');
  if (req.user.role !== 'participant') return forbidden(res, req.user, 'Apenas participantes podem comprar ingressos');
  next();
}
