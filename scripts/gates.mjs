// Project gates: syntax check + all automated tests, inside an isolated compose project.
import { run } from './run.mjs';

const project = process.env.GATES_PROJECT || 'catraca-gates';
const base = ['compose', '-p', project, '-f', 'docker-compose.gates.yml'];
let code = run('docker', [...base, 'up', '--build', '--abort-on-container-exit', '--exit-code-from', 'gates', '--attach', 'gates']);
run('docker', [...base, 'down', '-v', '--remove-orphans']);
console.log(code === 0 ? '\nGATES PASSED' : `\nGATES FAILED (exit ${code})`);
process.exit(code);
