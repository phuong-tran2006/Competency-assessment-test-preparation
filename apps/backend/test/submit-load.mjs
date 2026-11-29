// Run only against a disposable local/staging DB with a dedicated student.
// Creates CONCURRENCY attempts, answers one question per attempt, submits together,
// retries submits and verifies that mastery counters increased exactly once.
import assert from 'node:assert/strict';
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
await Promise.all(attempts.map((id) => request('POST', `/attempts/${id}/submit`, {})));
const elapsedMs = Math.round(performance.now() - started);
const after = await request('GET', '/users/me/mastery/' + encodeURIComponent(topicId));
assert.equal(after.attempts - before.attempts, concurrency, 'Every selected answer must update mastery exactly once');
await Promise.all(attempts.map((id) => request('POST', `/attempts/${id}/submit`, {})));
const retried = await request('GET', '/users/me/mastery/' + encodeURIComponent(topicId));
assert.equal(retried.attempts, after.attempts);
assert.equal(retried.masteryScore, after.masteryScore);
console.log(JSON.stringify({ status: 'PASS', concurrency, elapsedMs, masteryUpdates: after.attempts - before.attempts, idempotentRetry: true }, null, 2));
