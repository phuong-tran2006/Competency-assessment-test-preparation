const base = process.env.UPTIME_BASE_URL;
if (!base || new URL(base).protocol !== 'https:') throw new Error('Set HTTPS UPTIME_BASE_URL');
async function check() {
  const home = await fetch(base, { signal: AbortSignal.timeout(15000) });
  if (!home.ok) throw new Error('Frontend unavailable: ' + home.status);
  const health = await fetch(base.replace(/\/$/, '') + '/api/health', { signal: AbortSignal.timeout(15000) });
  const data = await health.json();
  if (!health.ok || data.status !== 'ok' || data.database !== 'connected') throw new Error('Backend/database unhealthy');
}
try { await check(); console.log('UPTIME PASS'); }
catch (error) {
  console.error(error.message);
  if (process.env.ALERT_WEBHOOK_URL) {
    const alert = await fetch(process.env.ALERT_WEBHOOK_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'V-ACT uptime failure: ' + error.message }), signal: AbortSignal.timeout(10000) });
    if (!alert.ok) console.error('Alert webhook rejected: ' + alert.status);
  }
  process.exitCode = 1;
}
