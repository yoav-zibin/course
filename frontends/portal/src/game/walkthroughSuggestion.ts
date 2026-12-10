import {PRACTICE_PRELUDE} from './practicePrelude';
import {MAX_SOURCE} from './runtimeSource';
import {
  WalkthroughMachine, walkthroughPlayers,
  type WalkthroughCall, type WalkthroughPlayerInfo,
} from './walkthrough';
import type {Json} from './types';

/* Walkthrough drafts: a local, read-only generator that proposes legal,
 * eventful walkthrough lines by simulating a game's real engine on the
 * creator's device. Nothing here publishes anything; the server-side
 * replay gate (game_walkthrough.py) remains the authority when a finished
 * walkthrough is eventually submitted, and the preview's
 * WalkthroughMachine recomputes every position from the returned moves.
 *
 * One bounded program runs the whole batch inside the existing isolated
 * runtime (native QuickJS / opaque web worker) — never in the app's own
 * JavaScript, and never as hundreds of executeGame calls, each of which
 * would spin up a fresh iframe/worker on web. The batch returns only move
 * lists, event tags, and small metadata: no states, no views.
 *
 * Exact walkthrough conditions, matching the gate and the player:
 *   - the smallest allowed player count, all human, synthetic seats
 *     walkthrough-player-N / "Player N", active, picture_url '',
 *     max_loss 0, pot 0;
 *   - seed 0 reset before newMatch, every applyMove, and every viewFor,
 *     with the frozen clock at 0, so a chosen move is applied under
 *     exactly the conditions the gate will replay it under;
 *   - move_count is 0 for newMatch, the count before the move for
 *     applyMove (and for the randomMove/computerMove proposal), and the
 *     count after the applied moves for viewFor. That last one follows
 *     WalkthroughMachine, which is what the preview renders; the gate's
 *     view check passes its original context (move_count 0) and only
 *     verifies each view computes and satisfies the schema, so following
 *     the player is the closer match for what a learner will see;
 *   - each move is played by turn[0].
 * Only the seeds used to ask randomMove (or computerMove, when a game
 * defines no randomMove) for proposals vary between candidates.
 *
 * Scoring reads only seat 0's view, the move's shape, whose turn it is,
 * and whether the game ended. Hidden full-state changes cannot create an
 * event tag, because the full state is never diffed.
 *
 * One honest limit of batching: the gate re-evaluates the game code for
 * every call, while a batch shares one evaluation, so a game that keeps
 * mutable top-level state between calls could simulate differently from
 * a fresh replay. The platform code below is captured in a closure
 * before the game code runs and the seed, clock, Date, and Math.random
 * are reset before every call, but the preview replay and the gate stay
 * the authorities — a draft that does not replay simply fails there,
 * exactly like a hand-written one. */

export type WalkthroughSuggestionEvent =
  | 'score_change' | 'visible_gain' | 'visible_loss' | 'phase_change'
  | 'large_change' | 'new_action' | 'terminal' | 'quiet';

export interface SuggestedWalkthroughMove {
  move: Record<string, Json>;
  playerIndex: number;
  /* Most salient first (terminal, score, a new kind of move, phase, ...), so a template
   * blurb can key off events[0]. */
  events: WalkthroughSuggestionEvent[];
}

export interface WalkthroughSuggestion {
  moves: SuggestedWalkthroughMove[];
  ended: boolean;
  /* A basic opening draft: setup-heavy or barely visible, very short and
   * unfinished, or an ending seat 0 could not really see happen. A
   * scoreless opening whose board visibly changes every move (chess-like)
   * is not basic merely for having no score. The UI should say so rather
   * than pretending the line is a complete lesson. */
  basic: boolean;
  quality: number;
}

export interface WalkthroughSuggestionBatch {
  suggestions: WalkthroughSuggestion[];
  /* Candidates actually simulated in the batch that produced this result
   * (0 when the prefix itself could not be replayed). */
  candidatesTried: number;
  /* The candidate count of that batch: the smaller retry size after a
   * timeout, otherwise the requested (clamped) count. */
  batchCandidates: number;
  retried: boolean;
}

export interface WalkthroughSuggestionOptions {
  /* Moves to keep: replayed first under the exact gate conditions,
   * included in every returned line with their events recomputed, and
   * generation fills the suffix after them. */
  prefixMoves?: Record<string, Json>[];
  seedBase?: number;
  candidates?: number;
  maxMoves?: number;
}

/* Work is capped by counts, not by hoping a game is fast. The isolated
 * runtime also enforces its own 1.2s deadline on both platforms; a batch
 * that hits it is retried once, much smaller. Twelve candidates, not the
 * first cut's twenty-four: the representative smoke pass measured an
 * Azul-class 24-candidate batch at 80-90% of that deadline in QuickJS
 * (regeneration worse), 16 still at about 70%, and 12 at roughly half
 * with the same top draft — even the 6-candidate retry lost little
 * quality — so 12 keeps real headroom on a slower phone without giving
 * up the choice among lines. totalAppliedMoves counts the one prefix
 * replay plus every candidate's applied moves: with no prefix that is
 * exactly 12 candidates x 16 moves. */
export const WALKTHROUGH_SUGGESTION_CAPS = {
  candidates: 12,
  retryCandidates: 6,
  maxMoves: 16,
  targetMoves: 12,
  suggestions: 3,
  totalAppliedMoves: 192,
  resultBytes: 131072,
} as const;

const EVENTS: readonly WalkthroughSuggestionEvent[] = [
  'score_change', 'visible_loss', 'visible_gain', 'phase_change',
  'large_change', 'new_action', 'terminal', 'quiet',
];

