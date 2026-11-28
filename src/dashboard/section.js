import { registerSection } from '../events/sections.js';
import { html } from '../lib/html.js';
import { formatBRL } from '../lib/money.js';
import { getDashboard } from './service.js';

/** Management-page section `dashboard` (order 10): event panel (R12). */
export function registerDashboardSection() {
  registerSection({
    id: 'dashboard',
    order: 10,
    render: async (ctx) => {
      const d = await getDashboard(ctx.pool, ctx.event);
      const items = [
        ['confirmed', 'Confirmados', d.confirmed],
        ['pending', 'Pendentes', d.pending],
        ['checkins', 'Check-ins', d.checkins],
        ['available', 'Vagas disponíveis', d.available],
        ['revenue', 'Receita', formatBRL(d.revenueCents)],
        ['refunded', 'Estornados', d.refunded],
      ];
      return html`<h3>Painel</h3>
<dl id="dashboard">${items.map(([key, label, value]) => html`<dt>${label}</dt><dd data-metric="${key}">${value}</dd>`)}</dl>`;
    },
  });
}
