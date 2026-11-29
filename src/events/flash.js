/**
 * Management-page confirmation messages after a redirect (F03 "Provides").
 * The redirect carries only a key (`?ok=<key>`); the text comes from this fixed registry,
 * so a crafted URL cannot make the page show arbitrary text.
 *
 *   registerFlash(key, { text, section })   // section = management-page section id
 *   flashFor(key) -> { type: 'ok', text, section } | null
 */
const messages = new Map();

export function registerFlash(key, { text, section = 'event' }) {
  if (!/^[a-z_]+$/.test(key) || !text) throw new Error('registerFlash requires a lowercase key and a text');
  messages.set(key, { text, section });
}

export function flashFor(key) {
  const m = typeof key === 'string' ? messages.get(key) : undefined;
  return m ? { type: 'ok', text: m.text, section: m.section } : null;
}

export const flashUrl = (eventId, key) => `/organizer/events/${eventId}?ok=${key}`;

registerFlash('updated', { text: 'Evento atualizado' });
registerFlash('published', { text: 'Evento publicado' });