/* ------------------------------------------------------------------ *
 * The platform-owned program that runs inside the isolated runtime.
 * It is evaluated after the practice prelude (whose seeded RNG, frozen
 * clock, schema validator, and estimateWinChance it captures) and
 * before the game code, and everything it needs lives in its closure,
 * so game code reassigning globals cannot reach in and rewrite the
 * generator. Untrusted output is still re-validated on the host below.
 * ------------------------------------------------------------------ */
const SUGGESTION_PROGRAM = String.raw`
const __wtSuggest = (() => {
  const jparse = JSON.parse;
  const jstringify = JSON.stringify;
  const seedRandom = __seedRandom;
  const random = __random;
  const frozenDate = Date;
  const schemaIsValid = __schemaIsValid;
  const estimateWinChance = __estimateWinChance;
  const schemas = __gameSchemas;
  const has = Object.prototype.hasOwnProperty;

  // A single rules call on the host may return at most this much JSON
  // (the executor's MAX_RESULT); a state or view past it could never
  // replay in the preview either, so the candidate is discarded.
  const MAX_CALL_JSON = 900000;
  const MAX_MOVE_JSON = 2048;
  const MAX_VIEW_LEAVES = 4000;

  function fail(message) { throw new Error(message); }
  function roundTrip(value, limit) {
    const text = jstringify(value === undefined ? null : value);
    if (text === undefined || text.length > limit) fail("value is not bounded JSON");
    return jparse(text);
  }
  function clone(value) { return jparse(jstringify(value)); }
  function utf8Bytes(text) {
    let bytes = 0;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      if (code < 0x80) bytes += 1;
      else if (code < 0x800) bytes += 2;
      else if (code >= 0xd800 && code <= 0xdbff) { bytes += 4; i++; }
      else bytes += 3;
    }
    return bytes;
  }
  // The native runtime's deadline interrupt is catchable JS; it must
  // escape the per-candidate error handling so the host sees a timeout
  // and retries smaller, instead of every candidate "failing" at once.
  function isInterrupt(error) {
    return /interrupted/.test(String((error && error.message) || error));
  }
  function checkSchema(name, value) {
    // The gate's engine validates every call's result; mirror it when the
    // package declares the schema, so a draft cannot carry a move, state,
    // or view the gate would reject on shape alone.
    if (schemas && typeof schemas === "object" && has.call(schemas, name) &&
        schemas[name] !== undefined &&
        !schemaIsValid(schemas[name], value, schemas[name], 0))
      fail("invalid " + name);
  }

  /* ---- reading seat 0's view, and only seat 0's view ---- */
  // Affordances and turn bookkeeping change on nearly every move without
  // the board changing; diffing them would call every move eventful.
  const NOISY = {};
  for (const key of ["legal", "legal_moves", "legalmoves", "legal_actions",
      "available_moves", "available_actions", "possible_moves", "valid_moves",
      "targets", "controls", "turn", "turns", "move_count", "movecount",
      "current_player", "currentplayer", "active_player", "player_turn",
      "turn_of_player_index", "turn_of_player_indices",
      // Affordance lists under other names (Tichu's options arrays of legal
      // moves manufactured a "large change" on every setup step), selection
      // and cursor bookkeeping, whose seat it is, ply counters, and the
      // last-move record a view keeps for highlighting. A last *trick* or
      // round summary is deliberately not here: its points are the lesson.
      "options", "option", "affordances", "selected", "selection",
      "highlights", "highlighted", "cursor", "cur", "seat", "plies", "ply",
      "last_move", "lastmove", "last_draft", "last_action", "last_played",
      "previous_move"])
    NOISY[key] = true;
  const META = {over: true, ended: true, finished: true, winner: true, winners: true};
  const SCORE_KEY = /(score|points?|coins?|money|gold|cash|chips?|victory|^vp$|health|lives|energy|mana|resources?|tokens?|bank|balance|total|stars?|gems?)/;
  const PHASE_KEY = /(phase|round|stage|status|period|era|season)/;

  function flatten(view) {
    const leaves = new Map();
    let nodes = 0;
    function visit(value, path, key, depth) {
      if (++nodes > MAX_VIEW_LEAVES || depth > 8) return;
      if (Array.isArray(value)) {
        for (let i = 0; i < value.length; i++) visit(value[i], path + "#" + i, key, depth + 1);
        return;
      }
      if (value !== null && typeof value === "object") {
        for (const name of Object.keys(value)) {
          const lower = name.toLowerCase();
          if (NOISY[lower]) continue;
          visit(value[name], path + "/" + name, lower, depth + 1);
        }
        return;
      }
      leaves.set(path, {value: value, key: key});
    }
    visit(view, "", "", 0);
    return leaves;
  }
  function isEmpty(value) {
    return value === null || value === "" || value === -1 || value === false;
  }
  /* What a learner can see change between two seat-0 views. Empty
   * sentinels are the common ones (null, "", -1, false). The first cut
   * tagged a loss whenever any leaf emptied and a gain whenever any
   * filled, which called nearly every ordinary move a capture: a piece,
   * tile, or card that relocates always vacates one path and fills
   * another, and the smoke pass caught "something leaves the board" on
   * opening moves and reserve drops alike. So gain and loss are now
   * netted and deliberately conservative: a move is a visible gain only
   * when leaves fill and none empty (a placement, a card appearing in
   * the trick), a visible loss only when leaves empty and none fill (a
   * capture with no reserve, a trick cleared), and a move that does
   * both is a rearrangement this code will not narrate as either. A
   * capture that also fills a reserve therefore goes untagged rather
   * than mislabelled — the creator or their agent can see it on the
   * board; a template must not guess. Plain counters are not occupancy
   * either: 0 becoming positive (plies, counts) is a change, not an
   * arrival. Score-like and phase-like fields get their own tags.
   *
   * A score change needs a number that actually moved: the same path
   * before and after with a different value, or a non-zero score-like
   * field appearing. A zero appearing (Hearts' lastTrick.points: 0 on a
   * trick worth nothing) is not points moving, a score field vanishing
   * is a reset, and a transient last/recent summary falling back to
   * zero (the next trick worth nothing) is a reset too — it only counts
   * when it lands on a non-zero number. A transient summary also never
   * overrules a standing score: Azul's last-round recap records gross
   * placement points before floor penalties, so its points appearing
   * over an unchanged scores field is not the score changing. The
   * summary only speaks when it is the only points record there is
   * (a last-trick summary with no standing score beside it). */
  function visibleDiff(before, after) {
    const flags = {};
    let change = 0, gains = 0, losses = 0;
    const paths = new Set();
    for (const path of before.keys()) paths.add(path);
    for (const path of after.keys()) paths.add(path);
    let standingScore = false;
    for (const path of paths) {
      const a = before.get(path), b = after.get(path);
      if (a && b && typeof a.value === "number" && typeof b.value === "number" &&
          SCORE_KEY.test(b.key) && !/(last|recent|previous)/i.test(path)) standingScore = true;
    }
    for (const path of paths) {
      const a = before.get(path);
      const b = after.get(path);
      if (a && b && a.value === b.value) continue;
      change++;
      const key = (b || a).key;
      if (SCORE_KEY.test(key) && ((a && typeof a.value === "number") || (b && typeof b.value === "number"))) {
        const transient = /(last|recent|previous)/i.test(path);
        if (transient && standingScore) continue;
        if (a && b && typeof a.value === "number" && typeof b.value === "number" &&
            a.value !== b.value && !(transient && b.value === 0)) flags.score_change = true;
        else if (!a && b && typeof b.value === "number" && b.value !== 0) flags.score_change = true;
        continue;
      }
      if (PHASE_KEY.test(key)) { flags.phase_change = true; continue; }
      if (META[key]) continue;
      if (!a) { if (!isEmpty(b.value)) gains++; continue; }
      if (!b) { if (!isEmpty(a.value)) losses++; continue; }
      if (isEmpty(a.value) && !isEmpty(b.value)) gains++;
      else if (!isEmpty(a.value) && isEmpty(b.value)) losses++;
      // An occupancy count is occupancy: tiles compressed into a pattern
      // line's count have arrived there, however many paths they vacated.
      else if (key === "count" && typeof a.value === "number" && typeof b.value === "number")
        b.value > a.value ? gains++ : losses++;
    }
    if (gains && !losses) flags.visible_gain = true;
    if (losses && !gains) flags.visible_loss = true;
    // A hand reindexing after a card is played churns a dozen leaves on an
    // ordinary move, and a drafting move rearranges eight or nine; the
    // moves that are genuinely big (a round tiling, a trick clearing, a
    // fresh deal) churn roughly twenty or more in the smoke set.
    if (change >= 18) flags.large_change = true;
    return {flags: flags, change: change};
  }

  /* What kind of move this is, without what it was played on. Keys alone
   * made a reserve drop and a board move, or a factory and a center
   * draft, the same shape, so "something new" could almost never fire.
   * The salient, low-cardinality parts join the keys: an action/call
   * word, a named source ("factory" vs "center") or a sentinel source
   * (from -1/null is a drop, not a square), which fields are null, and
   * boolean flags (a promotion). Card, cell, colour, and other played-on
   * values stay out, or every card would be a new kind of move. */
  function moveShape(move) {
    const parts = [Object.keys(move).sort().join(",")];
    for (const key of ["action", "type", "kind", "call", "mode"])
      if (typeof move[key] === "string") parts.push(key + "=" + move[key].slice(0, 32));
    for (const key of ["from", "source", "origin"]) {
      if (typeof move[key] === "string") parts.push(key + "=" + move[key].slice(0, 32));
      else if (move[key] === -1 || move[key] === null) parts.push(key + "=reserve");
    }
    for (const key of Object.keys(move).sort()) {
      if (move[key] === null) parts.push(key + "=null");
      else if (typeof move[key] === "boolean") parts.push(key + "=" + move[key]);
    }
    return parts.join(":");
  }

  function isPass(move) {
    if (!Object.keys(move).length) return true;
    if (move.pass === true || move.skip === true) return true;
    const action = [move.action, move.type, move.kind].find(v => typeof v === "string");
    return !!action && /^(pass|skip|none|noop|no_op|no-op|wait|end_turn|endturn)$/i.test(action);
  }
  // Salience for the template blurb: the ending, then points (a tiling
  // move that also turns the phase is about the points; the blurb says
  // both when both are present), then a genuinely new kind of move (the
  // first drop, the first center draft, the first pass), then the rest.
  const EVENT_ORDER = ["terminal", "score_change", "new_action", "phase_change",
    "visible_loss", "visible_gain", "large_change", "quiet"];

  /* Score one line (or one cut of a longer walk). Generic signals only:
   * this finds legal, eventful lines; it does not know a move "forms a
   * mill". Length is charged so it cannot lose to event bonuses, which
   * is what padded the smoke drafts to the cap: one move's positive
   * contribution is capped at 18 (high enough that a tiling move that
   * scores still beats one that only turns the phase), an unfinished
   * move past the target costs 22, and a cut that lands on a scoring
   * boundary earns 14, a phase boundary 8 — so ordinary padding never
   * pays, one extra move to reach a real boundary can, and stopping at
   * the boundary beats playing past it.
   * An ending is charged gently past the target instead: a complete
   * 15-move game is a better lesson than its own first 12 moves. */
  function scoreLine(entries, ended, config) {
    const length = entries.length;
    let low = 8, high = config.targetMoves;
    if (config.prefixLength >= high) { low = config.prefixLength + 2; high = config.prefixLength + 4; }
    low = Math.min(low, config.maxMoves);
    high = Math.max(Math.min(high, config.maxMoves), low);
    let quality = length < low ? 18 - (low - length) * 4
      : length > high ? 18 - (length - high) * (ended ? 5 : 22) : 18;
    // A complete short game still beats cutting it short at a boundary;
    // only an almost-immediate ending is charged.
    if (ended) quality += length >= 5 ? 18 : length >= 3 ? 8 : -12 + length * 2;
    const last = entries[length - 1];
    if (last && !ended) {
      if (last.events.includes("score_change")) quality += 14;
      else if (last.events.includes("phase_change")) quality += 8;
      else if (last.events.includes("large_change")) quality += 4;
    }
    const shapes = new Set();
    const movers = {};
    const seenMoves = {};
    let quietRun = 0;
    for (const entry of entries) {
      shapes.add(entry.shape);
      movers[entry.playerIndex] = (movers[entry.playerIndex] || 0) + 1;
      // The exact same move JSON again — including another seat making
      // the identical call, which is how a line gets three Grand Tichus.
      // Charged hard, not banned: some games really do repeat a move,
      // and randomMove stays the proposer (computerMove can be slow,
      // deterministic to the point of identical candidates, or absent).
      // Escalating, because the second identical call is a coincidence
      // and the third is a table nobody would sit at.
      const repeated = seenMoves[entry.moveJson] || 0;
      if (repeated) quality -= repeated === 1 ? 10 : 25;
      seenMoves[entry.moveJson] = repeated + 1;
      if (entry.pass) quality -= 8;
      let bonus = Math.min(entry.change, 8) * 0.5;
      for (const event of entry.events) {
        if (event === "score_change") bonus += 6;
        else if (event === "phase_change") bonus += 8;
        else if (event === "visible_loss") bonus += 5;
        else if (event === "visible_gain") bonus += 3;
        else if (event === "large_change") bonus += 4;
        else if (event === "new_action") bonus += 5;
      }
      quality += Math.min(bonus, 18);
      if (entry.change === 0) {
        quality -= 4;
        if (++quietRun >= 3) quality -= 4;
      } else if (entry.quiet) {
        // One leaf is a placement as often as a call, so barely-visible
        // moves are charged lightly and never as a run; invisible ones are.
        quality -= 1;
        quietRun = 0;
      } else quietRun = 0;
    }
    quality += Math.min(shapes.size, 5) * 4;
    if (length >= 6 && shapes.size === 1) quality -= 6;
    if (config.players.length > 1) {
      const counts = Object.values(movers);
      if (counts.length > 1)
        quality += 8 + Math.min.apply(null, counts) / Math.max.apply(null, counts) * 4;
      else quality -= 8;
    }
    return Math.round(quality * 100) / 100;
  }
  /* Honest labelling, recalibrated on the smoke set. The first cut called
   * visible_loss and large_change "strong", and because both fired on
   * ordinary setup churn, nothing real was ever basic — not even a Tichu
   * line that never played a card. What actually separates setup from a
   * lesson is how much of the line seat 0 can barely see (calls, unseen
   * passes, counters: at most one leaf changed) and whether points ever
   * moved. A chess-like opening has no score either, but its board
   * visibly changes on every move, so it stays standard; a drafting or
   * trick-taking line that reaches points stays standard however quiet
   * its opening; a complete game is basic only when seat 0 could not
   * see it happen. */
  function isBasic(entries, ended) {
    const length = entries.length;
    if (!ended && length < 6) return true;
    let invisible = 0, barely = 0, phases = 0, scored = false;
    for (const entry of entries) {
      if (entry.change === 0) invisible++;
      if (entry.quiet) barely++;
      if (entry.events.includes("phase_change")) phases++;
      if (entry.events.includes("score_change")) scored = true;
    }
    if (ended) return invisible >= Math.ceil(length * 0.5);
    if (scored) return false;
    return barely >= Math.ceil(length * 0.3) ||
      invisible >= Math.ceil(length * 0.25) ||
      (phases >= 2 && barely >= Math.ceil(length * 0.15));
  }

  return function suggest(gameRef, configJson) {
    const config = jparse(configJson);
    const players = config.players;
    const empty = tried => jstringify({suggestions: [], candidatesTried: tried, appliedMoves: 0});
    if (!gameRef || typeof gameRef.newMatch !== "function" ||
        typeof gameRef.applyMove !== "function" || typeof gameRef.viewFor !== "function")
      return empty(0);
    const propose = typeof gameRef.randomMove === "function" ? gameRef.randomMove
      : typeof gameRef.computerMove === "function" ? gameRef.computerMove : null;
    if (!propose) return empty(0);

    let applied = 0;
    function call(fn, args, moveCount, seed) {
      seedRandom(seed);
      __frozenMillis = 0;
      Date = frozenDate;
      Math.random = random;
      const ctx = {players: clone(players), pot: 0, move_count: moveCount};
      ctx.random = random;
      ctx.estimateWinChance = function (state, playerId, turn) {
        return estimateWinChance(ctx, state, playerId, turn);
      };
      return fn.apply(gameRef, args.concat([ctx]));
    }
    function checkedTurn(turn) {
      if (turn === null || turn === undefined) return null;
      if (!Array.isArray(turn) || turn.some(id => typeof id !== "string")) fail("invalid turn");
      if (turn.length && !players.some(player => player.id === turn[0])) fail("unknown mover");
      return turn.length ? turn : null;
    }
    function viewLeaves(state, moveCount) {
      const view = roundTrip(call(gameRef.viewFor, [clone(state), players[0].id], moveCount, 0), MAX_CALL_JSON);
      checkSchema("view", view);
      return flatten(view);
    }
    // Apply one move under the exact gate conditions and describe what
    // seat 0 saw change. Inputs are cloned per call, as they are when the
    // gate and the preview cross the JSON boundary, so a game mutating
    // its arguments cannot rewrite the line being built.
    function play(position, move, seenShapes) {
      if (applied >= config.totalAppliedMoves) fail("work cap");
      const mover = position.turn[0];
      const moveCount = position.entries.length;
      const cleanMove = roundTrip(move, MAX_MOVE_JSON);
      if (!cleanMove || typeof cleanMove !== "object" || Array.isArray(cleanMove)) fail("move is not an object");
      checkSchema("move", cleanMove);
      const result = roundTrip(
        call(gameRef.applyMove, [clone(position.state), mover, clone(cleanMove)], moveCount, 0),
        MAX_CALL_JSON);
      applied++;
      if (!result || typeof result !== "object" || !("state" in result)) fail("applyMove returned no state");
      checkSchema("state", result.state);
      const turn = checkedTurn(result.turn);
      const leaves = viewLeaves(result.state, moveCount + 1);
      const diff = visibleDiff(position.leaves, leaves);
      const flags = diff.flags;
      const shape = moveShape(cleanMove);
      if (moveCount > 0 && !seenShapes.has(shape)) flags.new_action = true;
      seenShapes.add(shape);
      if (!turn) flags.terminal = true;
      const visible = ["score_change", "phase_change", "visible_loss", "visible_gain", "large_change"]
        .some(event => flags[event]);
      if (!visible && !flags.terminal && !flags.new_action) flags.quiet = true;
      return {
        state: result.state,
        turn: turn,
        leaves: leaves,
        entries: position.entries.concat([{
          move: cleanMove,
          moveJson: jstringify(cleanMove),
          playerIndex: players.findIndex(player => player.id === mover),
          events: EVENT_ORDER.filter(event => flags[event]),
          change: diff.change,
          shape: shape,
          pass: isPass(cleanMove) || diff.change === 0,
          // Barely visible to seat 0 (a call, an unseen pass, a counter),
          // which is what scoring and the basic label charge for. The
          // "quiet" event tag above is wider: any move no template can
          // honestly say more about than "watch what changes".
          quiet: diff.change <= 1 && !flags.terminal,
        }]),
      };
    }

    /* The shared opening: one newMatch and one prefix replay, cloned
     * into every candidate. A prefix that is invalid or already terminal
     * yields no suggestions, gracefully. */
    let opening;
    const openingShapes = new Set();
    try {
      const result = roundTrip(call(gameRef.newMatch, [], 0, 0), MAX_CALL_JSON);
      if (!result || typeof result !== "object" || !("state" in result)) return empty(0);
      checkSchema("state", result.state);
      opening = {state: result.state, turn: checkedTurn(result.turn),
        leaves: viewLeaves(result.state, 0), entries: []};
      for (const move of config.prefixMoves) {
        if (!opening.turn) return empty(0);
        opening = play(opening, move, openingShapes);
      }
      if (!opening.turn) return empty(0);
    } catch (error) {
      if (isInterrupt(error)) throw error;
      return empty(0);
    }

    function proposalSeed(candidate, moveCount) {
      let seed = (config.seedBase ^ Math.imul(candidate + 1, 0x9E3779B1) ^
        Math.imul(moveCount + 1, 0x85EBCA6B)) >>> 0;
      seed = Math.imul(seed ^ (seed >>> 15), 0x2C1B3C6D) >>> 0;
      return (seed ^ (seed >>> 12)) >>> 0;
    }

    const lines = [];
    let tried = 0;
    for (let candidate = 0; candidate < config.candidates; candidate++) {
      if (applied >= config.totalAppliedMoves) break;
      tried++;
      let position = {state: clone(opening.state), turn: opening.turn.slice(),
        leaves: opening.leaves, entries: opening.entries.slice()};
      const seenShapes = new Set(openingShapes);
      try {
        while (position.turn && position.entries.length < config.maxMoves) {
          const moveCount = position.entries.length;
          const move = call(propose, [clone(position.state), position.turn[0]],
            moveCount, proposalSeed(candidate, moveCount));
          position = play(position, move, seenShapes);
        }
      } catch (error) {
        if (isInterrupt(error)) throw error;
        continue; // an engine error discards this candidate, not the batch
      }
      const full = position.entries;
      const endedFull = !position.turn;
      if (full.length < 2 || full.length <= config.prefixLength) continue;
      // Keep the best cut of the walk: an ending near the target beats a
      // line padded to the cap, and a long quiet tail can be left off.
      const shortest = Math.min(full.length, Math.max(config.prefixLength + 1,
        endedFull ? 2 : Math.min(3, config.maxMoves)));
      let best = null;
      for (let length = shortest; length <= full.length; length++) {
        const entries = full.slice(0, length);
        const ended = endedFull && length === full.length;
        const quality = scoreLine(entries, ended, config);
        if (!best || quality > best.quality)
          best = {entries: entries, ended: ended, quality: quality};
      }
      if (best) lines.push(best);
    }

    /* Up to three distinct drafts, best first, with a diversity charge so
     * "try another draft" does not offer the same line with one move
     * changed when a genuinely different line is nearly as good.
     * Signature tie-breaks keep the choice deterministic. */
    const signature = line => line.entries.map(entry => entry.moveJson).join("\n");
    const distinct = [];
    const seen = new Set();
    for (const line of lines) {
      const key = signature(line);
      if (!seen.has(key)) { seen.add(key); distinct.push(line); }
    }
    const similarity = (a, b) => {
      let same = 0;
      for (let i = 0; i < Math.min(a.entries.length, b.entries.length); i++)
        if (a.entries[i].moveJson === b.entries[i].moveJson) same++;
      return same / Math.max(a.entries.length, b.entries.length);
    };
    const chosen = [];
    while (chosen.length < config.suggestions && distinct.length) {
      let bestIndex = 0, bestValue = -Infinity;
      distinct.forEach((line, index) => {
        const penalty = chosen.reduce((sum, other) => sum + 15 * similarity(line, other), 0);
        const value = line.quality - penalty;
        if (value > bestValue ||
            (value === bestValue && signature(line) < signature(distinct[bestIndex]))) {
          bestValue = value; bestIndex = index;
        }
      });
      chosen.push(distinct.splice(bestIndex, 1)[0]);
    }

    const result = {
      suggestions: chosen.map(line => ({
        moves: line.entries.map(entry => ({
          move: entry.move, playerIndex: entry.playerIndex, events: entry.events,
        })),
        ended: line.ended,
        basic: isBasic(line.entries, line.ended),
        quality: line.quality,
      })),
      candidatesTried: tried,
      appliedMoves: applied,
    };
    let text = jstringify(result);
    while (utf8Bytes(text) > config.resultBytes && result.suggestions.length) {
      result.suggestions.pop();
      text = jstringify(result);
    }
    return text;
  };
})();
`;

