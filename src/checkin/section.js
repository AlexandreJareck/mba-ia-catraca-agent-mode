import { registerSection } from '../events/sections.js';
import { html } from '../lib/html.js';

/**
 * Management-page section `checkin` (order 20): check-in form (R10) and the last result.
 * The form stays available for cancelled events, so the R10 list applies (`Evento cancelado`).
 */
export function registerCheckinSection() {
  registerSection({
    id: 'checkin',
    order: 20,
    render: async ({ event, flash }) => {
      const result = flash?.section === 'checkin'
        ? html`<p id="checkin-result">${flash.text}</p>`
        : '';
      return html`<h3>Check-in</h3>
<form method="post" action="/organizer/events/${event.id}/checkin">
<label>Código do ingresso <input name="code" autocomplete="off" required></label>
<button type="submit">Validar entrada</button>
</form>
${result}`;
    },
  });
}
