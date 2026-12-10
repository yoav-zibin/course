import {after, before, test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {
  WalkthroughMachine, walkthroughPlayers, type WalkthroughCall,
} from '../src/game/walkthrough';
import {rulesSource} from '../src/game/runtimeSource';
import {
  WALKTHROUGH_SUGGESTION_CAPS, sanitizeWalkthroughSuggestionBatch,
  replayWalkthroughDraft, suggestWalkthroughsUsing, utf8ByteLength, validateWalkthroughDraft,
  walkthroughDraftJson, type WalkthroughSuggestionEvaluator,
} from '../src/game/walkthroughSuggestion';

/* Every fake game below runs through the actual source-generation path
 * (walkthroughSuggestionSource: schemas, practice prelude, the platform
 * generator, then the game) in the native QuickJS runtime the shared
 * walkthrough tests compile — never in this process. Only the timeout
 * and malformed-output tests inject an evaluator, and even those hand
 * the real runtime the batches they do not deliberately break. */
let temporary = '';
let binary = '';
before(() => {
  if (process.platform === 'win32') return;
  temporary = mkdtempSync(join(tmpdir(), 'buildplay-walkthrough-drafts-'));
  binary = join(temporary, 'runtime');
  const base = resolve(import.meta.dirname, '../modules/game-runtime/cpp');
  const compilation = spawnSync(process.env.CC || 'cc', ['-O1', '-std=gnu11', '-D_GNU_SOURCE', '-DCONFIG_VERSION="2025-09-13"', '-I', base,
    resolve(import.meta.dirname, 'native/runtime_cli.c'), join(base, 'buildplay_runtime.c'),
    ...['quickjs', 'cutils', 'libregexp', 'libunicode', 'dtoa'].map((name) => join(base, `quickjs/${name}.c`)), '-lm', '-o', binary],
    {encoding: 'utf8', timeout: 45000});
  assert.equal(compilation.status, 0, compilation.stderr);
});
after(() => { if (temporary) rmSync(temporary, {recursive: true, force: true}); });

const runIsolated: WalkthroughSuggestionEvaluator = async (source) => {
  const response = spawnSync(binary, {input: source, encoding: 'utf8', timeout: 10000});
  assert.equal(response.status, 0, response.stderr);
  const boundary = response.stdout.indexOf('\n');
  const text = response.stdout.slice(boundary + 1);
  if (response.stdout.slice(0, boundary) !== '0') throw new Error(text);
  return text;
};
const ready = () => Boolean(binary);
const suggest = (game: any, options: any = {}, evaluate = runIsolated) =>
  suggestWalkthroughsUsing(evaluate, game, options);

/* A line game in the rules contract's shape: seats rotate by turn[0], the
 * board records every played cell, and the view is the test's projection
 * of the state. [endAt] 0 plays forever. */
function lineGame({endAt = 0, view = '{board: state.board, scores: [state.n, 0]}',
    propose = 'randomMove(state, id, ctx) { return {cell: Math.floor(ctx.random() * 1000)}; }',
    applyExtra = '', counts = [2], schemas = undefined}: any = {}) {
  return {
    allowed_player_counts: counts,
    game_schemas: schemas,
    server_code: `
      const game = {
        newMatch(ctx) { return {state: {n: 0, board: [], secret: 0}, turn: [ctx.players[0].id]}; },
        applyMove(state, id, move, ctx) {
          ${applyExtra}
          const n = state.n + 1;
          const next = {n, board: [...state.board, move.cell === undefined ? n : move.cell],
            secret: state.secret + 1000 + n};
          if (${endAt} && n >= ${endAt}) return {state: next, turn: null, payouts: {}};
          return {state: next, turn: [ctx.players[n % ctx.players.length].id]};
        },
        viewFor(state, id, ctx) { return ${view}; },
        ${propose}
      };`,
  };
}
const signatures = (batch: any) =>
  batch.suggestions.map((line: any) => JSON.stringify(line.moves.map((entry: any) => entry.move)));

test('the generator uses the gate seats, seed, clock, turn order, and move counts', async () => {
  if (!ready()) return;
  // The probe throws on any deviation, so a returned draft is the proof:
  // smallest allowed count (2 of [3, 2]), the synthetic human seats with
  // pot 0, seed 0 reset before newMatch/applyMove/viewFor (the first
  // Mulberry32 draw of seed 0), the frozen clock, mover = turn[0], and
  // move_count before the move for proposals and applyMove, after it for
  // viewFor — the count WalkthroughMachine renders with.
  const game = {
    allowed_player_counts: [3, 2],
    server_code: `
      const SEED0 = 0.26642920868471265;
      function check(ctx, moveCount) {
        if (ctx.pot !== 0 || ctx.move_count !== moveCount || Date.now() !== 0 ||
            typeof ctx.random !== "function" || typeof ctx.estimateWinChance !== "function")
          throw new Error("context");
        const want = [1, 2].map(n => ({id: "walkthrough-player-" + n, kind: "human",
          active: true, display_name: "Player " + n, picture_url: "", max_loss: 0}));
        if (JSON.stringify(ctx.players) !== JSON.stringify(want)) throw new Error("seats");
      }
      const game = {
        newMatch(ctx) {
          check(ctx, 0);
          if (ctx.random() !== SEED0) throw new Error("newMatch seed");
          return {state: {n: 0, board: []}, turn: [ctx.players[0].id]};
        },
        applyMove(state, id, move, ctx) {
          check(ctx, state.n);
          if (ctx.random() !== SEED0) throw new Error("applyMove seed");
          if (id !== ctx.players[state.n % 2].id) throw new Error("mover is not turn[0]");
          const n = state.n + 1;
          const next = {n, board: [...state.board, move.cell]};
          return n >= 10 ? {state: next, turn: null, payouts: {}}
            : {state: next, turn: [ctx.players[n % 2].id]};
        },
        viewFor(state, id, ctx) {
          check(ctx, state.n);
          if (id !== "walkthrough-player-1") throw new Error("not seat 0");
          if (ctx.random() !== SEED0) throw new Error("viewFor seed");
          return {board: state.board, scores: [state.n, 0]};
        },
        randomMove(state, id, ctx) {
          check(ctx, state.n);
          if (id !== ctx.players[state.n % 2].id) throw new Error("proposal seat");
          return {cell: Math.floor(ctx.random() * 1000)};
        },
      };`,
  };
  let calls = 0;
  const batch = await suggest(game, {}, async (source) => { calls++; return runIsolated(source); });
  assert.equal(calls, 1, 'one bounded isolated invocation per batch');
  assert.equal(batch.candidatesTried, WALKTHROUGH_SUGGESTION_CAPS.candidates);
  assert.equal(batch.batchCandidates, WALKTHROUGH_SUGGESTION_CAPS.candidates);
  assert.equal(batch.retried, false);
  assert.ok(batch.suggestions.length >= 1);
  for (const line of batch.suggestions) {
    assert.deepEqual(line.moves.map((entry) => entry.playerIndex),
      line.moves.map((_, index) => index % 2));
    assert.equal(line.ended, true);
    assert.equal(line.moves.length, 10);
    assert.ok(line.moves.at(-1)!.events.includes('terminal'));
  }
});

test('the same game and options produce the same drafts; another seed base explores', async () => {
  if (!ready()) return;
  const game = lineGame();
  const first = await suggest(game, {seedBase: 7});
  const again = await suggest(game, {seedBase: 7});
  assert.deepEqual(again, first);
  const other = await suggest(game, {seedBase: 8});
  assert.notDeepEqual(signatures(other), signatures(first));
});

test('candidate, move, total-work, suggestion, and result-size caps hold', async () => {
  if (!ready()) return;
  assert.deepEqual({...WALKTHROUGH_SUGGESTION_CAPS}, {
    candidates: 12, retryCandidates: 6, maxMoves: 16, targetMoves: 12,
    suggestions: 3, totalAppliedMoves: 192, resultBytes: 131072,
  });
  let raw = '';
  const batch = await suggest(lineGame(), {candidates: 1000, maxMoves: 100},
    async (source) => (raw = await runIsolated(source)));
  assert.equal(batch.batchCandidates, 12);
  assert.equal(batch.candidatesTried, 12);
  assert.ok(batch.suggestions.length <= 3);
  for (const line of batch.suggestions) {
    assert.ok(line.moves.length <= 16 && line.moves.length >= 8, `${line.moves.length} moves`);
    assert.equal(line.ended, false);
  }
  const sandbox = JSON.parse(raw);
  assert.equal(sandbox.appliedMoves, 192, '12 candidates to the 16-move cap, and no more');
  assert.ok(utf8ByteLength(raw) <= WALKTHROUGH_SUGGESTION_CAPS.resultBytes);
  // Move lists and tags only: no state or view crosses back.
  assert.deepEqual(Object.keys(sandbox).sort(), ['appliedMoves', 'candidatesTried', 'suggestions']);
  for (const line of sandbox.suggestions) {
    assert.deepEqual(Object.keys(line).sort(), ['basic', 'ended', 'moves', 'quality']);
    for (const entry of line.moves)
      assert.deepEqual(Object.keys(entry).sort(), ['events', 'move', 'playerIndex']);
  }
  const small = await suggest(lineGame(), {candidates: 2, maxMoves: 5});
  assert.equal(small.batchCandidates, 2);
  assert.ok(small.suggestions.every((line) => line.moves.length <= 5));
});

test('drafts are distinct, and event tags come from what seat 0 can see', async () => {
  if (!ready()) return;
  const batch = await suggest(lineGame());
  assert.equal(batch.suggestions.length, 3);
  assert.equal(new Set(signatures(batch)).size, 3);

  // A scripted progression: the score moves, a phase turns, pieces leave.
  const staged = lineGame({view: `{
    scores: [state.n >= 2 ? 5 : 0, 0],
    phase: state.n >= 4 ? "scoring" : "opening",
    pieces: state.n >= 6 ? ["a"] : ["a", "b", "c"],
    extra: state.n >= 8 ? ["t"] : [],
    cells: ["K", ""], step: state.n}`});
  const lines = (await suggest(staged)).suggestions;
  assert.ok(lines.length);
  const events = new Set(lines[0].moves.flatMap((entry) => entry.events));
  for (const event of ['score_change', 'phase_change', 'visible_loss', 'visible_gain'])
    assert.ok(events.has(event as any), `${event} in ${[...events]}`);
  assert.equal(lines[0].basic, false);
});

test('solo games draft too, and a new kind of move is tagged once it appears', async () => {
  if (!ready()) return;
  const solo = await suggest(lineGame({counts: [1]}));
  assert.ok(solo.suggestions.length);
  assert.ok(solo.suggestions.every((line) =>
    line.moves.every((entry) => entry.playerIndex === 0)));

  // Three opening placements, then a different action shape from then on.
  const varied = lineGame({propose: `randomMove(state, id, ctx) {
    const cell = Math.floor(ctx.random() * 1000);
    return state.n < 3 ? {cell} : {action: "draft", card: cell};
  }`});
  const batch = await suggest(varied);
  assert.ok(batch.suggestions.length);
  for (const line of batch.suggestions) {
    assert.ok(!line.moves[0].events.includes('new_action'));
    assert.ok(line.moves[3].events.includes('new_action'), JSON.stringify(line.moves[3]));
    assert.equal(line.moves.filter((entry) => entry.events.includes('new_action')).length, 1);
  }
});

test('hidden full-state changes create no event tags', async () => {
  if (!ready()) return;
  // The secret grows by thousands and the board fills, but seat 0's view
  // never changes: every tag must stay quiet (or terminal), and the draft
  // is honestly basic.
  const batch = await suggest(lineGame({endAt: 9, view: '{board: [0], scores: [0, 0], phase: "play"}'}));
  assert.ok(batch.suggestions.length);
  for (const line of batch.suggestions) {
    assert.equal(line.basic, true);
    for (const entry of line.moves)
      assert.ok(entry.events.every((event) => event === 'quiet' || event === 'terminal'),
        JSON.stringify(entry.events));
  }
});

test('a setup-only line is a basic opening draft; a short ending is kept', async () => {
  if (!ready()) return;
  const setup = await suggest(lineGame({view: '{board: state.board}'}));
  assert.ok(setup.suggestions.length);
  assert.ok(setup.suggestions.every((line) => line.basic && !line.ended));

  const short = await suggest(lineGame({endAt: 4}));
  assert.ok(short.suggestions.length);
  assert.ok(short.suggestions.every((line) => line.ended && line.moves.length === 4));
  assert.ok(short.suggestions[0].moves.at(-1)!.events[0] === 'terminal',
    'the most salient tag leads');
});

test('randomMove is preferred, computerMove is the fallback, neither is graceful', async () => {
  if (!ready()) return;
  const both = lineGame({propose: `
    randomMove(state, id, ctx) { return {cell: Math.floor(ctx.random() * 1000)}; },
    computerMove() { throw new Error("must not be asked"); }`});
  assert.ok((await suggest(both)).suggestions.length);

  const computerOnly = lineGame({propose:
    'computerMove(state, id, ctx) { return {cell: Math.floor(ctx.random() * 1000)}; }'});
  assert.ok((await suggest(computerOnly)).suggestions.length);

  const neither = await suggest(lineGame({propose: 'playerLeft() { return {}; }'}));
  assert.deepEqual(neither.suggestions, []);
  assert.equal(neither.candidatesTried, 0);
});

test('engine errors discard candidates, not the batch; all failing is graceful', async () => {
  if (!ready()) return;
  const flaky = lineGame({propose: `randomMove(state, id, ctx) {
    const draw = ctx.random();
    if (state.n === 0 && draw < 0.5) throw new Error("this candidate");
    return {cell: Math.floor(draw * 1000)};
  }`});
  const batch = await suggest(flaky);
  assert.equal(batch.candidatesTried, 12);
  assert.ok(batch.suggestions.length);

  const broken = await suggest(lineGame({applyExtra: 'throw new Error("engine");'}));
  assert.deepEqual(broken.suggestions, []);
  assert.equal(broken.candidatesTried, 12);

  for (const game of [
      {server_code: 'const game = {};', allowed_player_counts: [2]},
      {server_code: 'this is not javascript', allowed_player_counts: [2]},
      {server_code: '', allowed_player_counts: [2]},
      {server_code: 'const game = {};', allowed_player_counts: []},
      lineGame({propose: 'randomMove() { return "not a move"; }'}),
      lineGame({propose: 'randomMove() { return {cell: "x"}; }',
        schemas: {move: {type: 'object', properties: {cell: {type: 'integer'}}, required: ['cell']}}}),
  ]) {
    const result = await suggest(game);
    assert.deepEqual(result.suggestions, [], JSON.stringify(game).slice(0, 80));
    assert.equal(result.retried, false);
  }
});

test('prefix regeneration keeps the exact prefix and fills only the suffix', async () => {
  if (!ready()) return;
  const game = lineGame();
  const prefix = [{cell: 111}, {cell: 222}];
  const batch = await suggest(game, {prefixMoves: prefix, seedBase: 3});
  assert.ok(batch.suggestions.length);
  for (const line of batch.suggestions) {
    assert.deepEqual(line.moves.slice(0, 2).map((entry) => entry.move), prefix);
    assert.deepEqual(line.moves.slice(0, 2).map((entry) => entry.playerIndex), [0, 1]);
    assert.ok(line.moves[0].events.length, 'prefix events are recomputed');
    assert.ok(line.moves.length > 2 && line.moves.length <= 16);
  }
  const regenerated = await suggest(game, {prefixMoves: prefix, seedBase: 4});
  assert.notDeepEqual(signatures(regenerated), signatures(batch));

  // Invalid, already-terminal, and no-room prefixes yield nothing, quietly.
  const picky = lineGame({applyExtra: 'if (move.cell === 999) throw new InvalidMove("no");'});
  assert.deepEqual((await suggest(picky, {prefixMoves: [{cell: 999}]})).suggestions, []);
  assert.deepEqual((await suggest(lineGame({endAt: 2}),
    {prefixMoves: [{cell: 1}, {cell: 2}]})).suggestions, []);
  assert.deepEqual((await suggest(game,
    {prefixMoves: [{cell: 1}, {cell: 2}], maxMoves: 2})).suggestions, []);
  assert.deepEqual((await suggest(game, {prefixMoves: [{cell: 1} as any, [1] as any]})).suggestions, []);
});

test('a timeout retries once, much smaller; other failures do not', async () => {
  if (!ready()) return;
  const game = lineGame();
  let calls = 0;
  const recovered = await suggest(game, {}, async (source) => {
    if (++calls === 1) throw new Error('Game execution exceeded its time limit');
    return runIsolated(source);
  });
  assert.equal(calls, 2);
  assert.equal(recovered.retried, true);
  assert.equal(recovered.batchCandidates, WALKTHROUGH_SUGGESTION_CAPS.retryCandidates);
  assert.equal(recovered.candidatesTried, 6);
  assert.ok(recovered.suggestions.length);

  calls = 0;
  const stillSlow = await suggest(game, {}, async () => {
    calls++;
    throw new Error('Game exceeded its time or memory limit');
  });
  assert.equal(calls, 2, 'exactly one retry');
  assert.deepEqual(stillSlow, {suggestions: [], candidatesTried: 0, batchCandidates: 6, retried: true});

  calls = 0;
  const failed = await suggest(game, {}, async () => { calls++; throw new Error('worker failed'); });
  assert.equal(calls, 1);
  assert.equal(failed.retried, false);
  assert.deepEqual(failed.suggestions, []);
});

test('a game that never returns hits the real runtime deadline and the smaller retry', {timeout: 30000}, async () => {
  if (!ready()) return;
  const batch = await suggest(lineGame({propose: 'randomMove() { while (true) {} }'}));
  assert.deepEqual(batch, {suggestions: [], candidatesTried: 0, batchCandidates: 6, retried: true});
});

test('untrusted sandbox output is validated before it can reach the UI', async () => {
  const game = lineGame();
  const line = (moves: any, extra: any = {}) =>
    ({moves, ended: false, basic: false, quality: 10, ...extra});
  const entry = (move: any, extra: any = {}) =>
    ({move, playerIndex: 0, events: ['visible_gain'], ...extra});
  const crafted = JSON.stringify({candidatesTried: 999, suggestions: [
    line([entry({cell: 1}), entry({cell: 2}, {playerIndex: 1})]),
    line([entry({cell: 1}), entry({cell: 2}, {playerIndex: 1})]), // duplicate
    line([entry({cell: 3}, {events: ['mind_reading']})]),
    line([entry({cell: 3}, {playerIndex: 9})]),
    line([entry({cell: 3}, {events: ['terminal']}), entry({cell: 4})]),
    line([entry({a: {b: {c: {d: {e: {f: {g: {h: {i: 1}}}}}}}}})]),
    line([entry([1, 2])]),
    line(Array.from({length: 17}, (_, i) => entry({cell: i}))),
    line([entry({cell: 5})], {quality: 'great'}),
    'not a line',
  ]});
  const batch = await suggest(game, {}, async () => crafted);
  assert.equal(batch.candidatesTried, 12, 'tried is clamped to the batch');
  assert.equal(batch.suggestions.length, 1);
  assert.deepEqual(batch.suggestions[0].moves.map((item) => item.move), [{cell: 1}, {cell: 2}]);

  // Prototype pollution, non-finite numbers, a rewritten prefix, an
  // oversized result, and plain garbage all come back empty.
  for (const raw of [
      '{"candidatesTried":1,"suggestions":[{"moves":[{"move":{"__proto__":{"x":1}},"playerIndex":0,"events":["quiet"]}],"ended":false,"basic":true,"quality":1}]}',
      '{"candidatesTried":1,"suggestions":[{"moves":[{"move":{"cell":1e999},"playerIndex":0,"events":["quiet"]}],"ended":false,"basic":true,"quality":1}]}',
      'not json',
      JSON.stringify({candidatesTried: 1, suggestions: [], padding: 'x'.repeat(140000)}),
  ]) assert.deepEqual((await suggest(game, {}, async () => raw)).suggestions, []);
  assert.equal(({} as any).x, undefined);

  const rewritten = JSON.stringify({candidatesTried: 1, suggestions: [
    line([entry({cell: 999}), entry({cell: 2}, {playerIndex: 1})])]});
  assert.deepEqual((await suggest(game, {prefixMoves: [{cell: 111}]},
    async () => rewritten)).suggestions, [], 'the sandbox may not rewrite the kept prefix');

  assert.deepEqual(sanitizeWalkthroughSuggestionBatch(null,
    {playerCount: 2, maxMoves: 16, batchCandidates: 12, prefixMoves: []}),
    {suggestions: [], candidatesTried: 0});
});

test('export validation matches the published schema and the JSON is exact', () => {
  assert.deepEqual(validateWalkthroughDraft([]), ['no_steps']);
  assert.deepEqual(validateWalkthroughDraft(undefined as any), ['no_steps']);
  assert.deepEqual(validateWalkthroughDraft([
    {text: 'Welcome', move: null}, {text: 'A real move', move: {cell: 4}}, {text: 'Done'},
  ]), []);
  assert.deepEqual(validateWalkthroughDraft(
    Array.from({length: 51}, () => ({text: 'x', move: null}))), ['too_many_steps']);
  assert.deepEqual(validateWalkthroughDraft([{text: '  ', move: null}]), ['empty_text']);
  assert.deepEqual(validateWalkthroughDraft([{text: 'x'.repeat(2001)}]), ['text_too_long']);
  assert.deepEqual(validateWalkthroughDraft([{text: '🎲'.repeat(2000)}]), [],
    'code points, as the server counts them');
  for (const move of [[1], 'cell', 4, {cell: Number.NaN}, {cell: Infinity}])
    assert.deepEqual(validateWalkthroughDraft([{text: 'x', move: move as any}]), ['bad_move']);
  assert.deepEqual(validateWalkthroughDraft([
    {text: '', move: [1] as any}, {text: 'x'.repeat(2001)},
  ]), ['empty_text', 'text_too_long', 'bad_move']);

  const json = walkthroughDraftJson([
    {text: 'Welcome'}, {text: 'Center', move: {cell: 4}}, {text: 'Done', move: null},
  ]);
  assert.deepEqual(JSON.parse(json), {steps: [
    {text: 'Welcome', move: null},
    {text: 'Center', move: {cell: 4}},
    {text: 'Done', move: null},
  ]});
});

/* One real package, end to end: the bundled Tic-tac-toe (the routine-CI
 * game) generates drafts in the native runtime, and a draft then replays
 * through the actual WalkthroughMachine — welcome and closing narration
 * included — under the gate's seed and clock. The generator only ever
 * returns moves; this is the preview proving them. */
test('bundled Tic-tac-toe drafts in the real runtime and replays in the player', {timeout: 60000}, async () => {
  if (!ready()) return;
  const game = JSON.parse(readFileSync(
    resolve(import.meta.dirname, '../src/core/bundled-tictactoe.json'), 'utf8'));
  const batch = await suggest(game);
  assert.equal(batch.candidatesTried, 12);
  assert.equal(batch.suggestions.length, 3);
  assert.equal(new Set(signatures(batch)).size, 3);
  for (const line of batch.suggestions) {
    assert.ok(line.moves.length >= 5 && line.moves.length <= 9, `${line.moves.length} moves`);
    const cells = line.moves.map((entry) => entry.move.cell);
    assert.ok(cells.every((cell: any) => Number.isInteger(cell) && cell >= 0 && cell < 9));
    assert.equal(new Set(cells).size, cells.length, 'no cell is played twice');
    assert.deepEqual(line.moves.map((entry) => entry.playerIndex),
      line.moves.map((_, index) => index % 2));
  }

  const players = walkthroughPlayers(Math.min(...game.allowed_player_counts));
  const call: WalkthroughCall = async (name, args, moveCount) => {
    const value = JSON.parse(await runIsolated(rulesSource(game, name, args, {
      players: players.map((player) => ({
        id: player.id, kind: player.kind, active: true,
        display_name: player.name, picture_url: '', max_loss: 0,
      })),
      pot: 0, move_count: moveCount,
    }, 0, 0)));
    if (!value || value.ok !== true) throw new Error(value?.message || 'Local game rules failed');
    return value.result;
  };
  for (const line of batch.suggestions) {
    const steps = [
      {text: 'Welcome', move: null},
      ...line.moves.map((entry, index) => ({text: `Move ${index + 1}`, move: entry.move})),
      {text: 'That is the game', move: null},
    ];
    assert.deepEqual(validateWalkthroughDraft(steps), []);
    const machine = new WalkthroughMachine(steps, players, call);
    let current = await machine.start();
    assert.deepEqual(current.view.board, Array(9).fill(-1));
    while (!current.isLast) current = await machine.next();
    assert.equal(current.moveCount, line.moves.length);
    assert.equal(current.status, line.ended ? 'over' : 'ongoing');
    assert.equal(current.view.board.filter((cell: number) => cell !== -1).length,
      line.moves.length);
  }

  // Regenerating from a kept Tic-tac-toe opening stays legal and exact.
  const opening = batch.suggestions[0].moves.slice(0, 2).map((entry) => entry.move);
  const suffix = await suggest(game, {prefixMoves: opening, seedBase: 99});
  assert.ok(suffix.suggestions.length);
  assert.ok(suffix.suggestions.every((line) =>
    JSON.stringify(line.moves.slice(0, 2).map((entry) => entry.move)) === JSON.stringify(opening)));
});

/* Regressions from the representative smoke pass, where the mechanics were
 * legal and the narration was not: ordinary relocations called captures,
 * zero-point tricks called score changes, setup-only Tichu labelled
 * standard, and lines padded past their natural boundary. */

test('a relocation is neither a capture nor an arrival; a real loss and gain are', async () => {
  if (!ready()) return;
  // Move 1: K steps sideways (one path empties, one fills). Move 2: P
  // leaves and nothing fills. Move 3: P arrives and nothing empties.
  const game = lineGame({endAt: 9, view: `(() => {
    const n = state.n;
    if (n === 0) return {cells: ["K", "", "P", ""]};
    if (n === 1) return {cells: ["", "K", "P", ""]};
    if (n === 2) return {cells: ["", "K", "", ""]};
    if (n === 3) return {cells: ["", "K", "", "P"]};
    return {cells: n % 2 ? ["K", "", "", "P"] : ["", "K", "", "P"]};
  })()`});
  const lines = (await suggest(game)).suggestions;
  assert.ok(lines.length);
  for (const line of lines) {
    assert.ok(!line.moves[0].events.includes('visible_loss'), JSON.stringify(line.moves[0]));
    assert.ok(!line.moves[0].events.includes('visible_gain'), JSON.stringify(line.moves[0]));
    assert.ok(line.moves[1].events.includes('visible_loss'), JSON.stringify(line.moves[1]));
    assert.ok(line.moves[2].events.includes('visible_gain'), JSON.stringify(line.moves[2]));
  }
});

test('a zero score appearing or a summary resetting to zero is not points moving', async () => {
  if (!ready()) return;
  // Hearts in miniature: trick 1 worth 0 (lastTrick appears with points
  // 0), trick 2 worth 13, trick 3 worth 0 again (the summary resets).
  const game = lineGame({endAt: 9, view: `{
    cells: state.n % 2 ? ["K", ""] : ["", "K"],
    lastTrick: state.n === 0 ? null : {points: state.n === 2 ? 13 : 0}}`});
  const lines = (await suggest(game)).suggestions;
  assert.ok(lines.length);
  for (const line of lines) {
    assert.ok(!line.moves[0].events.includes('score_change'), JSON.stringify(line.moves[0]));
    assert.ok(line.moves[1].events.includes('score_change'), JSON.stringify(line.moves[1]));
    assert.ok(!line.moves[2].events.includes('score_change'), JSON.stringify(line.moves[2]));
  }
});

test('a scoring summary never overrules a standing score that did not move', async () => {
  if (!ready()) return;
  // Azul v7 in miniature: the last-round recap records gross placement
  // points at move 2, but floor penalties wipe them out and the standing
  // scores stay 0-0; only at move 4 does the real score move. The
  // summary appearing must not be narrated as the score changing.
  const game = lineGame({endAt: 8, view: `{
    cells: state.n % 2 ? ["K", ""] : ["", "K"],
    scores: [state.n >= 4 ? 2 : 0, 0],
    last_scoring: state.n < 2 ? null : {players: [{placements: [{points: 1}]}]}}`});
  const lines = (await suggest(game)).suggestions;
  assert.ok(lines.length);
  for (const line of lines) {
    assert.ok(line.moves.length >= 4, JSON.stringify(line.moves.length));
    assert.ok(!line.moves[1].events.includes('score_change'), JSON.stringify(line.moves[1]));
    assert.ok(line.moves[3].events.includes('score_change'), JSON.stringify(line.moves[3]));
  }
});

test('setup-only is basic, a scoreless board that changes every move is not', async () => {
  if (!ready()) return;
  // Calls and phase turns seat 0 can barely see, points never move: the
  // Tichu shape, whatever the phase fields claim.
  const setup = lineGame({view: `{
    phase: state.n < 2 ? "calls" : state.n < 4 ? "pass" : "waiting",
    calls: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(i => i < state.n ? "x" : null),
    options: Array.from({length: state.n * 7}, (_, i) => i),
    hand: [1, 2, 3]}`});
  const setupLines = (await suggest(setup)).suggestions;
  assert.ok(setupLines.length);
  assert.ok(setupLines.every((line) => line.basic && !line.ended),
    JSON.stringify(setupLines.map((line) => [line.moves.length, line.basic])));
  // No score, no phase, one move shape — but the board visibly changes on
  // every move, so a chess-like opening stays a standard draft.
  const chessLike = lineGame({view: `{
    cells: ["", "", "", ""].map((_, i) => i === state.n % 4 ? "K" : i === (state.n + 2) % 4 ? "P" : "")}`});
  const chessLines = (await suggest(chessLike)).suggestions;
  assert.ok(chessLines.length);
  assert.ok(chessLines.every((line) => !line.basic && line.moves.length >= 8),
    JSON.stringify(chessLines.map((line) => [line.moves.length, line.basic])));
});

test('a line stops at its scoring boundary instead of padding, and keeps a real ending', async () => {
  if (!ready()) return;
  // Azul in miniature: ordinary gains, a tiling at move 11 (points and a
  // new round), then more ordinary moves to the cap. Event bonuses used
  // to out-earn the length charge and pad this to 15-16.
  const tiling = lineGame({view: `{
    board: state.board,
    scores: [state.n >= 11 ? 4 : 0, 0],
    round: state.n >= 11 ? 2 : 1}`});
  const lines = (await suggest(tiling)).suggestions;
  assert.ok(lines.length);
  for (const line of lines) {
    assert.equal(line.moves.length, 11, JSON.stringify(line.moves.map((m) => m.events)));
    assert.ok(line.moves.at(-1)!.events.includes('score_change'));
    assert.ok(line.moves.at(-1)!.events.includes('phase_change'));
    assert.equal(line.moves.at(-1)!.events[0], 'score_change',
      'points lead the blurb, not the phase');
    assert.equal(line.basic, false);
  }
  // The gentle charge for endings: a complete 15-move game beats its own
  // first 12 moves.
  const complete = (await suggest(lineGame({endAt: 15, view: '{board: state.board}'}))).suggestions;
  assert.ok(complete.length);
  assert.ok(complete.every((line) => line.ended && line.moves.length === 15));
});

test('a drop and a named source are new kinds of move, a new cell is not', async () => {
  if (!ready()) return;
  const game = lineGame({view: '{board: state.board}', propose: `randomMove(state, id, ctx) {
    const cell = Math.floor(ctx.random() * 1000);
    if (state.n < 2) return {from: 1, to: cell, piece: null, promote: false};
    if (state.n < 4) return {from: -1, to: cell, piece: "CH", promote: false};
    return {from: "center", to: cell, piece: null, promote: false};
  }`});
  const lines = (await suggest(game)).suggestions;
  assert.ok(lines.length);
  for (const line of lines) {
    assert.ok(!line.moves[1].events.includes('new_action'), 'another square is not a new action');
    assert.ok(line.moves[2].events.includes('new_action'), JSON.stringify(line.moves[2]));
    assert.ok(line.moves[4].events.includes('new_action'), JSON.stringify(line.moves[4]));
  }
});

test('replay overlaps views with applies but makes every fresh call the machine would', async () => {
  const players = walkthroughPlayers(2);
  const launched: string[] = [];
  let active = 0, mostActive = 0;
  const call: WalkthroughCall = async (name, args, moveCount) => {
    launched.push(`${name}:${moveCount}:${JSON.stringify(args)}`);
    active += 1;
    mostActive = Math.max(mostActive, active);
    await new Promise((resolve) => setTimeout(resolve, name === 'viewFor' ? 25 : 2));
    active -= 1;
    if (name === 'newMatch') return {state: {n: 0}, turn: [players[0].id]};
    if (name === 'applyMove') {
      const n = (args[0] as any).n + 1;
      assert.equal(args[1], players[(n - 1) % 2].id, 'mover is turn[0]');
      assert.equal(moveCount, n - 1, 'move_count before the move');
      return {state: {n}, turn: n >= 3 ? null : [players[n % 2].id]};
    }
    assert.equal(args[1], players[0].id);
    assert.equal(moveCount, (args[0] as any).n, 'the view of the state it was given');
    return {seen: (args[0] as any).n};
  };
  const progress: number[] = [];
  const machine = await replayWalkthroughDraft(
    [{cell: 1}, {cell: 2}, {cell: 3}], players, call, (n) => progress.push(n));
  assert.deepEqual(progress, [1, 2, 3]);
  assert.deepEqual(launched.map((entry) => entry.split(':').slice(0, 2).join(':')),
    ['newMatch:0', 'viewFor:0', 'applyMove:0', 'viewFor:1', 'applyMove:1',
     'viewFor:2', 'applyMove:2', 'viewFor:3'],
    'each view launches as soon as its state exists, nothing skipped or batched');
  assert.ok(mostActive >= 2, 'views really run beside the applies after them');
  assert.equal(machine.current()!.index, 3);
  assert.equal(machine.current()!.status, 'over');
  assert.deepEqual(machine.current()!.view, {seen: 3});
  assert.deepEqual((await machine.back()).view, {seen: 2}, 'snapshots are the checked ones');

  // An engine error anywhere, and a move after the end, still refuse the
  // line — and no pending view is left rejecting unheard.
  const failing: WalkthroughCall = async (name, args) => {
    if (name === 'newMatch') return {state: {n: 0}, turn: [players[0].id]};
    if (name === 'viewFor') {
      await new Promise((resolve) => setTimeout(resolve, 10));
      throw new Error('view failed too');
    }
    throw new Error('engine refused the move');
  };
  await assert.rejects(replayWalkthroughDraft([{cell: 1}], players, failing),
    /engine refused the move/);
  const ended: WalkthroughCall = async (name) =>
    name === 'viewFor' ? {} : {state: {}, turn: null};
  await assert.rejects(replayWalkthroughDraft([{cell: 1}], players, ended),
    /after the game has ended/);
});
