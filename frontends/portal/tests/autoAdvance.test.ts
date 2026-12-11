import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {AutoAdvanceController, AUTO_ADVANCE_MAX_MS, AUTO_ADVANCE_MAX_STEPS} from '../src/game/autoAdvance';
import {canMove, controlEnabled, eventAllowed, localOnlyControl, maySubmitMove} from '../src/game/interactions';
import {preparePresentation} from '../src/game/preparePresentation';
import {validateAutoAdvance, validateScene} from '../src/game/validation';
import type {GameSpec, Scene, StateMessage} from '../src/game/types';

const repo = resolve(import.meta.dirname, '../../..');
const spec = (): GameSpec => ({format: 'buildplay-ui', version: 1, viewport: {width: 300, height: 300},
  boards: [{id: 'board', kind: 'grid', x: 0, y: 0, width: 300, height: 300, rows: 3, columns: 3}],
  piece_types: {token: {shape: 'circle', width: 60, height: 60}},
  ui_code: 'const gameUI={reduce(){return {scene:{}}}}'});
const scene = (): Scene => ({
  pieces: [{id: 'token', type: 'token', board: 'board', position: {cell: '0'}, actions: ['tap']}],
  targets: [{id: 'destination', board: 'board', position: {cell: '1'}}],
  controls: [
    {id: 'next', kind: 'button', label: 'Next', local_only: true},
    {id: 'skip', kind: 'button', label: 'Skip', local_only: true},
    {id: 'off', kind: 'button', label: 'Off', local_only: true, disabled: true},
    {id: 'note', kind: 'text', label: 'Note', local_only: true},
    {id: 'submit', kind: 'button', label: 'Submit'},
  ]});
const message = (extra: Partial<StateMessage> = {}): StateMessage =>
  ({type: 'state_changed', status: 'ongoing', move_count: 4, my_player_index: 0, acting_for_player_index: 0, ...extra});
const tap = (id: string) => ({type: 'tap' as const, id});

/** A clock the test moves by hand, so no case ever waits or hangs. Cancelled
 * callbacks can still be delivered on purpose, the way a throttled tab does. */
function harness() {
  let now = 0, nextId = 0;
  const timers = new Map<number, {at: number, run: () => void}>();
  const delivered: {at: number, run: () => void}[] = [];
  const fired: {eventId: string, context: string, at: number}[] = [];
  const controller = new AutoAdvanceController({
    now: () => now,
    schedule: (run, delayMs) => { const id = ++nextId; timers.set(id, {at: now + delayMs, run}); delivered.push(timers.get(id)!); return id; },
    cancel: timer => { timers.delete(timer as number); },
    fire: (eventId, context) => fired.push({eventId, context, at: now}),
  });
  const advance = (ms: number) => {
    const end = now + ms;
    for (;;) {
      const due = [...timers.entries()].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      timers.delete(due[0]); now = due[1].at; due[1].run();
    }
    now = end;
  };
  return {controller, fired, advance, timers, delivered, now: () => now,
    offer: (key: string, delayMs = 900, extra: Record<string, unknown> = {}) =>
      controller.offer({key, delay_ms: delayMs, event_id: 'next'},
        {context: 'state-1', eligible: true, ...extra} as any)};
}

test('local-only controls work off-turn, spectating, in replay and after the end', () => {
  const data = scene();
  validateScene(spec(), data);
  const viewers: [string, StateMessage][] = [
    ['my turn', message()],
    ['off turn', message({acting_for_player_index: null})],
    ['spectator', message({my_player_index: null, acting_for_player_index: null})],
    ['game over', message({status: 'over', acting_for_player_index: null})],
    ['waiting to start', message({status: 'waiting', acting_for_player_index: null})],
    ['replay', message({replay: {move_count: 2} as any, acting_for_player_index: null})],
    ['walkthrough', message({acting_for_player_index: null, presentation_history: []} as any)],
  ];
  for (const [name, viewer] of viewers) {
    assert.equal(eventAllowed(data, tap('next'), viewer), true, name);
    assert.equal(eventAllowed(data, tap('skip'), viewer), true, name);
    assert.equal(eventAllowed(data, {type: 'change', id: 'note', value: 'hi'}, viewer), true, name);
    assert.equal(eventAllowed(data, tap('off'), viewer), false, `${name}: disabled stays disabled`);
    assert.equal(localOnlyControl(data, tap('next'))?.id, 'next', name);
  }
  // A move in flight is busy for every control, local ones included.
  assert.equal(eventAllowed(data, tap('next'), message(), true), false);
  // Rendered and idle is the whole local gate; busy or motion-busy clears it.
  const [next, , off, , submit] = data.controls!;
  assert.equal(controlEnabled(next, false, true), true);
  assert.equal(controlEnabled(next, false, false), false);
  assert.equal(controlEnabled(next, true, false), false, 'motion-busy wins over the turn');
  assert.equal(controlEnabled(off, true, true), false);
  assert.equal(controlEnabled(submit, false, true), false);
  assert.equal(controlEnabled(submit, true, true), true);
});

