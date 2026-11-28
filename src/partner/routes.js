import crypto from 'node:crypto';
import express from 'express';

/** Timing-safe API key check (runs before body parsing: a bad key always wins). */
export function requireApiKey(expectedKey) {
  const expected = Buffer.from(String(expectedKey), 'utf8');
  return (req, res, next) => {
    const given = req.get('X-Api-Key');
    if (typeof given === 'string') {
      const buf = Buffer.from(given, 'utf8');
      if (buf.length === expected.length && crypto.timingSafeEqual(buf, expected)) return next();
    }
    res.status(401).json({ error: 'unauthorized' });
  };
}

/** Partner API (F05), mounted at /api/partner. */
export function partnerRouter({ pool, config }) {
  void pool;
  const router = express.Router();
  router.use(requireApiKey(config.partnerApiKey));
  router.use((_req, res) => res.status(404).json({ error: 'not_found' }));
  return router;
}
