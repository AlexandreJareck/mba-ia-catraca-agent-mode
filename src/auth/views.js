import { html, layout } from '../lib/html.js';

function errors(list) {
  if (!list?.length) return '';
  return html`<ul class="error" id="form-errors">${list.map((e) => html`<li>${e}</li>`)}</ul>`;
}

export function registerPage({ user, values = {}, errors: errs = [] }) {
  return layout({
    title: 'Criar conta',
    user,
    body: html`<h2>Criar conta de participante</h2>
${errors(errs)}
<form method="post" action="/register">
  <label>Nome <input name="name" value="${values.name ?? ''}" required></label>
  <label>E-mail <input name="email" type="email" value="${values.email ?? ''}" required></label>
  <label>Senha <input name="password" type="password" minlength="6" required></label>
  <button type="submit">Criar conta</button>
</form>
<p>Já tem conta? <a href="/login">Entrar</a></p>`,
  });
}

export function loginPage({ user, values = {}, error }) {
  return layout({
    title: 'Entrar',
    user,
    body: html`<h2>Entrar</h2>
${error ? html`<p class="error" id="login-error">${error}</p>` : ''}
<form method="post" action="/login">
  <label>E-mail <input name="email" type="email" value="${values.email ?? ''}" required></label>
  <label>Senha <input name="password" type="password" required></label>
  <button type="submit">Entrar</button>
</form>
<p>Novo por aqui? <a href="/register">Criar conta</a></p>`,
  });
}
