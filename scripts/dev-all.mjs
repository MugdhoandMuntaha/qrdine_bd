import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const nextBin = path.resolve(rootDir, 'node_modules', 'next', 'dist', 'bin', 'next');

const services = [
  { name: 'api', color: '\x1b[35m', port: 4000, cwd: path.join(rootDir, 'apps', 'api') },
  { name: 'customer', color: '\x1b[36m', port: 3001, cwd: path.join(rootDir, 'apps', 'customer') },
  { name: 'admin', color: '\x1b[32m', port: 3002, cwd: path.join(rootDir, 'apps', 'admin') },
  { name: 'staff', color: '\x1b[33m', port: 3006, cwd: path.join(rootDir, 'apps', 'staff') },
  { name: 'kitchen', color: '\x1b[31m', port: 3004, cwd: path.join(rootDir, 'apps', 'kitchen') },
  { name: 'super-admin', color: '\x1b[34m', port: 3005, cwd: path.join(rootDir, 'apps', 'super-admin') },
];

const reset = '\x1b[0m';
const children = [];

console.log('\nStarting QR Dine monorepo (6 independent Next.js apps):');
for (const svc of services) {
  console.log(`  ${svc.color}[${svc.name.padEnd(11)}]${reset} http://localhost:${svc.port}`);
}
console.log('');

function prefixOutput(stream, label, color, target) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.length > 0) {
        target.write(`${color}[${label}]${reset} ${line}\n`);
      }
    }
  });
  stream.on('end', () => {
    if (buffer.length > 0) {
      target.write(`${color}[${label}]${reset} ${buffer}\n`);
    }
  });
}

for (const svc of services) {
  const child = spawn(process.execPath, [nextBin, 'dev', '-p', String(svc.port)], {
    cwd: svc.cwd,
    env: { ...process.env, FORCE_COLOR: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const label = svc.name.padEnd(11);
  prefixOutput(child.stdout, label, svc.color, process.stdout);
  prefixOutput(child.stderr, label, svc.color, process.stderr);
  child.on('exit', (code) => {
    console.log(`${svc.color}[${label}]${reset} exited with code ${code}`);
  });
  children.push(child);
}

let shuttingDown = false;
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log('\nStopping all QR Dine apps...');
  for (const child of children) {
    if (!child.killed) {
      child.kill('SIGTERM');
    }
  }
  setTimeout(() => process.exit(0), 1500);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
