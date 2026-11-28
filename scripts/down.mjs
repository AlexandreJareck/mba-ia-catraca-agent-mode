// Stops and removes every container/network started by `npm run up` (the DB volume is kept).
import { run } from './run.mjs';

process.exit(run('docker', ['compose', 'down', '--remove-orphans']));
