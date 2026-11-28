import { registerSection } from '../events/sections.js';
import { html } from '../lib/html.js';

/** Management-page section `dashboard` (order 10): event panel (R12). */
export function registerDashboardSection() {
  registerSection({
    id: 'dashboard',
    order: 10,
    render: async () => html`<h3>Painel</h3>`,
  });
}
