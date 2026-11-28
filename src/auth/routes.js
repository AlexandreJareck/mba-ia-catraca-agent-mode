import express from 'express';
import { newId } from '../lib/ids.js';
import { hashPassword, verifyPassword } from '../lib/passwords.js';
import { createSession, deleteSession, SESSION_COOKIE, SESSION_DAYS } from './sessions.js';
import { registerPage, loginPage } from './views.js';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function setSessionCookie(res, token) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_DAYS * 24 * 3600 * 1000,
  });
}

export function authRouter({ pool }) {
  const router = express.Router();

  router.get('/register', (req, res) => res.type('html').send(registerPage({ user: req.user })));

  router.post('/register', async (req, res, next) => {
    try {
      const name = String(req.body.name ?? '').trim();
      const email = String(req.body.email ?? '').trim().toLowerCase();
      const password = String(req.body.password ?? '');
      const errs = [];
      if (!name) errs.push('Informe o nome');
      if (!EMAIL_RE.test(email)) errs.push('Informe um e-mail válido');
      if (password.length < 6) errs.push('A senha deve ter pelo menos 6 caracteres');
      if (!errs.length) {
        const exists = await pool.query('SELECT 1 FROM users WHERE email = $1', [email]);
        if (exists.rowCount) errs.push('E-mail já cadastrado');
      }
      if (errs.length) {
        return res.status(422).type('html').send(registerPage({ user: req.user, values: { name, email }, errors: errs }));
      }
      const id = newId('usr');
      // Role is always participant: organizers only come from the seed (R13, out of scope).
      const inserted = await pool.query(
        `INSERT INTO users (id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, 'participant')
         ON CONFLICT (email) DO NOTHING RETURNING id`,
        [id, name, email, await hashPassword(password)],
      );
      if (!inserted.rowCount) {
        return res.status(422).type('html').send(registerPage({ user: req.user, values: { name, email }, errors: ['E-mail já cadastrado'] }));
      }
      if (req.sessionToken) await deleteSession(pool, req.sessionToken);
      setSessionCookie(res, await createSession(pool, id));
      res.redirect(303, '/');
    } catch (err) {
      next(err);
    }
  });

  router.get('/login', (req, res) => res.type('html').send(loginPage({ user: req.user })));

  router.post('/login', async (req, res, next) => {
    try {
      const email = String(req.body.email ?? '').trim().toLowerCase();
      const password = String(req.body.password ?? '');
      const { rows } = await pool.query('SELECT id, role, password_hash FROM users WHERE email = $1', [email]);
      const u = rows[0];
      if (!u || !(await verifyPassword(password, u.password_hash))) {
        return res.status(401).type('html').send(loginPage({ user: req.user, values: { email }, error: 'E-mail ou senha inválidos' }));
      }
      if (req.sessionToken) await deleteSession(pool, req.sessionToken);
      setSessionCookie(res, await createSession(pool, u.id));
      res.redirect(303, u.role === 'organizer' ? '/organizer' : '/');
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', async (req, res, next) => {
    try {
      await deleteSession(pool, req.sessionToken);
      res.clearCookie(SESSION_COOKIE, { path: '/' });
      res.redirect(303, '/');
    } catch (err) {
      next(err);
    }
  });

  return router;
}
