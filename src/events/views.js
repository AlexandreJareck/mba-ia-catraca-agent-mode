import { html, layout } from '../lib/html.js';
import { formatBRL, centsToInput } from '../lib/money.js';
import { formatDisplay, toInputValue } from '../lib/time.js';
import { STATUS_LABELS } from './service.js';

function errorList(errors) {
  if (!errors?.length) return '';
  return html`<ul class="error" id="form-errors">${errors.map((e) => html`<li>${e}</li>`)}</ul>`;
}

function eventFields(v = {}) {
  return html`
  <label>Nome <input name="name" value="${v.name ?? ''}" required></label>
  <label>Local <input name="venue" value="${v.venue ?? ''}" required></label>
  <label>Data e hora de início <input name="startsAt" type="datetime-local" value="${v.startsAt ?? ''}" required></label>
  <label>Lotação <input name="capacity" type="number" min="1" step="1" value="${v.capacity ?? ''}" required></label>
  <label>Preço (R$) <input name="price" inputmode="decimal" placeholder="100,00" value="${v.price ?? ''}" required></label>`;
}

export function organizerListPage({ user, events }) {
  const rows = events.map(
    (e) => html`<tr data-event-id="${e.id}"><td><a href="/organizer/events/${e.id}">${e.name}</a></td><td>${formatDisplay(e.starts_at)}</td><td>${STATUS_LABELS[e.status]}</td></tr>`,
  );
  return layout({
    title: 'Área do organizador',
    user,
    body: html`<h2>Meus eventos</h2>
<p><a href="/organizer/events/new">Novo evento</a></p>
${events.length
  ? html`<table id="organizer-events"><thead><tr><th>Evento</th><th>Início</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>`
  : html`<p>Nenhum evento ainda.</p>`}`,
  });
}

export function newEventPage({ user, values, errors }) {
  return layout({
    title: 'Novo evento',
    user,
    body: html`<h2>Novo evento</h2>
${errorList(errors)}
<form method="post" action="/organizer/events" id="create-form">
${eventFields(values)}
  <button type="submit">Criar evento (rascunho)</button>
</form>`,
  });
}

export function eventToForm(e) {
  return { name: e.name, venue: e.venue, startsAt: toInputValue(e.starts_at), capacity: String(e.capacity), price: centsToInput(e.price_cents) };
}

/** Management page (R04): edit, publish + sections registered by other features. */
export function managementPage({ user, event, counts, available, flash, formValues, formErrors, sections }) {
  const editable = event.status !== 'cancelled';
  const flashHtml = flash && (!flash.section || flash.section === 'event')
    ? html`<p class="flash ${flash.type === 'error' ? 'error' : ''}" id="flash">${flash.text}</p>`
    : '';
  return layout({
    title: event.name,
    user,
    body: html`<p><a href="/organizer">← Meus eventos</a></p>
<h2 id="event-name">${event.name}</h2>
<p>Status: <strong id="event-status" data-status="${event.status}">${STATUS_LABELS[event.status]}</strong></p>
${flashHtml}
<ul id="event-details">
  <li>Início: ${formatDisplay(event.starts_at)}</li>
  <li>Local: ${event.venue}</li>
  <li>Lotação: <span id="event-capacity">${event.capacity}</span> · Ocupadas: ${counts.occupied} · Disponíveis: ${available}</li>
  <li>Preço atual: <span id="event-price">${formatBRL(event.price_cents)}</span></li>
</ul>
${event.status === 'draft'
  ? html`<form method="post" action="/organizer/events/${event.id}/publish" id="publish-form"><button type="submit">Publicar evento</button></form>`
  : ''}
${sections}
${editable
  ? html`<section id="section-edit"><h3>Editar evento</h3>
${errorList(formErrors)}
<form method="post" action="/organizer/events/${event.id}" id="edit-form">
${eventFields(formValues ?? eventToForm(event))}
  <button type="submit">Salvar alterações</button>
</form></section>`
  : html`<p id="edit-disabled">Evento cancelado não pode ser editado.</p>`}`,
  });
}
