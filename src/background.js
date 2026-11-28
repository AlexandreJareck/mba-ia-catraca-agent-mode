import { startGatewayWorker } from './sales/gateway-worker.js';

/**
 * Background workers started with the server (and by the test helper).
 * F04: simulated gateway response delivery.
 */
export function startBackground({ pool, config }) {
  const workers = [startGatewayWorker({ pool, config })];
  return {
    async stop() {
      await Promise.all(workers.map((w) => w.stop()));
    },
  };
}
