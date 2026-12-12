import fs from 'node:fs';
import { setTimeout } from 'node:timers/promises';

const file = 'apps/backend/test-results/browser-env.json';
const logFile = 'apps/backend/test-results/browser-server.log';
const deadline = Date.now() + 600000;

function dumpLog() {
  if (!fs.existsSync(logFile)) {
    console.error('No browser-server.log yet');
    return;
  }
  const text = fs.readFileSync(logFile, 'utf8');
  console.error(text.slice(-8000));
}

while (Date.now() < deadline) {
  if (fs.existsSync(file)) {
    const { baseUrl } = JSON.parse(fs.readFileSync(file, 'utf8'));
    try {
      const health = await fetch(baseUrl + '/health');
      if (health.ok && (await health.json()).database === 'connected') {
        console.log('Disposable browser fixture ready');
        process.exit(0);
      }
    } catch { /* initialization still running */ }
  }
  await setTimeout(1000);
}

dumpLog();
throw new Error('Release fixture did not pass; inspect apps/backend/test-results/browser-server.log');
