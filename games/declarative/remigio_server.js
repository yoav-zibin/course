const rank = card => card % 13;
const suit = card => Math.floor(card % 52 / 13);
const joker = card => card >= 104;

function closingOptions(hand) {
  const full = (1 << hand.length) - 1;
  const melds = [];
  for (let mask = 1; mask < full; mask++) {
    let count = 0, wild = 0, ranks = 0, suits = 0;
    for (let bits = mask; bits; bits &= bits - 1) {
      const card = hand[31 - Math.clz32(bits & -bits)];
      count++;
      if (joker(card)) {
        wild++;
      } else {
        ranks |= 1 << rank(card);
        suits |= 1 << suit(card);
      }
    }
    const natural = count - wild;
    if (count < 3 || natural < 2 || wild > natural) continue;
    const sameRank = (ranks & (ranks - 1)) === 0;
    if (sameRank) {
      melds.push(mask);
      continue;
    }
    if ((suits & (suits - 1)) !== 0) continue;
    let distinct = 0;
    for (let bits = ranks; bits; bits &= bits - 1) distinct++;
    if (distinct !== natural) continue;
    const high = 31 - Math.clz32(ranks);
    const low = 31 - Math.clz32(ranks & -ranks);
    const aceLow = high === 12 && 32 - Math.clz32(ranks & 4095) < count;
    if (high - low < count || aceLow) melds.push(mask);
  }

  const memo = new Map([[0, []]]);
  function partition(mask) {
    if (memo.has(mask)) return memo.get(mask);
    const first = mask & -mask;
    for (const group of melds) {
      if (!(group & first) || (group & mask) !== group) continue;
      const rest = partition(mask ^ group);
      if (rest) {
        const groups = [group, ...rest];
        memo.set(mask, groups);
        return groups;
      }
    }
    memo.set(mask, null);
    return null;
  }

  const options = new Map();
  hand.forEach((card, index) => {
    const groups = partition(full ^ (1 << index));
    if (groups) options.set(card, groups.map(group => hand.filter((_, i) => group & (1 << i))));
  });
  return options;
}

function finish(state, ctx, winner = -1) {
  state.winners = winner >= 0 ? [winner] : [];
  const humans = ctx.players.filter(player => player.kind === 'human' && player.active !== false);
  const paid = humans.includes(ctx.players[winner]) ? [ctx.players[winner]] : humans;
  return {
    state,
    turn: null,
    payouts: Object.fromEntries(paid.map((player, index) => [
      player.id, Math.floor(ctx.pot / paid.length) + Number(index < ctx.pot % paid.length),
    ])),
    outcome: winner >= 0 ? {kind: 'win', winner_ids: [ctx.players[winner].id]} : {kind: 'draw'},
  };
}

function topOf(pile) {
  return pile[pile.length - 1];
}

function choices(state, canClose = false) {
  if (state.winners.length || state.turns >= 100 || state.last_move?.kind === 'empty') return [];
  if (state.phase === 0) return state.pile.length ? [{draw: 0}, {draw: 1}] : [{draw: 0}];
  const hand = state.hands[state.seat];
  const closes = canClose ? Array.from(closingOptions(hand).keys(), close => ({close})) : [];
  return [...closes, ...hand.map(discard => ({discard}))];
}

function affinity(card, other) {
  if (joker(other)) return 0;
  if (rank(card) === rank(other)) return 3;
  if (suit(card) !== suit(other)) return 0;
  const gap = Math.abs(rank(card) - rank(other));
  return [0, 4, 2][Math.min(gap, 13 - gap)] ?? 0;
}

function value(card, hand) {
  if (joker(card)) return Infinity;
  return hand.reduce((score, other) => other === card ? score : score + affinity(card, other), 0);
}

const game = {
  newMatch(ctx) {
    const deck = Array.from({length: 108}, (_, index) => index);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(ctx.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const hands = ctx.players.map((_, index) => deck.slice(index * 10, index * 10 + 10));
    const stock = deck.slice(hands.length * 10);
    const emptyGroups = () => hands.map(() => []);
    return {
      state: {hands, stock, reserve: emptyGroups(), pile: [stock.shift()],
        melds: emptyGroups(), seat: 0, phase: 0, turns: 0, winners: []},
      turn: [ctx.players[0].id],
    };
  },

  applyMove(state, playerId, move, ctx) {
    const seat = state.seat;
    const fail = () => { throw new InvalidMove('Choose a legal move on your turn.'); };
    if (!move || Object.keys(move).length !== 1 || ctx.players[seat].id !== playerId) fail();
    const hand = state.hands[seat];
    const closing = state.phase === 1 && move.close !== undefined ? closingOptions(hand).get(move.close) : null;
    if (!closing && !choices(state).some(option => JSON.stringify(option) === JSON.stringify(move))) fail();
    if (state.winners.length || state.turns >= 100) fail();
    const next = {...state, hands: [...state.hands], stock: [...state.stock], pile: [...state.pile],
      turns: state.turns + 1};
    const cards = next.hands[seat] = [...hand];
    if (closing) {
      cards.splice(cards.indexOf(move.close), 1);
      next.pile.push(move.close);
      next.melds = state.melds.map((groups, index) => index === seat ? closing : groups);
      next.last_move = {seat, kind: 'close'};
      return finish(next, ctx, seat);
    }
    if (move.draw !== undefined) {
      if (move.draw === 0 && !next.stock.length) {
        next.last_move = {seat, kind: 'empty'};
        return finish(next, ctx);
      }
      cards.push(move.draw === 1 ? next.pile.pop() : next.stock.shift());
      next.last_move = {seat, kind: move.draw === 1 ? 'take' : 'stock'};
      next.phase = 1;
    } else {
      cards.splice(cards.indexOf(move.discard), 1);
      next.pile.push(move.discard);
      next.last_move = {seat, kind: 'discard'};
      next.phase = 0;
      next.seat = (seat + 1) % next.hands.length;
    }
    if (next.turns >= 100) return finish(next, ctx);
    return {state: next, turn: [ctx.players[next.seat].id]};
  },

  viewFor(state, playerId, ctx) {
    const {hands, stock, reserve, pile, ...visible} = state;
    const index = ctx.players.findIndex(player => player.id === playerId);
    return {...visible, hand: hands[index] ?? [], counts: hands.map(hand => hand.length),
      top: state.winners.length ? -1 : topOf(pile) ?? -1, stock_count: stock.length,
      choices: index === state.seat ? choices(state, true) : []};
  },

  computerMove(state) {
    const options = choices(state, true);
    if (!options.length) return null;
    const hand = state.hands[state.seat];
    if (state.phase === 0) {
      const up = topOf(state.pile);
      const helpful = up !== undefined && value(up, hand) >= 4;
      return {draw: helpful ? 1 : 0};
    }
    if (options[0].close !== undefined) return options[0];
    let discard = hand[0];
    for (const card of hand) {
      if (value(card, hand) <= value(discard, hand)) discard = card;
    }
    return {discard};
  },

  randomMove(state, playerId, ctx) {
    const options = choices(state, true);
    if (options[0]?.close !== undefined) return options[0];
    return options[Math.floor(ctx.random() * options.length)] ?? null;
  },
};
