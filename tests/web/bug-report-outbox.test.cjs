const assert = require('node:assert/strict');
const {test} = require('node:test');
const {createOutbox} = require('../../static/shared/bug-report-outbox.js');

const body = {text: 'The report must reach the server', screenshot: null};
const quotaError = () => new DOMException('Storage is full', 'QuotaExceededError');

function fixture({online = true, writeError = null} = {}) {
  const entries = new Map();
  let locked = false;
  let nextId = 0;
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
  }, () => ++nextId === 1 ? 'report-key' : `report-key-${nextId}`, () => online);
  return {outbox, entries, isLocked: () => locked, goOnline: () => { online = true; }};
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

test('one queue holds at most five reports across accounts and report types', async () => {
  const {outbox, entries, goOnline} = fixture({online: false});
  const noSend = () => assert.fail('Offline network request');
  for (let n = 0; n < 5; n++) {
    await outbox.submit(n % 2 ? 'account' : 'visitor', {...body, automatic: n === 0}, noSend);
  }
  await assert.rejects(outbox.submit('another account', body, noSend), /queue is full/);
  goOnline();
  const receipt = {id: 'delivered', status: 'open'};
  assert.equal(await outbox.submit('another account', body, async () => receipt), receipt);
  assert.equal(entries.size, 5);
});

test('reconnecting after sign-in drains reports using their original scope', async () => {
  const {outbox, entries, goOnline} = fixture({online: false});
  const noSend = () => assert.fail('Offline network request');
  await outbox.submit('visitor', body, noSend);
  await outbox.submit('previous account', body, noSend);
  await outbox.submit('unavailable account', body, noSend);
  await outbox.submit('current account', body, noSend);
  goOnline();
  const sends = [];
  await outbox.flush(scope => {
    if (scope === 'unavailable account') return undefined;
    return async (sent, key) => {
      sends.push([scope, key]);
      assert.deepEqual(sent, body);
      if (scope === 'current account') throw new Error('Connection lost');
      return {id: key, status: 'open'};
    };
  }, true);
  assert.deepEqual(sends, [
    ['visitor', 'report-key'],
    ['previous account', 'report-key-2'],
    ['current account', 'report-key-4'],
  ]);
  assert.deepEqual([...entries.values()].map(raw => JSON.parse(raw).scope),
    ['unavailable account', 'current account']);
});
