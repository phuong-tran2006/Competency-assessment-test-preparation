// Run only against a disposable local/staging DB with a dedicated student.
// Creates CONCURRENCY attempts, answers one question per attempt, submits together,
// retries submits and verifies that mastery counters increased exactly once.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const base = process.env.LOAD_BASE_URL;
const token = process.env.LOAD_TOKEN;
const topicId = process.env.LOAD_TOPIC_ID;
const concurrency = Number(process.env.LOAD_CONCURRENCY ?? 50);
if (process.env.LOAD_CONFIRM !== 'disposable-data' || !base || !token || !topicId || !Number.isInteger(concurrency) || concurrency < 1 || concurrency > 100) {
  throw new Error('Set LOAD_CONFIRM=disposable-data, LOAD_BASE_URL, LOAD_TOKEN, LOAD_TOPIC_ID; optional LOAD_CONCURRENCY=50 (1..100). This writes attempts/mastery.');
}
const url = new URL(base);
if (url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('Remote load targets require HTTPS');
async function request(method, path, body) {
  const response = await fetch(base.replace(/\/$/, '') + path, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(60000) });
  const result = await response.json();
  assert.ok(response.ok, `HTTP ${response.status}: ${JSON.stringify(result)}`);
  return result;
}
const before = await request('GET', '/users/me/mastery/' + encodeURIComponent(topicId));
const attempts = [];
for (let i = 0; i < concurrency; i++) {
  const attempt = await request('POST', '/attempts', { topicIds: [topicId], questionCount: 1, durationMin: 30 });
  const detail = await request('GET', '/attempts/' + attempt.attemptId);
  const question = detail.questions[0];
  assert.ok(question?.options?.[0]?.id, 'Expected public question options');
  await request('PUT', `/attempts/${attempt.attemptId}/answers/${question.questionId}`, { selectedOptionIds: [question.options[0].id] });
  attempts.push(attempt.attemptId);
}
const started = performance.now();
const latencies = [];
const submissions = await Promise.allSettled(attempts.map(async (id) => {
  const start = performance.now();
  try { return await request('POST', `/attempts/${id}/submit`, {}); }
  finally { latencies.push(Math.round(performance.now() - start)); }
}));
const elapsedMs = Math.round(performance.now() - started);
const failures = submissions.filter((row) => row.status === 'rejected').length;
latencies.sort((a,b) => a-b);
const percentile = (fraction) => latencies[Math.max(0, Math.ceil(latencies.length*fraction)-1)];
const performanceReport = { concurrency, elapsedMs, requests: submissions.length, failures, errorRate: failures / submissions.length,
  latencyMs: { p50: percentile(0.5), p95: percentile(0.95), p99: percentile(0.99), max: latencies.at(-1) } };
if (failures) {
  const report = { status: 'FAIL', ...performanceReport };
  if (process.env.LOAD_REPORT_PATH) fs.writeFileSync(process.env.LOAD_REPORT_PATH, JSON.stringify(report,null,2));
  throw new Error(JSON.stringify(report));
}
const after = await request('GET', '/users/me/mastery/' + encodeURIComponent(topicId));
assert.equal(after.attempts - before.attempts, concurrency, 'Every selected answer must update mastery exactly once');
await Promise.all(attempts.map((id) => request('POST', `/attempts/${id}/submit`, {})));
// Concurrent retries of the same attempt must also be serialized/idempotent.
await Promise.all(Array.from({ length: concurrency }, () => request('POST', `/attempts/${attempts[0]}/submit`, {})));
const retried = await request('GET', '/users/me/mastery/' + encodeURIComponent(topicId));
assert.equal(retried.attempts, after.attempts);
assert.equal(retried.masteryScore, after.masteryScore);
const report = { status: 'PASS', ...performanceReport, masteryUpdates: after.attempts - before.attempts, idempotentRetry: true, sameAttemptConcurrentRetry: true };
if (process.env.LOAD_REPORT_PATH) fs.writeFileSync(process.env.LOAD_REPORT_PATH, JSON.stringify(report,null,2));
console.log(JSON.stringify(report, null, 2));