test('ordinary pieces, targets and controls keep the exact move gate', () => {
  const data = scene();
  for (const viewer of [message({acting_for_player_index: null}),
      message({my_player_index: null, acting_for_player_index: null}),
      message({status: 'over'}), message({status: 'waiting'}),
      message({replay: {move_count: 2} as any})]) {
    assert.equal(canMove(viewer), false);
    for (const id of ['token', 'destination', 'submit'])
      assert.equal(eventAllowed(data, tap(id), viewer), false, id);
  }
  for (const id of ['token', 'destination', 'submit'])
    assert.equal(eventAllowed(data, tap(id), message()), true, id);
  assert.equal(eventAllowed(data, tap('submit'), message(), true), false);
  assert.equal(eventAllowed(data, tap('missing'), message()), false);
  assert.equal(localOnlyControl(data, tap('submit')), undefined);
  assert.equal(localOnlyControl(data, tap('token')), undefined);
  assert.equal(localOnlyControl(data, tap('off')), undefined, 'a disabled control offers nothing');
});

test('only a current player ordinary interaction may submit a move', () => {
  assert.equal(maySubmitMove(false, false, message()), true);
  // The timer and a hand-tapped Skip are the same local-only path.
  assert.equal(maySubmitMove(false, true, message()), false, 'local-only on my own turn');
  assert.equal(maySubmitMove(false, true, message({acting_for_player_index: null})), false);
  assert.equal(maySubmitMove(false, true, message({status: 'over', acting_for_player_index: null})), false);
  assert.equal(maySubmitMove(true, false, message()), false, 'a state delivery');
  assert.equal(maySubmitMove(true, true, message()), false);
  assert.equal(maySubmitMove(false, false, message(), true), false, 'already sent');
  assert.equal(maySubmitMove(false, false, null), false);
});

test('auto-advance cases validate like the schema and the server', () => {
  const cases = JSON.parse(readFileSync(join(repo, 'tests/fixtures/declarative/auto-advance-cases.json'), 'utf8'));
  assert.ok(cases.length >= 20);
  for (const item of cases) {
    const result: any = {scene: {controls: item.controls}};
    if ('auto_advance' in item) result.auto_advance = item.auto_advance;
    if (item.valid) assert.doesNotThrow(() => preparePresentation(spec(), result), item.name);
    else assert.throws(() => preparePresentation(spec(), result), Error, item.name);
  }
  assert.equal(validateAutoAdvance(scene(), undefined), undefined);
  assert.throws(() => preparePresentation(spec(),
    {scene: scene(), auto_advance: {key: 'a', delay_ms: 900, event_id: 'next'}, surprise: 1} as any));
});

test('a step fires once, after its delay, and the next offer continues the sequence', () => {
  const h = harness();
  h.offer('recap:1');
  assert.equal(h.controller.armed, true);
  h.advance(899); assert.deepEqual(h.fired, []);
  h.advance(1);
  assert.deepEqual(h.fired, [{eventId: 'next', context: 'state-1', at: 900}]);
  assert.equal(h.controller.armed, false);
  h.offer('recap:2', 300);
  h.advance(300);
  assert.equal(h.fired.length, 2);
  assert.equal(h.controller.advances, 2);
});

