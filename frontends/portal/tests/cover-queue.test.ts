import assert from 'node:assert/strict';
import test from 'node:test';
import {CoverQueue,type CoverTask} from '../src/ui/cover-queue';

test('a timed-out visible cover cools down outside the queue slots and retries only once', async t => {
  t.mock.timers.enable({apis:['Date','setTimeout']});
  const queue = new CoverQueue();
  t.after(() => queue.close());
  let attempts = 0;
  let otherStarted = false;
  const stalled: CoverTask[] = Array.from({length:5}, (_, index) => ({
    key: `stalled-${index}`,
    visible: true,
    load: signal => new Promise(resolve => signal.addEventListener('abort', () => resolve(), {once:true})),
  }));
  queue.row('row', () => [
    {key:'retry',visible:true,load:async () => {attempts++; return 'retry';}},
    ...stalled,
    {key:'other',visible:true,load:async () => {otherStarted = true;}},
  ]);

  t.mock.timers.tick(16);
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(attempts, 1);
  assert.equal(otherStarted, false);
  t.mock.timers.tick(16);
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(otherStarted, true);

  t.mock.timers.tick(2500);
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(attempts, 2);
  t.mock.timers.tick(3000);
  assert.equal(attempts, 2);
});

test('a deferred cover waits while offscreen and is canceled when the catalog closes', async t => {
  t.mock.timers.enable({apis:['Date','setTimeout']});
  const queue = new CoverQueue();
  t.after(() => queue.close());
  let attempts = 0;
  let visible = true;
  queue.row('row', () => [{key:'retry',visible,load:async () => {attempts++; return 'retry';}}]);
  t.mock.timers.tick(16);
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(attempts, 1);

  visible = false;
  queue.schedule();
  t.mock.timers.tick(3000);
  assert.equal(attempts, 1);
  visible = true;
  queue.schedule();
  t.mock.timers.tick(16);
  assert.equal(attempts, 2);

  queue.close();
  t.mock.timers.tick(3000);
  assert.equal(attempts, 2);
});