interface SuggestionConfig {
  players: {id: string; kind: 'human'; active: true; display_name: string; picture_url: string; max_loss: 0}[];
  prefixMoves: Record<string, Json>[];
  prefixLength: number;
  seedBase: number;
  candidates: number;
  maxMoves: number;
  targetMoves: number;
  suggestions: number;
  totalAppliedMoves: number;
  resultBytes: number;
}

function encoded(value: unknown): string {
  const text = JSON.stringify(value);
  if (text === undefined || text.length > MAX_SOURCE) throw new Error('Game input exceeds its size limit');
  return text;
}

/** The one isolated-runtime program for a batch, in rulesSource's shape:
 * schemas, the practice prelude, the platform generator captured in a
 * closure, the game's own code, then the call. Exported for tests; the
 * source is only ever executed by the isolated runtime. */
export function walkthroughSuggestionSource(
  game: {server_code: string; game_schemas?: unknown}, config: SuggestionConfig): string {
  if (game.server_code.length > 700_000) throw new Error('Rules source exceeds its size limit');
  return `const __gameSchemas=${encoded(game.game_schemas || {})};\n${PRACTICE_PRELUDE}\n${SUGGESTION_PROGRAM}\n${game.server_code}\n;__wtSuggest(typeof game !== "undefined" ? game : null, ${encoded(JSON.stringify(config))})`;
}

