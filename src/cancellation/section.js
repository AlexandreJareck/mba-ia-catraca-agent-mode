import { html } from '../lib/html.js';
import { registerSection } from '../events/sections.js';

/** Management-page block "cancel" (order 30): the cancel control only while published (XF-10). */
export function renderCancelSection({ event, flash }) {
  const notice = flash && flash.section === 'cancel'
    ? html`<p class="flash ${flash.type === 'error' ? 'error' : ''}" id="cancel-flash">${flash.text}</p>`
    : '';
  let body;
  if (event.status === 'published') {
    body = html`<form method="post" action="/organizer/events/${event.id}/cancel" id="cancel-form"
      onsubmit="return confirm('Cancelar este evento? Ingressos confirmados serão estornados e pendentes cancelados.')">
      <button type="submit">Cancelar evento</button>
    </form>`;
  } else if (event.status === 'cancelled') {
    body = html`<p id="cancelled-banner">Evento cancelado</p>`;
  } else {
    body = html`<p class="note">Publique o evento para poder cancelá-lo</p>`;
  }
  return html`<h3>Cancelamento</h3>${notice}${body}`;
}

export function registerCancelSection() {
  registerSection({ id: 'cancel', order: 30, render: async (ctx) => renderCancelSection(ctx) });
}
