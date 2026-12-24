// Exercise the same restricted protocol as a reviewer against a synthetic
// Tic-tac-toe fixture. This is an opt-in CI check, separate from live audits.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createInterface} from 'node:readline';
import {setTimeout as delay} from 'node:timers/promises';

const [catalog, output, scope = 'standard'] = process.argv.slice(2);

async function scenario(mode, mobile, {scrollOnly = false, rosterCatalog, fixedSeats} = {}) {
  const name = fixedSeats ? `fixed-seats-${fixedSeats}` : rosterCatalog ? 'mobile-scroll-roster' : scrollOnly ? 'mobile-scroll' : mode;
  const players = fixedSeats ?? (rosterCatalog ? 4 : 2);
  const seats = Array.from({length: players}, (_, index) => index + 1);
  const settings = path.join(output, `${name}.json`);
  const evidence = path.join(output, name);
  await writeFile(settings, JSON.stringify({
    catalog: path.resolve(rosterCatalog ?? catalog), mode, players, width: mobile ? 390 : 1200,
    height: scrollOnly ? 667 : mobile ? 844 : 960, mobile, allowed_seats: mode === 'multiplayer' && (!rosterCatalog || fixedSeats) ? seats : [1],
  }));
  const child = spawn(process.execPath, ['audit/blind-play-host.mjs', settings, evidence],
    {stdio: ['pipe', 'pipe', 'inherit']});
  const ended = new Promise(resolve => child.once('exit', resolve));
  const lines = createInterface({input: child.stdout})[Symbol.asyncIterator]();
  let stage = 'launch';
  let seat = 1;
  let activeCommand;
  const eventsFrom = async () => (await readFile(path.join(evidence, 'events.jsonl'), 'utf8'))
    .trim().split('\n').map(JSON.parse);
  const terminal = events => events.find(event => event.kind === 'match_finished' && event.mode === mode && event.seats === players);
  function act(command) {
    // One operation at a time is part of the broker protocol.
    activeCommand = JSON.stringify(command);
    child.stdin.write(activeCommand + '\n');
    return lines.next().then(({value, done}) => {
      assert(!done, `Host exited at ${stage}`);
      return JSON.parse(value);
    });
  }
  async function observe() {
    const result = await act({action: 'observe'});
    assert(result.ok, `Observation failed at ${stage}`);
    assert.equal(result.view.seat, seat);
    assert.equal(result.view.screenshot.mime_type, 'image/jpeg');
    assert.equal(Buffer.from(result.view.screenshot.data, 'base64').subarray(0, 2).toString('hex'), 'ffd8');
    return result.view;
  }
  async function tap(control) {
    assert.equal((await act({action: 'tap', x: control.x, y: control.y})).ok, true);
  }
  async function switchTo(next) {
    const result = await act({action: 'switch_seat', seat: next});
    if (result.ok) seat = next;
    return result.ok;
  }
  async function waitControl(pattern, scroll = false) {
    for (let attempt = 0; attempt < 20; attempt++) {
      const view = await observe();
      const button = view.controls.find(control => !control.disabled && pattern.test(control.label));
      if (button) return button;
      if (scroll && attempt % 2 === 1) {
        assert.equal((await act({action: 'scroll', x: Math.floor(view.width / 2), y: view.height - 104,
          deltaX: 0, deltaY: 400})).ok, true);
      }
      await delay(250);
    }
    assert.fail(`Could not find ${pattern} at ${stage}`);
  }
  try {
    assert.equal((await act({action: 'evaluate', source: 'window.location'})).ok, false);
    assert.equal((await act({action: 'switch_seat', seat: players + 1})).ok, false);
    assert.equal((await act({action: 'tap', x: -2, y: 30})).ok, false);
    if (fixedSeats) {
      stage = `open ${fixedSeats} independent Portal seats through the same invite`;
      await tap(await waitControl(/^Invite your friends to play$/, true));
      await tap(await waitControl(/^Create invite$/));
      for (const next of seats.slice(1)) {
        for (let attempt = 0; seat !== next && attempt < 20; attempt++) {
          if (!await switchTo(next)) await delay(250);
        }
        assert.equal(seat, next);
        await tap(await waitControl(/^Join match$/, true));
      }
      stage = 'accept a move from each seat in the lobby';
      for (let attempt = 0; attempt < players * 18; attempt++) {
        const events = await eventsFrom();
        if (terminal(events)) break;
        const view = await observe();
        const cell = view.controls.find(control => !control.disabled && /^Cell 1$/.test(control.label));
        if (cell) {
          await tap(cell);
        } else {
          const waiting = view.text.match(/Waiting for Player (\d+)\b/);
          const next = waiting ? Number(waiting[1]) : seat % players + 1;
          if (next !== seat) assert.equal(await switchTo(next), true);
        }
        await delay(200);
      }
      const end = terminal(await eventsFrom());
      assert.equal(end?.moves, players, 'All fixed seats must have accepted one move and reached a terminal result');
      stage = 'retain a terminal board from each fixed seat';
      for (const next of seats) {
        assert.equal(await switchTo(next), true);
        for (let attempt = 0; attempt < 20; attempt++) {
          await observe();
          if ((await eventsFrom()).some(event => event.kind === 'finished_board' && event.seat === next && event.match === end.match)) break;
          await delay(250);
        }
      }
      child.stdin.end();
      assert.equal(await ended, 0);
      const events = await eventsFrom();
      const moves = events.filter(event => ['match_update', 'match_finished'].includes(event.kind)
        && event.match === end.match && event.operation === 'move');
      assert.deepEqual(moves.map(event => event.seat).sort((a, b) => a - b), seats);
      const frames = events.filter(event => event.kind === 'finished_board' && event.match === end.match);
      assert.deepEqual(frames.map(event => event.seat).sort((a, b) => a - b), seats);
      assert.equal(new Set(frames.map(event => event.image)).size, players);
      return;
    }
    if (rosterCatalog) {
      stage = 'select the below-fold four-player roster immediately after a touch scroll';
      await tap(await waitControl(/^How to play$/));
      const firstScreen = await observe();
      assert(!firstScreen.controls.some(control => control.label === 'Players: 4'));
      assert.equal((await act({action: 'scroll', x: 209, y: 733, deltaX: 0, deltaY: 540})).ok, true);
      const nextScreen = await observe();
      const roster = nextScreen.controls.find(control => control.label === 'Players: 4' && !control.disabled);
      assert(roster, 'The long scroll did not reveal the four-player roster');
      await tap(roster);
      await tap(await waitControl(/^Invite your friends to play$/, true));
      await tap(await waitControl(/^Create invite$/));
      // The host only records this lobby when its target is the assigned four.
      let created = false;
      for (let attempt = 0; attempt < 20 && !created; attempt++) {
        created = (await eventsFrom()).some(event => event.kind === 'match_update' && event.operation === 'create');
        if (!created) await delay(100);
      }
      assert(created, 'The observed roster control did not select a four-player invite');
      child.stdin.end();
      assert.equal(await ended, 0);
      return;
    }
    if (scrollOnly) {
      stage = 'reveal the below-fold pass and play button by touch scrolling';
      await waitControl(/^Walkthrough$/);
      const firstScreen = await observe();
      assert(!firstScreen.controls.some(control => control.label === 'Pass and play'));
      assert.equal((await act({action: 'scroll', x: 195, y: firstScreen.height - 104,
        deltaX: 0, deltaY: 560})).ok, true);
      await waitControl(/^Pass and play$/);
      child.stdin.end();
      assert.equal(await ended, 0);
      return;
    }
    if (mode === 'pass_and_play') {
      stage = 'walkthrough';
      await tap(await waitControl(/^Walkthrough$/));
      let complete = false;
      for (let attempt = 0; attempt < 48; attempt++) {
        const view = await observe();
        const begin = view.controls.find(control => !control.disabled && control.label === 'Begin play');
        if (begin && view.text.includes('Match finished')) {
          await tap(begin);
          complete = true;
          break;
        }
        const navigation = view.controls.find(control => !control.disabled && /^Next\b/.test(control.label));
        if (navigation) await tap(navigation);
        await delay(300);
      }
      assert(complete, 'Portal walkthrough did not reach its finished frame');
    }
    stage = `start ${mode}`;
    if (mode === 'multiplayer') {
      await tap(await waitControl(/^Invite your friends to play$/, true));
      await tap(await waitControl(/^Create invite$/));
      for (let attempt = 0; seat !== 2 && attempt < 15; attempt++) {
        if (!await switchTo(2)) await delay(250);
      }
      assert.equal(seat, 2, 'The reviewer could not switch to the invite seat');
      await tap(await waitControl(/^Join match$/, true));
    } else {
      const label = mode === 'computer' ? /^Play against the computer$/ : /^Pass and play$/;
      await tap(await waitControl(label, true));
    }
    stage = `play ${mode}`;
    const moves = [4, 1, 5, 2, 6, 3, 7, 8, 9];
    let finished = false;
    for (let attempt = 0; attempt < 70; attempt++) {
      const view = await observe();
      const attempts = view.controls.filter(control => !control.disabled);
      const next = moves.map(cell => attempts.find(control => control.label === `Cell ${cell}`)).find(Boolean);
      if (terminal(await eventsFrom())) {
        finished = true;
        break;
      }
      const handoff = attempts.find(control => /^(?:Pass the device|I.m ready)$/.test(control.label));
      if (handoff) await tap(handoff);
      else if (next) await tap(next);
      else if (mode === 'multiplayer') assert.equal(await switchTo(seat === 1 ? 2 : 1), true);
      await delay(325);
    }
    assert(finished, `No finished board for ${mode}`);
    let settled = false;
    for (let attempt = 0; attempt < 20; attempt++) {
      await observe();
      const events = await eventsFrom();
      const end = terminal(events);
      if (end?.outcome && events.some(event => event.kind === 'finished_board' && event.match === end.match)) {
        settled = true;
        break;
      }
      await delay(250);
    }
    assert(settled, `No acknowledged result and settled Portal frame for ${mode}`);
    child.stdin.end();
    assert.equal(await ended, 0);
    const events = await eventsFrom();
    if (mode === 'pass_and_play') assert(events.some(event => event.kind === 'walkthrough_finished'));
  } catch (error) {
    child.kill('SIGTERM');
    console.error(`Blind Portal smoke failed at ${stage}, last action ${activeCommand}`);
    throw error;
  }
}