/* ------------------------------------------------------------------ *
 * Host-side validation. The sandbox output is untrusted — game code
 * shares that runtime — so nothing reaches the UI unless it is bounded
 * plain JSON in exactly the contract's shape. The preview replay and
 * the publication gate remain the authorities on legality.
 * ------------------------------------------------------------------ */

const MAX_MOVE_DEPTH = 8;
const MAX_MOVE_NODES = 256;
const MAX_MOVE_KEY = 128;
const MAX_MOVE_STRING = 1024;
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizedJson(value: unknown, depth: number, budget: {nodes: number}): Json | undefined {
  if (++budget.nodes > MAX_MOVE_NODES || depth > MAX_MOVE_DEPTH) return undefined;
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string') return value.length <= MAX_MOVE_STRING ? value : undefined;
  if (Array.isArray(value)) {
    const out: Json[] = [];
    for (const item of value) {
      const clean = sanitizedJson(item, depth + 1, budget);
      if (clean === undefined) return undefined;
      out.push(clean);
    }
    return out;
  }
  if (typeof value === 'object') {
    const out: Record<string, Json> = {};
    for (const [key, item] of Object.entries(value)) {
      if (!key || key.length > MAX_MOVE_KEY || DANGEROUS_KEYS.has(key)) return undefined;
      const clean = sanitizedJson(item, depth + 1, budget);
      if (clean === undefined) return undefined;
      out[key] = clean;
    }
    return out;
  }
  return undefined;
}