test('the same key and event redelivered keep the running timer', () => {
  const h = harness();
  h.offer('recap:1');
  h.advance(800);
  h.offer('recap:1');            // an identical redelivery
  h.offer('recap:1', 10000);     // even with a different declared delay
  assert.equal(h.timers.size, 1);
  h.advance(100);
  assert.deepEqual(h.fired.map(item => item.at), [900], 'not restarted');
  // A different step replaces the pending one instead of stacking timers.
  h.offer('recap:2');
  h.advance(400);
  h.offer('recap:3', 300);
  assert.equal(h.timers.size, 1);
  h.advance(300);
  assert.deepEqual(h.fired.map(item => item.at), [900, 1600]);
});

test('motion this response started delays the step until it ends', () => {
  const h = harness();
  h.offer('recap:1', 500, {motionMs: 1400});
  h.advance(1899); assert.deepEqual(h.fired, []);
  h.advance(1); assert.equal(h.fired.length, 1);
});

test('a tap, a state change, motion, busy, no offer and unmount all cancel', () => {
  const cancelled = (stop: (h: ReturnType<typeof harness>) => void) => {
    const h = harness();
    h.offer('recap:1');
    h.advance(400);
    stop(h);
    h.advance(60000);
    assert.deepEqual(h.fired, []);
    return h;
  };
  cancelled(h => h.controller.userInteraction());                    // Skip, Back, any tap
  cancelled(h => h.controller.interrupt());                          // motion, busy, reduced motion
  cancelled(h => h.controller.dispose());                            // unmount
  cancelled(h => h.controller.offer(undefined, {context: 'state-1', eligible: true}));
  cancelled(h => h.offer('recap:1', 900, {eligible: false}));       // replay / walkthrough / busy
  cancelled(h => h.controller.offer(undefined, {context: 'state-2', eligible: true}));
  // A new state may offer its own step, and only that one can fire.
  const h = harness();
  h.offer('recap:1');
  h.advance(400);
  h.controller.offer({key: 'recap:1', delay_ms: 300, event_id: 'next'}, {context: 'state-2', eligible: true});
  h.advance(300);
  assert.deepEqual(h.fired, [{eventId: 'next', context: 'state-2', at: 700}]);
  // A scheduler that delivers a cancelled callback anyway finds nothing.
  const late = harness();
  late.offer('recap:1');
  late.controller.userInteraction();
  late.delivered.forEach(timer => timer.run());
  assert.deepEqual(late.fired, []);
  const gone = harness();
  gone.offer('recap:1');
  gone.controller.dispose();
  gone.delivered.forEach(timer => timer.run());
  gone.offer('recap:2');
  gone.advance(60000);
  assert.deepEqual(gone.fired, [], 'a disposed renderer never re-arms');
});

test('reduced motion, replay and a walkthrough never schedule, manual controls remain', () => {
  // The renderer folds all three into `eligible`; the controls themselves are
  // gated only by the rendered-and-idle test above.
  const h = harness();
  h.offer('recap:1', 300, {eligible: false});
  assert.equal(h.controller.armed, false);
  h.advance(60000);
  assert.deepEqual(h.fired, []);
  assert.equal(controlEnabled(scene().controls![0], false, true), true);
});

test('changing keys every step cannot evade the step or time caps', () => {
  const h = harness();
  for (let step = 0; step < 500; step++) {
    // A fresh key and alternating buttons each time, with an empty response
    // thrown in: the sequence is keyed by the host state, not by the game.
    h.controller.offer({key: `step-${step}`, delay_ms: 300, event_id: step % 2 ? 'skip' : 'next'},
      {context: 'state-1', eligible: true});
    if (!h.controller.armed) break;
    h.advance(300);
    if (step % 7 === 3) h.controller.offer(undefined, {context: 'state-1', eligible: true});
  }
  assert.equal(h.fired.length, AUTO_ADVANCE_MAX_STEPS);
  assert.equal(h.controller.advances, AUTO_ADVANCE_MAX_STEPS);
  h.offer('one-more', 300);
  assert.equal(h.controller.armed, false, 'the cap holds; manual controls are untouched');
  // Ninety seconds of auto-play, motion included, however the steps split it.
  const slow = harness();
  for (let step = 0; step < 500; step++) {
    slow.controller.offer({key: `slow-${step}`, delay_ms: 10000, event_id: 'next'},
      {context: 'state-1', eligible: true, motionMs: 5000});
    if (!slow.controller.armed) break;
    slow.advance(15000);
  }
  assert.equal(slow.fired.length, 6);
  assert.ok(slow.fired.at(-1)!.at <= AUTO_ADVANCE_MAX_MS);
  slow.offer('late', 300);
  assert.equal(slow.controller.armed, false);
});

