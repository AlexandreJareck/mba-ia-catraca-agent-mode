import { layout, html } from '../lib/html.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Cross-site request guard for the web forms (CSRF). Browsers send `Sec-Fetch-Site` and
 * `Origin` on form POSTs; a state-changing request coming from another site is rejected
 * with 403 before it reaches any route. Requests without these headers (curl, scripts)
 * are not browser cross-site requests and pass. Complements the SameSite=Lax session cookie.
 * The partner API (/api/partner) is not behind this guard: it authenticates by X-Api-Key.
 */
export function isCrossSite(req) {
  if (SAFE_METHODS.has(req.method)) return false;
  const site = req.get('Sec-Fetch-Site');
  if (site === 'cross-site' || site === 'same-site') return true;
  const origin = req.get('Origin');
  if (origin === undefined) return false;
  if (origin === 'null') return true;
  try {
    return new URL(origin).host !== req.get('Host');
  } catch {
    return true;
  }
}

export function rejectCrossSite(req, res, next) {
  if (!isCrossSite(req)) return next();
  res
    .status(403)
    .type('html')
    .send(layout({ title: 'Requisição bloqueada', user: null, body: html`<h2>Requisição bloqueada</h2><p class="error">Envio de formulário a partir de outro site não é permitido</p>` }));
}
