import { html, layout } from '../lib/html.js';
import { formatBRL } from '../lib/money.js';
import { formatDisplay } from '../lib/time.js';
import { STATUS_LABELS } from './status.js';

export const SOLD_OUT = 'Ingressos esgotados';

export function storefrontPage({ user, events }) {
  const items = events.map(
    (e) => html`<li class="event" data-event-id="${e.id}">
  <a href="/events/${e.id}"><strong>${e.name}</strong></a> — ${formatDisplay(e.starts_at)} · ${e.venue} · ${formatBRL(e.price_cents)}
  · <span class="available">Vagas disponíveis: ${e.available}</span>${e.available === 0 ? html` · <em>${SOLD_OUT}</em>` : ''}
</li>`,
  );
  return layout({
    title: 'Vitrine',
    user,
    body: html`<h2>Vitrine de eventos</h2>
${events.length ? html`<ul id="storefront">${items}</ul>` : html`<p id="storefront-empty">Nenhum evento à venda no momento.</p>`}`,
  });
}

export function eventPage({ user, event, error, status }) {
  let action;
  if (event.available === 0) {
    action = html`<p id="sold-out" class="error"><strong>${SOLD_OUT}</strong></p>`;
  } else if (!user) {
    action = html`<p id="login-to-buy"><a href="/login">Entre para comprar</a> ou <a href="/register">crie sua conta</a>.</p>`;
  } else if (user.role !== 'participant') {
    action = html`<p>Apenas participantes compram ingressos pela vitrine.</p>`;
  } else {
    action = html`<form method="post" action="/events/${event.id}/purchase" id="purchase-form">
  <label>Número do cartão (16 dígitos) <input name="cardNumber" inputmode="numeric" maxlength="16" placeholder="4000000000000001" required></label>
  <button type="submit">Comprar 1 ingresso</button>
</form>`;
  }
  return layout({
    title: event.name,
    user,
    body: html`<h2 id="event-name">${event.name}</h2>
<ul>
  <li>Início: ${formatDisplay(event.starts_at)}</li>
  <li>Local: ${event.venue}</li>
  <li>Preço: ${formatBRL(event.price_cents)}</li>
  <li>Vagas disponíveis: <span id="available-seats">${event.available}</span></li>
</ul>
${error ? html`<p class="error" id="purchase-error" data-status="${status ?? ''}"><strong>${error}</strong></p>` : ''}
${action}`,
  });
}

export function eventUnavailablePage({ user }) {
  return layout({ title: 'Evento não disponível', user, body: html`<h2>Evento não disponível</h2><p><a href="/">Voltar à vitrine</a></p>` });
}

export function myTicketsPage({ user, tickets }) {
  const rows = tickets.map(
    (t) => html`<tr data-ticket-id="${t.id}"><td class="event">${t.event_name}</td><td class="status" data-status="${t.status}">${STATUS_LABELS[t.status]}</td><td class="code"><code>${t.code}</code></td><td>${formatBRL(t.price_cents)}</td></tr>`,
  );
  return layout({
    title: 'Meus ingressos',
    user,
    body: html`<h2>Meus ingressos</h2>
<p>Recarregue a página para ver o status atualizado.</p>
${tickets.length
  ? html`<table id="my-tickets"><thead><tr><th>Evento</th><th>Status</th><th>Código</th><th>Valor pago</th></tr></thead><tbody>${rows}</tbody></table>`
  : html`<p>Você ainda não comprou ingressos.</p>`}`,
  });
}
