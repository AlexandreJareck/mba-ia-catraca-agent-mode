import { registerSection } from '../events/sections.js';
import { html } from '../lib/html.js';

/** Management-page section `checkin` (order 20): check-in form (R10). */
export function registerCheckinSection() {
  registerSection({
    id: 'checkin',
    order: 20,
    render: async () => html`<h3>Check-in</h3>`,
  });
}
