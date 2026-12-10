const CATEGORIES = ["ones","twos","threes","fours","fives","sixes","three_of_a_kind","four_of_a_kind","full_house","small_straight","large_straight","yahtzee","chance"];
const UPPER = ["ones","twos","threes","fours","fives","sixes"];
function validHolds(holds) {
  return Array.isArray(holds) && holds.length === 5 && holds.every(h => typeof h === "boolean");
}
function emptyScores() { return CATEGORIES.map(() => null); }
function countsOf(dice) { const n = [0,0,0,0,0,0,0]; for (const d of dice) { if (d >= 1 && d <= 6) n[d]++; } return n; }
function sumAll(dice) { let t = 0; for (const d of dice) t += d; return t; }
function scoreFor(category, dice) {
  const n = countsOf(dice);
  switch (category) {
    case "ones": return n[1];
    case "twos": return n[2] * 2;
    case "threes": return n[3] * 3;
    case "fours": return n[4] * 4;
    case "fives": return n[5] * 5;
    case "sixes": return n[6] * 6;
    case "three_of_a_kind": return n.some((c) => c >= 3) ? sumAll(dice) : 0;
    case "four_of_a_kind": return n.some((c) => c >= 4) ? sumAll(dice) : 0;
    case "full_house": return (n.includes(3) && n.includes(2)) ? 25 : 0;
    case "small_straight": {
      const set = new Set(dice);
      return [[1,2,3,4],[2,3,4,5],[3,4,5,6]].some((s) => s.every((v) => set.has(v))) ? 30 : 0;
    }
    case "large_straight": {
      const set = new Set(dice);
      return ([1,2,3,4,5].every((v) => set.has(v)) || [2,3,4,5,6].every((v) => set.has(v))) ? 40 : 0;
    }
    case "yahtzee": return n.some((c) => c === 5) ? 50 : 0;
    case "chance": return sumAll(dice);
  }
  return 0;
}
function upperBonus(scores) {
  let up = 0; for (let i = 0; i < UPPER.length; i++) up += scores[i] || 0;
  return up >= 63 ? 35 : 0;
}
function totalScore(scores) {
  let t = upperBonus(scores);
  for (const v of scores) t += v || 0;
  return t;
}
function sheetComplete(sheet) { return sheet.every((v) => v !== null); }
function settle(ctx, scores) {
  const totals = ctx.players.map((p, i) => totalScore(scores[i]));
  const best = Math.max(...totals);
  const humanWinners = ctx.players.filter((p, i) => totals[i] === best && p.kind === "human");
  const recipients = (humanWinners.length ? humanWinners : ctx.players.filter((p) => p.kind === "human")).map((p) => p.id);
  const out = {};
  if (!recipients.length) return out;
  const share = Math.floor(ctx.pot / recipients.length);
  let extra = ctx.pot - share * recipients.length;
  for (const id of recipients) { out[id] = share + (extra > 0 ? 1 : 0); if (extra > 0) extra--; }
  return out;
}
function bestCategory(sheet, dice) {
  let best = null;
  for (let i = 0; i < CATEGORIES.length; i++) {
    if (sheet[i] !== null) continue;
    const value = scoreFor(CATEGORIES[i], dice);
    if (!best || value > best.value) best = { category: CATEGORIES[i], value };
  }
  return best;
}
const game = {
  newMatch(ctx) {
    return {
      state: { dice: [0,0,0,0,0], holds: [false,false,false,false,false], rolls_left: 3, phase: "roll", round: 1, current_player_index: 0, scores: ctx.players.map(() => emptyScores()) },
      turn: [ctx.players[0].id],
    };
  },
  applyMove(state, playerId, move, ctx) {
    if (ctx.players[state.current_player_index].id !== playerId || state.scores.every(sheetComplete) ||
        !move || typeof move !== "object" || typeof move.action !== "string") {
      throw new InvalidMove("Unknown action");
    }
    if (move.action === "roll") {
      if (state.rolls_left <= 0) throw new InvalidMove("No rolls left");
      const holds = move.dice === undefined ? state.holds : move.dice;
      if (move.dice !== undefined && state.phase !== "decide") throw new InvalidMove("Roll first");
      if (!validHolds(holds)) throw new InvalidMove("Pick the dice to hold");
      if (holds.every(Boolean)) throw new InvalidMove("Release a die before rolling");
      const dice = state.dice.slice();
      for (let i = 0; i < 5; i++) {
        if (state.phase === "decide" && holds[i]) continue;
        dice[i] = 1 + Math.floor(ctx.random() * 6);
      }
      return { state: { ...state, dice, holds, rolls_left: state.rolls_left - 1, phase: "decide" }, turn: [playerId] };
    }
    if (move.action === "hold") {
      if (state.phase !== "decide") throw new InvalidMove("Roll first");
      if (state.rolls_left <= 0) throw new InvalidMove("No rolls left");
      if (!validHolds(move.dice)) {
        throw new InvalidMove("Pick the dice to hold");
      }
      return { state: { ...state, holds: move.dice.slice() }, turn: [playerId] };
    }
    if (move.action === "score") {
      if (state.phase !== "decide") throw new InvalidMove("Roll first");
      if (!CATEGORIES.includes(move.category)) throw new InvalidMove("Unknown category");
      const idx = state.current_player_index;
      const catIdx = CATEGORIES.indexOf(move.category);
      if (state.scores[idx][catIdx] !== null) throw new InvalidMove("Category already scored");
      const points = scoreFor(move.category, state.dice);
      const last_score = { player: idx, category: move.category, points };
      const scores = state.scores.map((sheet, i) => {
        if (i !== idx) return sheet;
        const copy = sheet.slice();
        copy[catIdx] = points;
        return copy;
      });
      if (scores.every(sheetComplete)) {
        return { state: { ...state, scores, last_score }, turn: null, payouts: settle(ctx, scores) };
      }
      const next = (idx + 1) % ctx.players.length;
      const round = next === 0 ? state.round + 1 : state.round;
      return {
        state: { dice: [0,0,0,0,0], holds: [false,false,false,false,false], rolls_left: 3, phase: "roll", round, current_player_index: next, scores, last_score },
        turn: [ctx.players[next].id],
      };
    }
    throw new InvalidMove("Unknown action");
  },
  viewFor(state, playerId, ctx) {
    return {
      dice: state.dice, holds: state.holds, rolls_left: state.rolls_left,
      phase: state.phase, round: state.round,
      current_player_index: state.current_player_index,
      my_player_index: ctx.players.findIndex((p) => p.id === playerId),
      totals: state.scores.map(totalScore),
      active_scores: state.scores[state.current_player_index],
      preview: state.phase === "decide" ? CATEGORIES.map((category,i)=>
        state.scores[state.current_player_index][i] === null ? scoreFor(category,state.dice) : null) : null,
      finished: state.scores.every(sheetComplete),
      ...(state.last_score ? { last_score: state.last_score } : {}),
    };
  },
  computerMove(state, playerId, ctx) {
    if (state.phase === "roll") return { action: "roll" };
    const sheet = state.scores[ctx.players.findIndex((p) => p.id === playerId)];
    const best = bestCategory(sheet, state.dice);
    if (state.rolls_left <= 0) return { action: "score", category: best.category };
    if (best.value >= 20) return { action: "score", category: best.category };
    const held = state.holds.filter(Boolean).length;
    if (held === 0) {
      const n = countsOf(state.dice);
      let face = 1;
      for (let f = 2; f <= 6; f++) { if (n[f] > n[face]) face = f; }
      if (n[face] >= 2 && n[face] < 5) return { action: "roll", dice: state.dice.map(d => d === face) };
      return { action: "roll" };
    }
    return held === 5 ? { action: "score", category: best.category } : { action: "roll" };
  },
  randomMove(state, playerId, ctx) {
    if (state.phase === "roll") return { action: "roll" };
    const sheet = state.scores[ctx.players.findIndex((p) => p.id === playerId)];
    const unused = CATEGORIES.filter((c, i) => sheet[i] === null);
    return { action: "score", category: unused[Math.floor(ctx.random() * unused.length)] };
  },
};

// Report the game's outcome independently of its token settlement.
{
  function matchOutcomeFromRules(state, ctx) {
    const roster = ctx.players;
    const win = winners => {
      const ids = winners.map(winner => {
        const player = Number.isInteger(winner) ? roster[winner] : roster.find(p => p.id === winner);
        if (!player) throw new Error('Match winner must be a roster player');
        return player.id;
      });
      return ids.length ? {kind: 'win', winner_ids: ids} : {kind: 'draw'};
    };
    const tied = winners => winners.length === 1 ? win(winners) : {kind: 'draw'};
    const totals=state.scores.map(totalScore);
    return tied(totals.flatMap((total,i)=>total===Math.max(...totals)?[i]:[]));
  }
  const applyMove = game.applyMove;
  game.applyMove = function (state, playerId, move, ctx) {
    const result = applyMove.call(this, state, playerId, move, ctx);
    if (result.turn !== null || result.outcome !== undefined) return result;
    return { ...result, outcome: matchOutcomeFromRules(result.state, ctx) };
  };
}
