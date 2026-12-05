const HAND_SIZE = 10;
const ACTION_LIMIT = 75;
const rank = card => card >= 156 ? -1 : card % 13;
const suit = card => Math.floor(card % 52 / 13);
const wild = card => card >= 156 || rank(card) === 0;

function isMeld(cards) {
  if (cards.length < 3) return false;
  const natural = cards.filter(card => !wild(card));
  const wildCount = cards.length - natural.length;
  if (natural.length < 2 || wildCount > Math.min(2, Math.floor(natural.length / 2))) return false;
  if (natural.every(card => rank(card) === rank(natural[0]))) return true;
  if (wildCount || cards.length > 7 || !natural.every(card => suit(card) === suit(natural[0]))) return false;
  return [false, true].some(aceLow => {
    const ranks = natural.map(card => aceLow && rank(card) === 12 ? -1 : rank(card));
    return new Set(ranks).size === ranks.length && Math.max(...ranks) - Math.min(...ranks) === ranks.length - 1;
  });
}

function choices(state) {
  if (state.end) return [];
  if (state.phase === 0) return state.pile.length ? [{draw: 0}, {draw: 1}] : [{draw: 0}];
  const hand = state.hands[state.seat];
  const options = hand.map(discard => ({discard}));
  for (let a = 0; a < hand.length; a++) {
    for (let b = a + 1; b < hand.length; b++) {
      for (let c = b + 1; c < hand.length; c++) {
        const cards = [hand[a], hand[b], hand[c]];
        if (isMeld(cards)) options.unshift({cards});
      }
    }
  }
  state.melds[state.seat].forEach((group, index) => {
    for (const card of hand) {
      if (isMeld([...group, card])) options.unshift({append: [index, card]});
    }
  });
  return options;
}

function cardPoints(card) {
  if (card >= 156) return 50;
  const value = rank(card);
  if (value === 0 || value === 12) return 20;
  return value >= 6 ? 10 : 5;
}

function tablePoints(melds) {
  return melds.map(groups => groups.reduce((sum, group) =>
    sum + group.reduce((total, card) => total + cardPoints(card), 0) + (group.length >= 7 ? 500 : 0), 0));
}

function scores(state) {
  return tablePoints(state.melds).map((points, seat) =>
    points - state.hands[seat].reduce((sum, card) => sum + cardPoints(card), 0));
}

function finish(state, ctx, reason) {
  const totals = scores(state);
  const top = Math.max(...totals);
  const leaders = totals.flatMap((score, seat) => score === top ? [seat] : []);
  const winner = leaders.length === 1 ? ctx.players[leaders[0]] : null;
  const humans = ctx.players.filter(player => player.kind === 'human' && player.active !== false);
  const paid = humans.includes(winner) ? [winner] : humans;
  state.end = reason;
  state.winners = winner ? leaders : [];
  return {
    state, turn: null,
    outcome: winner ? {kind: 'win', winner_ids: [winner.id]} : {kind: 'draw'},
    payouts: Object.fromEntries(paid.map((player, index) =>
      [player.id, Math.floor(ctx.pot / paid.length) + Number(index < ctx.pot % paid.length)])),
  };
}

const game = {
  newMatch(ctx) {
    const deck = Array.from({length: 162}, (_, card) => card);
    for (let index = deck.length - 1; index > 0; index--) {
      const swap = Math.floor(ctx.random() * (index + 1));
      [deck[index], deck[swap]] = [deck[swap], deck[index]];
    }
    const hands = ctx.players.map((_, seat) => deck.slice(seat * HAND_SIZE, (seat + 1) * HAND_SIZE));
    const stock = deck.slice(hands.length * HAND_SIZE);
    return {
      state: {hands, stock, reserve: hands.map(() => []), pile: [stock.shift()],
              melds: hands.map(() => []), seat: 0, phase: 0, turns: 0, winners: []},
      turn: [ctx.players[0].id],
    };
  },

  applyMove(state, playerId, move, ctx) {
    const seat = state.seat;
    if (ctx.players[seat].id !== playerId ||
        !choices(state).some(option => JSON.stringify(option) === JSON.stringify(move))) {
      throw new InvalidMove('Choose a legal move on your turn.');
    }
    const next = {
      ...state, hands: state.hands.map(hand => [...hand]), stock: [...state.stock],
      pile: [...state.pile], melds: state.melds.map(groups => groups.map(group => [...group])),
      turns: state.turns + 1,
    };
    const hand = next.hands[seat];
    const groups = next.melds[seat];
    if (move.draw === 0) {
      const drawn = next.stock.splice(0, 2);
      next.last = {seat, kind: 'stock', count: drawn.length};
      if (!drawn.length) return finish(next, ctx, 'stock');
      hand.push(...drawn);
      next.phase = 1;
    } else if (move.draw === 1) {
      const card = next.pile.pop();
      next.last = {seat, kind: 'take', cards: [card]};
      hand.push(card);
      next.phase = 1;
    } else if (move.discard !== undefined) {
      const card = move.discard;
      hand.splice(hand.indexOf(card), 1);
      next.pile.push(card);
      next.last = {seat, kind: 'discard', cards: [card]};
      next.phase = 0;
      next.seat = (seat + 1) % next.hands.length;
    } else if (move.append) {
      const [index, card] = move.append;
      groups[index].push(card);
      hand.splice(hand.indexOf(card), 1);
      next.last = {seat, kind: 'append', cards: [card], group: index + 1};
    } else {
      groups.push(move.cards);
      next.hands[seat] = hand.filter(card => !move.cards.includes(card));
      next.last = {seat, kind: 'meld', cards: move.cards, group: groups.length};
    }
    if (!next.hands[seat].length) return finish(next, ctx, 'empty');
    if (next.turns >= ACTION_LIMIT) return finish(next, ctx, 'limit');
    return {state: next, turn: [ctx.players[next.seat].id]};
  },

  viewFor(state, playerId, ctx) {
    const {hands, stock, reserve, pile, ...visible} = state;
    const seat = ctx.players.findIndex(player => player.id === playerId);
    const hand = [...(hands[seat] ?? [])].sort((left, right) =>
      Number(left >= 156) - Number(right >= 156) || suit(left) - suit(right) || rank(left) - rank(right));
    return {
      ...visible, hand, counts: hands.map(cards => cards.length),
      stock_count: stock.length, top: pile[pile.length - 1] ?? -1,
      table_points: tablePoints(state.melds), ...(state.end ? {scores: scores(state)} : {}),
      choices: seat === state.seat ? choices(state) : [],
    };
  },

  computerMove(state) {
    if (state.phase === 0) return {draw: 0};
    const options = choices(state);
    return options.find(move => move.cards || move.append) ?? options[options.length - 1];
  },

  randomMove(state) {
    return this.computerMove(state);
  },
};
