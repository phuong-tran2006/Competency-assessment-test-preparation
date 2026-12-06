import fs from 'node:fs';
import { setTimeout } from 'node:timers/promises';
const file = 'apps/backend/test-results/browser-env.json';
const deadline = Date.now() + 120000;
while (Date.now() < deadline) {
  if (fs.existsSync(file)) {
    const { baseUrl } = JSON.parse(fs.readFileSync(file, 'utf8'));
    try { const health = await fetch(baseUrl + '/health'); if (health.ok && (await health.json()).database === 'connected') { console.log('Disposable browser fixture ready'); process.exit(0); } } catch { /* initialization still running */ }
  }
  await setTimeout(1000);
}
throw new Error('Release fixture did not pass; inspect apps/backend/test-results/browser-server.log');
