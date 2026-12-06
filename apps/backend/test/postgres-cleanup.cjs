const assert = require('node:assert/strict');
const { setTimeout } = require('node:timers/promises');

/** pg Pool.end can resolve before its sockets finish closing. Never force-drop. */
async function dropProofDatabase(admin, name) {
  assert.match(name, /^(seed_(demo|production|restore)|assessment_(verify|restore)|release_verify)_[a-f0-9]{12}$/);
  const deadline = performance.now() + 10000;
  for (;;) {
    try {
      await admin.query('DROP DATABASE "' + name + '"');
      return;
    } catch (error) {
      if (error.code !== '55006' || performance.now() >= deadline) throw error;
      await setTimeout(50);
    }
  }
}
module.exports = { dropProofDatabase };
