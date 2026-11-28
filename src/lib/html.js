const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

/** Marks a string as already-safe HTML. */
export class SafeHtml {
  constructor(value) {
    this.value = value;
  }
  toString() {
    return this.value;
  }
}

export const raw = (value) => new SafeHtml(String(value ?? ''));

function render(value) {
  if (value instanceof SafeHtml) return value.value;
  if (Array.isArray(value)) return value.map(render).join('');
  if (value === null || value === undefined || value === false) return '';
  return escapeHtml(value);
}

/** Tagged template: interpolations are escaped unless they are SafeHtml (or arrays of it). */
export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += render(values[i]) + strings[i + 1];
  return new SafeHtml(out);
}

/** Navigation links depend on the signed-in user (set by F02's loadSession). */
function nav(user) {
  const links = [html`<a href="/">Vitrine</a>`];
  if (user?.role === 'participant') links.push(html`<a href="/my-tickets">Meus ingressos</a>`);
  if (user?.role === 'organizer') links.push(html`<a href="/organizer">Área do organizador</a>`);
  if (user) {
    links.push(html`<span class="user">${user.name}</span>`);
    links.push(html`<form method="post" action="/logout" class="inline"><button type="submit">Sair</button></form>`);
  } else {
    links.push(html`<a href="/login">Entrar</a>`, html`<a href="/register">Criar conta</a>`);
  }
  return html`<nav>${links}</nav>`;
}

export function layout({ title, user, body }) {
  return html`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Catraca</title>
<style>
body{font-family:system-ui,sans-serif;max-width:960px;margin:0 auto;padding:0 16px 48px;color:#222}
header{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #ddd;margin-bottom:16px}
nav{display:flex;gap:12px;align-items:center}
form.inline{display:inline}
table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #eee;padding:6px;text-align:left}
label{display:block;margin:8px 0}input{padding:4px}
.error{color:#a40000}.flash{background:#eef7ee;padding:8px}.flash.error{background:#fdecec}
section{border:1px solid #e5e5e5;border-radius:6px;padding:12px;margin:16px 0}
dl#dashboard{display:grid;grid-template-columns:max-content auto;gap:4px 16px}
</style>
</head>
<body>
<header><h1><a href="/">Catraca</a></h1>${nav(user)}</header>
<main>
${body}
</main>
</body>
</html>`.value;
}
