import { html } from '../lib/html.js';

/**
 * Management-page section registry (F03 "Provides"). Other features (F06 dashboard/check-in,
 * F07 cancellation) register blocks here instead of editing F03 views.
 *
 *   registerSection({ id, order, render: async (ctx) => SafeHtml | string })
 *   ctx = { event, user, req, counts, available, flash }
 *   flash = { type: 'ok' | 'error', text, section } | null
 */
const sections = new Map();

export function registerSection({ id, order = 100, render }) {
  if (!id || typeof render !== 'function') throw new Error('registerSection requires id and render');
  sections.set(id, { id, order, render });
}

export function registeredSections() {
  return [...sections.values()].sort((a, b) => a.order - b.order);
}

export async function renderSections(ctx) {
  const parts = [];
  for (const s of registeredSections()) {
    const out = await s.render(ctx);
    if (out) parts.push(html`<section id="section-${s.id}">${out}</section>`);
  }
  return parts;
}