/** A move the UI and the export may carry: a bounded plain JSON object,
 * rebuilt key by key, or null. */
export function sanitizedWalkthroughMove(value: unknown): Record<string, Json> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const clean = sanitizedJson(value, 0, {nodes: 0});
  return clean && typeof clean === 'object' && !Array.isArray(clean) ? clean : null;
}

function canonical(value: Json): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}

export function utf8ByteLength(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) { bytes += 4; i++; }
    else bytes += 3;
  }
  return bytes;
}

/** Validate one sandbox batch result against the caps and the request it
 * answers. Anything malformed is dropped, never repaired into a claim:
 * suggestions must keep the exact requested prefix, stay within the move
 * cap, carry only known event tags and real seats, put 'terminal' only
 * on the last move of an ended line, and be distinct. */
export function sanitizeWalkthroughSuggestionBatch(
  raw: unknown,
  limits: {playerCount: number; maxMoves: number; batchCandidates: number; prefixMoves: Record<string, Json>[]},
): {suggestions: WalkthroughSuggestion[]; candidatesTried: number} {
  const empty = {suggestions: [], candidatesTried: 0};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return empty;
  const record = raw as Record<string, unknown>;
  const tried = Number.isInteger(record.candidatesTried)
    ? Math.min(Math.max(record.candidatesTried as number, 0), limits.batchCandidates) : 0;
  if (!Array.isArray(record.suggestions)) return {suggestions: [], candidatesTried: tried};
  const prefixKeys = limits.prefixMoves.map((move) => canonical(move));
  const suggestions: WalkthroughSuggestion[] = [];
  const seen = new Set<string>();
  for (const item of record.suggestions.slice(0, WALKTHROUGH_SUGGESTION_CAPS.suggestions * 4)) {
    if (suggestions.length >= WALKTHROUGH_SUGGESTION_CAPS.suggestions) break;
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const candidate = item as Record<string, unknown>;
    if (!Array.isArray(candidate.moves) || !candidate.moves.length ||
        candidate.moves.length > limits.maxMoves ||
        typeof candidate.ended !== 'boolean' || typeof candidate.basic !== 'boolean' ||
        typeof candidate.quality !== 'number' || !Number.isFinite(candidate.quality)) continue;
    const moves: SuggestedWalkthroughMove[] = [];
    let valid = true;
    for (const entry of candidate.moves) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) { valid = false; break; }
      const row = entry as Record<string, unknown>;
      const move = sanitizedWalkthroughMove(row.move);
      if (!move || !Number.isInteger(row.playerIndex) ||
          (row.playerIndex as number) < 0 || (row.playerIndex as number) >= limits.playerCount ||
          !Array.isArray(row.events) || !row.events.length || row.events.length > EVENTS.length ||
          row.events.some((event) => !EVENTS.includes(event as WalkthroughSuggestionEvent))) {
        valid = false; break;
      }
      moves.push({
        move,
        playerIndex: row.playerIndex as number,
        events: [...new Set(row.events as WalkthroughSuggestionEvent[])],
      });
    }
    if (!valid || moves.length <= prefixKeys.length) continue;
    if (prefixKeys.some((key, index) => canonical(moves[index].move) !== key)) continue;
    const terminalAt = moves.findIndex((move) => move.events.includes('terminal'));
    if (candidate.ended !== (terminalAt === moves.length - 1)) continue;
    if (terminalAt >= 0 && terminalAt !== moves.length - 1) continue;
    const key = moves.map((move) => canonical(move.move)).join('\n');
    if (seen.has(key)) continue;
    seen.add(key);
    suggestions.push({
      moves,
      ended: candidate.ended,
      basic: candidate.basic,
      quality: Math.min(Math.max(candidate.quality, -1000), 1000),
    });
  }
  return {suggestions, candidatesTried: tried};
}

