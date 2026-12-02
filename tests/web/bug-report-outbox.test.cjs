const assert = require('node:assert/strict');
const {test} = require('node:test');
const {createOutbox} = require('../../static/shared/bug-report-outbox.js');

const body = {text: 'The report must reach the server', screenshot: null};
const quotaError = () => new DOMException('Storage is full', 'QuotaExceededError');

function fixture({online = true, writeError = null} = {}) {
  const entries = new Map();
  let locked = false;
  const storage = {
    async keys() { return [...entries.keys()]; },
    async getItem(key) { return entries.get(key); },
    async setItem(key, value) {
      assert.ok(locked);
      if (writeError) throw writeError;
      entries.set(key, value);
    },
    async removeItem(key) { entries.delete(key); },
  };
  const outbox = createOutbox(storage, async run => {
    assert.ok(!locked);
    locked = true;
    try { return await run(); }
    finally { locked = false; }
  }, () => 'report-key', () => online);
  return {outbox, entries, isLocked: () => locked};
}

test('full storage sends an online bug report directly with its submission key', async () => {
  const {outbox, entries, isLocked} = fixture({writeError: quotaError()});
  let sends = 0;
  const receipt = {id: 'received', status: 'open'};
  const submitted = await outbox.submit('account', body, async (sent, key) => {
    assert.deepEqual(sent, body);
    assert.equal(key, 'report-key');
    assert.equal(isLocked(), false);
    ++sends;
    return receipt;
  });
  assert.equal(submitted, receipt);
  assert.equal(sends, 1);
  assert.equal(entries.size, 0);
});

test('an unsaved report rejects if it cannot be sent', async () => {
  const offline = fixture({online: false, writeError: quotaError()});
  await assert.rejects(offline.outbox.submit('account', body, () => assert.fail('Offline network request')), /Reconnect/);
  const online = fixture({writeError: quotaError()});
  await assert.rejects(online.outbox.submit('account', body, async () => {
    throw new Error('Connection lost');
  }), /Connection lost/);
});

test('an offline report is still queued if the durable write succeeds', async () => {
  const {outbox, entries} = fixture({online: false});
  const result = await outbox.submit('account', body, () => assert.fail('Offline network request'));
  assert.equal(result, null);
  assert.deepEqual(JSON.parse(entries.get('buildplay.bug-report.v1.manual.report-key')),
    {id: 'report-key', scope: 'account', body});
});
