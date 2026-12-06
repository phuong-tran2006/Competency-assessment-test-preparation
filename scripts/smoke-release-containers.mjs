import assert from 'node:assert/strict';

// Run via stdin in the backend container on the private Compose network.
const health = await fetch('http://127.0.0.1:3000/api/health');
assert.equal(health.status, 200);
const healthBody = await health.json();
assert.equal(healthBody.status, 'ok');
assert.equal(healthBody.database, 'connected');
assert.equal((await fetch('http://127.0.0.1:3000/api/openapi.json')).status, 404);
assert.equal((await fetch('http://127.0.0.1:3000/api/instructor/courses')).status, 401);

const frontend = await fetch('http://frontend/');
assert.equal(frontend.status, 200);
assert.ok(frontend.headers.get('content-security-policy')?.includes("default-src 'self'"));
assert.equal(frontend.headers.get('x-content-type-options'), 'nosniff');
assert.ok(frontend.headers.get('cache-control')?.includes('no-cache'));
const html = await frontend.text();
const asset = html.match(/src="([^"]+\.js)"/);
assert.ok(asset, 'Production index must reference its compiled JavaScript');
const script = await fetch(new URL(asset[1], 'http://frontend/'));
assert.equal(script.status, 200);
assert.equal(script.headers.get('x-content-type-options'), 'nosniff');
assert.ok(script.headers.get('content-security-policy'), 'Asset locations must inherit security headers');
assert.ok(script.headers.get('cache-control')?.includes('max-age=31536000'));
assert.equal((await fetch('http://frontend/recommendations')).status, 200);
console.log('Production containers PASS: database health, auth, disabled docs, SPA fallback, security/cache headers');
