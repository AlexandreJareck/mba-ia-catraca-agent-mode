/**
 * Background workers started with the server (and by the test helper).
 * Features register their workers here (F04: simulated gateway delivery).
 */
export function startBackground({ pool, config }) {
  const workers = [];
  void pool;
  void config;
  return {
    async stop() {
      await Promise.all(workers.map((w) => w.stop()));
    },
  };
}