/* ------------------------------------------------------------------ *
 * The batch driver: clamp the request, run one isolated invocation,
 * retry once much smaller on a timeout, and turn every ordinary failure
 * into "no automatic draft" rather than a raw engine error.
 * ------------------------------------------------------------------ */

export type WalkthroughSuggestionEvaluator = (source: string) => Promise<string>;

function clampInt(value: number | undefined, fallback: number, low: number, high: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(Math.max(Math.round(value), low), high);
}

function isTimeout(error: unknown): boolean {
  // Web: "Game execution exceeded its time limit". Native QuickJS: the
  // deadline interrupt ("interrupted") or "Game exceeded its time or
  // memory limit" when the exception itself cannot be rendered.
  return /time limit|time or memory|interrupted|timed out|timeout/i
    .test(error instanceof Error ? error.message : String(error));
}

/** suggestWalkthroughs with the isolated-runtime evaluator injected, so
 * tests can drive the real native runtime binary (and timeout handling)
 * without the app. Production code calls suggestWalkthroughs. */
export async function suggestWalkthroughsUsing(
  evaluate: WalkthroughSuggestionEvaluator,
  game: {server_code: string; game_schemas?: unknown; allowed_player_counts: number[]},
  options: WalkthroughSuggestionOptions = {},
): Promise<WalkthroughSuggestionBatch> {
  const caps = WALKTHROUGH_SUGGESTION_CAPS;
  const batchCandidates = clampInt(options.candidates, caps.candidates, 1, caps.candidates);
  const unavailable = (batch: number, retried: boolean): WalkthroughSuggestionBatch =>
    ({suggestions: [], candidatesTried: 0, batchCandidates: batch, retried});
  const counts = (Array.isArray(game?.allowed_player_counts) ? game.allowed_player_counts : [])
    .filter((count) => Number.isInteger(count) && count >= 1 && count <= 16);
  if (!game || typeof game.server_code !== 'string' || !game.server_code || !counts.length)
    return unavailable(batchCandidates, false);
  const playerCount = Math.min(...counts);
  const maxMoves = clampInt(options.maxMoves, caps.maxMoves, 1, caps.maxMoves);
  const prefixMoves: Record<string, Json>[] = [];
  for (const move of options.prefixMoves ?? []) {
    const clean = sanitizedWalkthroughMove(move);
    if (!clean) return unavailable(batchCandidates, false);
    prefixMoves.push(clean);
  }
  if (prefixMoves.length >= maxMoves) return unavailable(batchCandidates, false);
  const players = walkthroughPlayers(playerCount).map((player) => ({
    id: player.id, kind: player.kind, active: true as const,
    display_name: player.name, picture_url: '', max_loss: 0 as const,
  }));
  const seedBase = typeof options.seedBase === 'number' && Number.isFinite(options.seedBase)
    ? Math.round(options.seedBase) >>> 0 : 0;

  const runBatch = async (candidates: number) => {
    const source = walkthroughSuggestionSource(game, {
      players, prefixMoves, prefixLength: prefixMoves.length, seedBase,
      candidates, maxMoves, targetMoves: caps.targetMoves,
      suggestions: caps.suggestions, totalAppliedMoves: caps.totalAppliedMoves,
      resultBytes: caps.resultBytes,
    });
    const text = await evaluate(source);
    if (typeof text !== 'string' || utf8ByteLength(text) > caps.resultBytes)
      return {suggestions: [], candidatesTried: 0};
    return sanitizeWalkthroughSuggestionBatch(JSON.parse(text),
      {playerCount, maxMoves, batchCandidates: candidates, prefixMoves});
  };

  try {
    const result = await runBatch(batchCandidates);
    return {...result, batchCandidates, retried: false};
  } catch (error) {
    if (!isTimeout(error)) return unavailable(batchCandidates, false);
  }
  const retryCandidates = Math.max(1, Math.min(caps.retryCandidates, Math.floor(batchCandidates / 2)));
  try {
    const result = await runBatch(retryCandidates);
    return {...result, batchCandidates: retryCandidates, retried: true};
  } catch {
    return unavailable(retryCandidates, true);
  }
}

