const ICONS = ["🌙", "🔥", "🌊", "🌿", "⚙", "⭐"];
const range = n => Array.from({length:n}, (_, i) => i);
const option = (label, index, text = false) => ({label, index, text});
const take = (items, random) => items[Math.floor(random() * items.length)];
const rank = scores => {
  const high = Math.max(...scores);
  return scores.flatMap((score, i) => score === high ? [i] : []);
};
const choice = (label, index, text) => option(label, index, text);
const picks = list => list.map((label, index) => option(label, index));
const record = (state, word) => {
  state.history.push(word);
  if (state.history.length > 6) state.history.shift();
};
const textChoice = (label, index = 0) => option(label, index, true);

function end(state, ctx, winners) {
  state.over = true;
  state.winners = winners || [];
  const humans = ctx.players.filter(p => p.kind === "human" && p.active !== false);
  const winningHumans = humans.filter(p => state.winners.includes(ctx.players.indexOf(p)));
  const paid = winningHumans.length ? winningHumans : humans;
  const payouts = Object.fromEntries(paid.map((p, i) =>
    [p.id, Math.floor(ctx.pot / paid.length) + Number(i < ctx.pot % paid.length)]));
  const outcome = winners === null ? {kind:"loss"} :
    winners.length === 1 || winners.length === state.scores.length && SPEC.cooperative
      ? {kind:"win", winner_ids:winners.map(i => ctx.players[i].id)}
      : {kind:"draw"};
  return {state, turn:null, payouts, outcome};
}

const game = {
  newMatch(ctx) {
    const state = {seat:SPEC.startSeat || 0, step:0, scores:ctx.players.map(() => 0), history:[],
      over:false, winners:[], data:SPEC.setup(ctx.players.length, ctx.random), last:null};
    return {state, turn:[ctx.players[state.seat].id]};
  },
  applyMove(state, playerId, move, ctx) {
    const seat = state.seat;
    const selected = SPEC.options(state).find(o => o.index === move.index);
    if (state.over || ctx.players[seat].id !== playerId || !selected ||
        (selected.text ? typeof move.entry !== "string" || !move.entry.trim() : move.entry !== undefined)) {
      throw new InvalidMove("Choose an available action.");
    }
    const next = JSON.parse(JSON.stringify(state));
    next.step++;
    const entry = selected.text ? move.entry.trim() : "";
    next.last = {seat, label:selected.label, entry};
    const change = SPEC.move(next, selected.index, entry, ctx.random);
    if (change?.finish) return end(next, ctx, change.winners);
    if (next.step >= SPEC.limit) return end(next, ctx,
      SPEC.cooperative ? null : rank(next.scores));
    next.seat = change?.seat ?? (seat + 1) % next.scores.length;
    return {state:next, turn:[ctx.players[next.seat].id]};
  },
  viewFor(state, playerId, ctx) {
    return {
      seat:state.seat, step:state.step, over:state.over, winners:state.winners,
      scores:state.scores, history:state.history,
      ...SPEC.board(state),
      options:!state.over && ctx.players[state.seat].id === playerId ? SPEC.options(state) : [],
    };
  },
  computerMove(state) {
    const options = SPEC.options(state);
    const o = SPEC.ai ? SPEC.ai(state, options) : options[0];
    return o.text ? {index:o.index, entry:SPEC.example(state, o)} : {index:o.index};
  },
  randomMove(state, playerId, ctx) {
    const o = take(SPEC.options(state), ctx.random);
    return o.text ? {index:o.index, entry:SPEC.example(state, o)} : {index:o.index};
  },
};
