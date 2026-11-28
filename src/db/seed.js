import { hashPassword } from '../lib/passwords.js';

// Documented in README. Fixed ids keep the seed idempotent across restarts.
export const SEED_PASSWORD = 'catraca123';
export const SEED_USERS = [
  { id: 'usr_organizer_a', name: 'Organizadora A', email: 'organizador.a@catraca.test', role: 'organizer' },
  { id: 'usr_organizer_b', name: 'Organizador B', email: 'organizador.b@catraca.test', role: 'organizer' },
  { id: 'usr_participant', name: 'Participante Seed', email: 'participante@catraca.test', role: 'participant' },
];

/** Idempotent: upserts by e-mail, so it can run on every start without errors or duplicates. */
export async function seed(pool) {
  for (const u of SEED_USERS) {
    const passwordHash = await hashPassword(SEED_PASSWORD);
    await pool.query(
      `INSERT INTO users (id, name, email, password_hash, role)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (email) DO UPDATE
         SET name = EXCLUDED.name, role = EXCLUDED.role, password_hash = EXCLUDED.password_hash`,
      [u.id, u.name, u.email, passwordHash, u.role],
    );
  }
  return SEED_USERS.length;
}