export async function suggestWalkthroughs(
  game: {server_code: string; game_schemas?: unknown; allowed_player_counts: number[]},
  options: WalkthroughSuggestionOptions = {},
): Promise<WalkthroughSuggestionBatch> {
  // Loaded lazily, as the core loads the rules runtime, so this module
  // stays importable (and testable) without the native executor.
  const {executeIsolatedSource} = await import('./runtime');
  return suggestWalkthroughsUsing(executeIsolatedSource, game, options);
}

/* ------------------------------------------------------------------ *
 * Replay-checking a draft before it is shown, without weakening it.
 *
 * The browser pass measured the sequential check at roughly 3-4.5s per
 * new line on web: 2 + 2 x moves fresh iframe+worker calls at 86-128ms
 * each, almost all startup. A single batched replay invocation would be
 * faster still, but it would share one evaluation of the game code
 * across every call — and the server gate re-evaluates the code for
 * every call, so a game keeping mutable top-level state between calls
 * could pass a batched check and fail the gate (or the reverse). That
 * is exactly the freshness the shown-draft guarantee rests on, so it
 * stays: every call below is the same fresh isolated call, with the
 * same arguments and move_count, that WalkthroughMachine would make.
 *
 * What changes is only overlap. A position's viewFor never feeds the
 * next applyMove — the state does — so each view is launched as soon as
 * its state exists and runs beside the applies that follow it (about
 * two isolated runtimes at once; the web executor tokens each frame,
 * and the native runtime builds a fresh QuickJS runtime per call). The
 * recorded results are then handed to the real WalkthroughMachine,
 * which re-asks for every call in its own order, is refused anything
 * that was not recorded for exactly those arguments, and is stepped to
 * the end — so the machine on screen is the checked machine, snapshots
 * and all, and a line the machine would reject (a move after the end,
 * an engine error anywhere) still never shows. */