test('a genuine state change or the player taking over starts a fresh sequence', () => {
  const h = harness();
  for (let step = 0; step < AUTO_ADVANCE_MAX_STEPS; step++) { h.offer(`s${step}`, 300); h.advance(300); }
  h.offer('capped', 300);
  assert.equal(h.controller.armed, false);
  h.controller.offer({key: 'new-state', delay_ms: 300, event_id: 'next'}, {context: 'state-2', eligible: true});
  assert.equal(h.controller.armed, true);
  h.advance(300);
  assert.equal(h.controller.advances, 1);
  const manual = harness();
  for (let step = 0; step < AUTO_ADVANCE_MAX_STEPS; step++) { manual.offer(`s${step}`, 300); manual.advance(300); }
  manual.controller.userInteraction();
  manual.offer('after-the-player-tapped', 300);
  assert.equal(manual.controller.armed, true);
});

test('backgrounding freezes the step and never bursts on return', () => {
  const h = harness();
  h.offer('recap:1', 1000);
  h.advance(400);
  h.controller.pause();
  assert.equal(h.controller.armed, false);
  h.advance(10 * 60_000);            // ten minutes in a pocket
  assert.deepEqual(h.fired, []);
  h.controller.resume();
  h.advance(599); assert.deepEqual(h.fired, []);
  h.advance(1);
  assert.equal(h.fired.length, 1, 'exactly the step that was waiting');
  // Background time does not eat the ninety seconds.
  h.offer('recap:2', 10000);
  assert.equal(h.controller.armed, true);
  // A state delivered to a background tab waits for the player.
  const away = harness();
  away.controller.pause();
  away.offer('recap:1', 500);
  away.advance(60000);
  assert.deepEqual(away.fired, []);
  away.controller.resume();
  away.advance(500);
  assert.equal(away.fired.length, 1);
  // Pausing with nothing pending, and resuming twice, are inert.
  const idle = harness();
  idle.controller.pause(); idle.controller.resume(); idle.controller.resume();
  idle.advance(60000);
  assert.deepEqual(idle.fired, []);
});

test('a recap survives opponents moving on: the same key in the new state reschedules', () => {
  const h = harness();
  const offer = (context: string) => h.controller.offer(
    {key: 'recap:round-3:5', delay_ms: 900, event_id: 'next'}, {context, eligible: true});
  offer('7|31|ongoing||');
  h.advance(800);
  // An opponent drafts. The renderer interrupts before the new scene is even
  // applied, so the old timer can never fire into it, and the newly rendered
  // response -- same step, same key, because this viewer is still watching
  // the tally -- is fresh rather than suppressed until the key changes.
  h.controller.interrupt();
  offer('8|32|ongoing||');
  assert.equal(h.controller.armed, true);
  assert.equal(h.timers.size, 1);
  h.advance(899);
  assert.deepEqual(h.fired, [], 'the stale timer did not fire at its old time');
  h.advance(1);
  assert.deepEqual(h.fired, [{eventId: 'next', context: '8|32|ongoing||', at: 1700}]);
  // Even a cancelled callback delivered late by the scheduler stays inert.
  h.delivered.forEach(timer => timer.run());
  assert.equal(h.fired.length, 1);
  // Several opponent moves in a row keep the recap alive each time, and the
  // caps restart only because the server really moved the match on: the game
  // cannot mint a revision, a move count or a status, and an identical
  // redelivery keeps the old context and its counters.
  for (let move = 33; move < 40; move++) {
    h.controller.interrupt();
    offer(`${move - 24}|${move}|ongoing||`);
    assert.equal(h.controller.armed, true, `move ${move}`);
    h.advance(900);
  }
  assert.equal(h.fired.length, 8);
  assert.equal(h.controller.advances, 1, 'one advance in the current state');
});
