function int(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw new Error(`Invalid integer for ${name}: ${raw}`);
  return n;
}

/**
 * Default values are the evaluator's default mode. Gateway windows follow the brief
 * (2–5 s and 30–40 s) with safety margins for the 200 ms worker poll and a page reload.
 */
export function loadConfig(overrides = {}) {
  const config = {
    port: int('PORT', 3000),
    databaseUrl: process.env.DATABASE_URL || 'postgres://catraca:catraca@localhost:5432/catraca',
    partnerApiKey: process.env.PARTNER_API_KEY || 'catraca-partner-key-2026',
    gateway: {
      fastMinMs: int('GATEWAY_FAST_MIN_MS', 2000),
      fastMaxMs: int('GATEWAY_FAST_MAX_MS', 4300),
      slowMinMs: int('GATEWAY_SLOW_MIN_MS', 30500),
      slowMaxMs: int('GATEWAY_SLOW_MAX_MS', 39500),
      pollMs: int('GATEWAY_POLL_MS', 200),
    },
    ...overrides,
  };
  if (overrides.gateway) config.gateway = { ...loadConfig().gateway, ...overrides.gateway };
  return config;
}