export async function replayWalkthroughDraft(
  moves: Record<string, Json>[],
  players: WalkthroughPlayerInfo[],
  call: WalkthroughCall,
  onProgress?: (move: number, total: number) => void,
): Promise<WalkthroughMachine> {
  const recorded = new Map<string, {args: string; value: unknown}>();
  const keyOf = (name: string, moveCount: number) => `${name}:${moveCount}`;
  const record = (name: string, args: unknown[], moveCount: number, value: unknown) =>
    recorded.set(keyOf(name, moveCount), {args: JSON.stringify(args), value});
  const views: Promise<void>[] = [];
  const launchView = (state: unknown, moveCount: number) => {
    const args = [state, players[0].id];
    views.push(call('viewFor', args, moveCount)
      .then((view) => { record('viewFor', args, moveCount, view); }));
  };
  try {
    const opening = await call('newMatch', [], 0);
    record('newMatch', [], 0, opening);
    let state = opening.state;
    let turn: string[] | null = opening.turn ?? null;
    launchView(state, 0);
    for (let index = 0; index < moves.length; index += 1) {
      if (!turn || !turn.length)
        throw new Error(`Walkthrough draft plays move ${index + 1} after the game has ended`);
      onProgress?.(index + 1, moves.length);
      const args = [state, turn[0], moves[index]];
      const result = await call('applyMove', args, index);
      record('applyMove', args, index, result);
      state = result.state;
      turn = result.turn ?? null;
      launchView(state, index + 1);
    }
    await Promise.all(views);
  } catch (error) {
    /* No view is left rejecting unheard behind a failed apply. */
    await Promise.allSettled(views);
    throw error;
  }
  const machine = new WalkthroughMachine(
    [{text: ' ', move: null}, ...moves.map((move) => ({text: ' ', move}))],
    players,
    async (name, args, moveCount) => {
      const entry = recorded.get(keyOf(name, moveCount));
      if (!entry || entry.args !== JSON.stringify(args))
        throw new Error('Walkthrough draft replay was asked for a call it never checked');
      return entry.value;
    });
  let current = await machine.start();
  while (!current.isLast) current = await machine.next();
  return machine;
}

/* ------------------------------------------------------------------ *
 * Export: exactly the published walkthrough shape, checked against the
 * server schema's limits (1-50 steps, blurbs of 1-2000 characters, each
 * move a JSON object or null) before anything is copied.
 * ------------------------------------------------------------------ */

export interface WalkthroughDraftStep {
  text: string;
  move?: Record<string, Json> | null;
}

export type WalkthroughDraftProblem =
  | 'no_steps' | 'too_many_steps' | 'empty_text' | 'text_too_long' | 'bad_move';

export const WALKTHROUGH_DRAFT_LIMITS = {steps: 50, textCharacters: 2000} as const;

export function validateWalkthroughDraft(steps: WalkthroughDraftStep[]): WalkthroughDraftProblem[] {
  if (!Array.isArray(steps) || !steps.length) return ['no_steps'];
  const problems = new Set<WalkthroughDraftProblem>();
  if (steps.length > WALKTHROUGH_DRAFT_LIMITS.steps) problems.add('too_many_steps');
  for (const step of steps) {
    if (!step || typeof step.text !== 'string' || !step.text.trim()) problems.add('empty_text');
    // Code points, as the server counts them, not UTF-16 units.
    else if (Array.from(step.text).length > WALKTHROUGH_DRAFT_LIMITS.textCharacters)
      problems.add('text_too_long');
    if (step && step.move !== undefined && step.move !== null && !sanitizedWalkthroughMove(step.move))
      problems.add('bad_move');
  }
  return (['no_steps', 'too_many_steps', 'empty_text', 'text_too_long', 'bad_move'] as WalkthroughDraftProblem[])
    .filter((problem) => problems.has(problem));
}

export function walkthroughDraftJson(steps: WalkthroughDraftStep[]): string {
  return JSON.stringify({
    steps: steps.map((step) => ({text: step.text, move: step.move ?? null})),
  }, null, 2);
}
