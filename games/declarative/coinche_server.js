const RANKS = [5, 6, 7, 8, 9, 10, 11, 12];
const TRUMP_ORDER = [5, 6, 10, 11, 8, 12, 7, 9];
const SUIT_ORDER = [5, 6, 7, 9, 10, 11, 8, 12];
const POINTS = [0, 0, 0, 10, 2, 3, 4, 11];
const MIN_BID = 80;
const MAX_BID = 160;
const rank = card => card % 13;
const suit = card => Math.floor(card / 13);
const team = seat => seat % 2;

function power(card, trump, lead) {
  const color = suit(card);
  if (color === trump) return 16 + TRUMP_ORDER.indexOf(rank(card));
  if (color === lead) return 8 + SUIT_ORDER.indexOf(rank(card));
  return 0;
}

function highCard(table, trump, lead) {
  return table.reduce((best, entry) =>
    power(entry.card, trump, lead) > power(best.card, trump, lead) ? entry : best);
}

function legalCards(state) {
  if (state.phase !== 2) return [];
  const hand = state.hands[state.seat];
  if (!state.table.length) return hand;
  const lead = suit(state.table[0].card);
  const follow = hand.filter(card => suit(card) === lead);
  if (follow.length && lead !== state.trump) return follow;

  const best = highCard(state.table, state.trump, lead);
  if (!follow.length && team(best.seat) === team(state.seat)) return hand;
  const trumps = lead === state.trump ? follow : hand.filter(card => suit(card) === state.trump);
  const winningTrumps = trumps.filter(card =>
    power(card, state.trump, lead) > power(best.card, state.trump, lead));
  if (winningTrumps.length) return winningTrumps;
  // This variant still requires a trump against the opponents when outtrumped.
  return trumps.length ? trumps : hand;
}

function cardPoints(card, trump) {
  const value = rank(card);
  if (suit(card) === trump) {
    if (value === 9) return 20;
    if (value === 7) return 14;
  }
  return POINTS[value - 5];
}

function finish(state, ctx) {
  const contractTeam = team(state.solo);
  const winningTeam = state.points[contractTeam] >= state.bid ? contractTeam : 1 - contractTeam;
  state.winners = ctx.players.flatMap((_, seat) => team(seat) === winningTeam ? [seat] : []);
  const humans = ctx.players.filter(player => player.kind === 'human' && player.active !== false);
  const winningHumans = humans.filter(player => state.winners.includes(ctx.players.indexOf(player)));
  const paid = winningHumans.length ? winningHumans : humans;
  return {
    state,
    turn: null,
    outcome: {kind: 'win', winner_ids: state.winners.map(seat => ctx.players[seat].id)},
    payouts: Object.fromEntries(paid.map((player, i) =>
      [player.id, Math.floor(ctx.pot / paid.length) + Number(i < ctx.pot % paid.length)])),
  };
}

const game = {
  newMatch(ctx) {
    const deck = [0, 1, 2, 3].flatMap(color => RANKS.map(value => 13 * color + value));
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(ctx.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const state = {
      hands: ctx.players.map((_, i) => deck.slice(i * 8, i * 8 + 8)),
      stock: [], seat: 0, solo: 0, trump: 4, up: -1, bid: 0, phase: 0, passes: 0, steps: 0,
      table: [], tricks: [0, 0, 0, 0], points: [0, 0, 0, 0], winners: [],
    };
    return {state, turn: [ctx.players[0].id]};
  },

  applyMove(before, id, move, ctx) {
    const fail = () => { throw new InvalidMove("Choose a legal move on your turn."); };
    const seat = before.seat;
    if (!move || Object.keys(move).length !== 1 || before.winners.length || ctx.players[seat].id !== id) fail();
    const state = {...before};
    if (state.phase === 0) {
      if (move.pass === true) {
        state.passes++;
      } else {
        const bid = move.bid;
        if (!Number.isInteger(bid) || bid < MIN_BID || bid > MAX_BID || bid <= state.bid || bid % 10) fail();
        state.bid = bid;
        state.solo = seat;
        state.passes = 0;
      }
      state.steps++;
      state.seat = (seat + 1) % 4;
      if (state.steps === 4) {
        if (!state.bid) state.bid = MIN_BID;
        state.seat = state.solo;
        state.phase = 1;
      }
    } else if (state.phase === 1) {
      if (!Number.isInteger(move.trump) || move.trump < 0 || move.trump > 3) fail();
      state.trump = move.trump;
      state.phase = 2;
    } else {
      if (!legalCards(before).includes(move.card)) fail();
      state.hands = before.hands.map((hand, i) => i === seat ? hand.filter(card => card !== move.card) : hand);
      state.table = [...before.table, {seat, card: move.card}];
      state.seat = (seat + 1) % 4;
      if (state.table.length === 4) {
        const winner = highCard(state.table, state.trump, suit(state.table[0].card)).seat;
        const side = team(winner);
        const terminal = state.hands.every(hand => !hand.length);
        const points = state.table.reduce((sum, entry) => sum + cardPoints(entry.card, state.trump), terminal ? 10 : 0);
        state.tricks = before.tricks.map((count, i) => count + Number(i === side));
        state.points = before.points.map((total, i) => total + (i === side ? points : 0));
        state.last_trick = {cards: state.table, winner, points};
        state.seat = winner;
        state.table = [];
        if (terminal) return finish(state, ctx);
      }
    }
    return {state, turn: [ctx.players[state.seat].id]};
  },

  viewFor(state, id, ctx) {
    const {hands, stock, ...visible} = state;
    const seat = ctx.players.findIndex(player => player.id === id);
    const options = [];
    let legal = [];
    if (seat === state.seat && !state.winners.length) {
      if (state.phase === 0) {
        options.push({pass: true});
        for (let bid = MIN_BID; bid <= MAX_BID; bid += 10) {
          if (bid > state.bid) options.push({bid});
        }
      } else if (state.phase === 1) {
        for (let trump = 0; trump < 4; trump++) options.push({trump});
      } else {
        legal = legalCards(state);
        options.push(...legal.map(card => ({card})));
      }
    }
    return {...visible, hand: hands[seat] ?? [], legal, options};
  },

  computerMove(state) {
    if (state.phase === 0) return state.bid ? {pass: true} : {bid: MIN_BID};
    if (state.phase === 1) return {trump: suit(state.hands[state.seat][0])};
    return {card: legalCards(state)[0]};
  },

  randomMove(state, id, ctx) {
    if (state.phase !== 2) return this.computerMove(state);
    const options = legalCards(state);
    return {card: options[Math.floor(ctx.random() * options.length)]};
  },
};
