const words = [
  'COLD', 'CORD', 'CARD', 'WARD', 'WARM', 'BOLD', 'BALD', 'BALL', 'WALL',
  'WALK', 'TALK', 'TALL', 'TAIL', 'MAIL', 'MALE', 'MAKE', 'WAKE', 'WARE',
  'CARE', 'CORE', 'CORK', 'WORK', 'WORM', 'WORD', 'LORD', 'LARD', 'HARD', 'HARM',
];
const target = 'WARM';
const moveLimit = 36;

const differByOneLetter = (a, b) => [...a].filter((letter, index) => letter !== b[index]).length === 1;
const neighbors = new Map(words.map(word => [word, words.filter(other => differByOneLetter(word, other))]));

// A word that looks more like WARM can still lead away from it in this word list.
const stepsToTarget = new Map([[target, 0]]);
const queue = [target];
for (const word of queue) {
  for (const next of neighbors.get(word)) {
    if (stepsToTarget.has(next)) continue;
    stepsToTarget.set(next, stepsToTarget.get(word) + 1);
    queue.push(next);
  }
}

const isOver = state => state.winners.length > 0 || state.turns >= moveLimit;
const game = {
  newMatch(ctx) {
    return {state: {word: 'COLD', seat: 0, turns: 0, winners: []}, turn: [ctx.players[0].id]};
  },
  applyMove(s, id, move, ctx) {
    if (!move || Object.keys(move).length !== 1 || isOver(s) ||
        ctx.players[s.seat].id !== id || !neighbors.get(s.word)?.includes(move.word)) {
      throw new InvalidMove('Choose a legal move on your turn.');
    }
    const won = move.word === target;
    const seat = (s.seat + 1) % ctx.players.length;
    const state = {
      word: move.word,
      previous_word: s.word,
      seat,
      turns: s.turns + 1,
      winners: won ? [s.seat] : [],
    };
    if (!isOver(state)) return {state, turn: [ctx.players[seat].id]};

    const humans = ctx.players.filter(player => player.kind === 'human' && player.active !== false);
    const winner = won ? humans.find(player => player.id === id) : null;
    const paid = winner ? [winner] : humans;
    const payouts = Object.fromEntries(paid.map((player, index) => [
      player.id, Math.floor(ctx.pot / paid.length) + (index < ctx.pot % paid.length ? 1 : 0),
    ]));
    const outcome = won ? {kind: 'win', winner_ids: [id]} : {kind: 'draw'};
    return {state, turn: null, payouts, outcome};
  },
  viewFor(state) {
    return {...state, options: isOver(state) ? [] : neighbors.get(state.word)};
  },
  computerMove(state, id, ctx) {
    // Give every seat its first turn before a computer can end the race.
    const choices = neighbors.get(state.word);
    const eligible = ctx.move_count < ctx.players.length
      ? choices.filter(word => word !== target)
      : choices;
    const ranked = [...(eligible.length ? eligible : choices)];
    const remaining = word => stepsToTarget.get(word) ?? Infinity;
    ranked.sort((a, b) => remaining(a) - remaining(b));
    return {word: ranked[0]};
  },
  randomMove(state, id, ctx) {
    const choices = neighbors.get(state.word);
    return {word: choices[Math.floor(ctx.random() * choices.length)]};
  },
};