const [boardFixture] = JSON.parse(await readFile(catalog, 'utf8'));
if (scope === 'expanded') {
  // Reuse the smoke board for a test-only clockwise turn fixture. Each seat
  // makes one visible move. The disposable package never enters the catalog.
  const gameSchemas = structuredClone(boardFixture.game_schemas);
  for (const key of ['state', 'view']) gameSchemas[key].properties.turn = {type: 'integer', minimum: 0, maximum: 9};
  const server = `
const game = {
  newMatch(ctx) {
    return {state: {board: Array(9).fill(-1), turn: 0, scores: [0, 0], selected: [], matched: [],
      roll: 0, total: 0, winner: -1, turns: 0, over: false}, turn: [ctx.players[0].id]};
  },
  applyMove(state, id, move, ctx) {
    if (state.over || id !== ctx.players[state.turn].id || move.cell !== 0) throw new InvalidMove("Illegal move");
    const next = state.turn + 1;
    if (next === ctx.players.length) return {state: {...state, over: true}, turn: null, outcome: {kind: "draw"}, payouts: {}};
    return {state: {...state, turn: next}, turn: [ctx.players[next].id]};
  }
};`;
  for (const fixedSeats of [5, 10]) {
    const rosterCatalog = path.join(output, `fixed-catalog-${fixedSeats}.json`);
    await writeFile(rosterCatalog, JSON.stringify([{
      ...boardFixture, name: 'Fixed-seat lobby fixture',
      game_logic_rules: 'Each player taps the first cell once.', allowed_player_counts: [fixedSeats],
      supported_match_kinds: ['multiplayer'], server_code: server, game_schemas: gameSchemas, walkthrough: null,
    }]));
    await scenario('multiplayer', true, {fixedSeats, rosterCatalog});
  }
} else {
  assert.equal(scope, 'standard');
  const rosterCatalog = path.join(output, 'roster-catalog.json');
  const gameRules = Array.from({length: 13}, () =>
    'Take your turn by choosing an open square. You can review the board and rules whenever you need them.',
  ).join('\n\n');
  await writeFile(rosterCatalog, JSON.stringify([{
    ...boardFixture, id: 'blind-smoke-roster', name: 'Roster selection fixture',
    allowed_player_counts: [2, 3, 4], game_logic_rules: gameRules,
  }]));

  await scenario('multiplayer', true, {rosterCatalog});
  await scenario('pass_and_play', true, {scrollOnly: true});
  await scenario('pass_and_play', true);
  await scenario('computer', false);
  await scenario('multiplayer', false);
}
