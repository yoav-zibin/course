"use strict";

// Unstable Unicorns (simplified) for BuildPlay, 2-4 players.
// A 40-card deck: cards 0-19 are Basic Unicorns, 20-27 are the magic
// card "Draw Two", 28-33 are the magic card "Steal", 34-39 are the
// magic card "Destroy". Card 40 is the Baby Unicorn every player
// starts with in their stable: it counts as one unicorn and cannot be
// stolen or destroyed. The deck is shuffled with the match's seeded RNG.
// Each player starts with 5 cards in hand and the Baby Unicorn.
// A turn has two phases: draw (draw the top card of the deck) and
// action (play one card from hand, or pass). Unicorn cards go into
// your stable. Draw Two draws two cards. Steal takes a non-baby
// unicorn from a rival's stable into yours. Destroy sends a non-baby
// unicorn from a rival's stable to the discard pile. The first player
// to have 5 unicorns in their stable wins at once. If the deck is
// empty when a player must draw, the game ends and the player(s) with
// the most unicorns win. This BuildPlay version plays 2 to 4 players
// (the table game plays 2 to 8), has no instant cards, no upgrades
// or downgrades, and no hand limit.
// State: { deck: [40], discard: [n], hands: [[n]], stables: [[n]],
//   phase: "draw"|"action", seat: 0..n-1, over: bool, last?: public action }.
// The deck order and other players' hands are hidden: viewFor only
// shows the viewer's own hand, everyone's stables, the discard pile
// and the number of cards left in the deck.

const TARGET_UNICORNS = 5;
const BABY = 40;

function shuffledDeck(ctx) {
  const deck = [];
  for (let i = 0; i < 40; i++) deck.push(i);
  for (let i = 39; i > 0; i--) {
    const j = Math.floor(ctx.random() * (i + 1));
    const tmp = deck[i]; deck[i] = deck[j]; deck[j] = tmp;
  }
  return deck;
}

function cardType(card) {
  if (card < 20) return "unicorn";
  if (card < 28) return "drawtwo";
  if (card < 34) return "steal";
  return "destroy";
}

function unicornCount(stable) {
  return stable.length;
}

function winnersOf(state) {
  let best = -1;
  for (let i = 0; i < state.stables.length; i++) {
    if (unicornCount(state.stables[i]) > best) best = unicornCount(state.stables[i]);
  }
  const w = [];
  for (let i = 0; i < state.stables.length; i++) {
    if (unicornCount(state.stables[i]) === best) w.push(i);
  }
  return w;
}

function endPayouts(state, ctx) {
  const humans = ctx.players.filter(function (p) { return p.kind === "human"; });
  if (humans.length === 0) return {};
  const winners = winnersOf(state);
  const humanWinners = [];
  for (let i = 0; i < winners.length; i++) {
    if (ctx.players[winners[i]] && ctx.players[winners[i]].kind === "human") {
      humanWinners.push(ctx.players[winners[i]]);
    }
  }
  const recipients = humanWinners.length > 0 ? humanWinners : humans;
  const payouts = {};
  for (let i = 0; i < humans.length; i++) payouts[humans[i].id] = 0;
  const share = Math.floor(ctx.pot / recipients.length);
  for (let i = 0; i < recipients.length; i++) {
    payouts[recipients[i].id] =
      share + (i < ctx.pot - share * recipients.length ? 1 : 0);
  }
  return payouts;
}

// The first non-baby unicorn in a stable, or -1 when there is none.
function firstStealable(stable) {
  for (let i = 0; i < stable.length; i++) {
    if (stable[i] !== BABY) return i;
  }
  return -1;
}

// Every legal move for the player to move in this state, in a fixed
// order. Used by randomMove and computerMove.
function legalMoves(state, seat) {
  const moves = [];
  if (state.phase === "draw") {
    moves.push({ draw: true });
    return moves;
  }
  const hand = state.hands[seat];
  for (let i = 0; i < hand.length; i++) {
    const card = hand[i];
    const type = cardType(card);
    if (type === "unicorn" || type === "drawtwo") {
      moves.push({ card: card });
    } else {
      for (let t = 0; t < state.stables.length; t++) {
        if (t === seat) continue;
        if (firstStealable(state.stables[t]) !== -1) {
          moves.push({ card: card, target: t });
        }
      }
    }
  }
  moves.push({ pass: true });
  return moves;
}

function copyState(state) {
  return {
    deck: state.deck.slice(),
    discard: state.discard.slice(),
    hands: state.hands.map(function (h) { return h.slice(); }),
    stables: state.stables.map(function (s) { return s.slice(); }),
    phase: state.phase,
    seat: state.seat,
    over: state.over,
  };
}

const game = {
  newMatch: function (ctx) {
    const deck = shuffledDeck(ctx);
    const n = ctx.players.length;
    const hands = [];
    for (let s = 0; s < n; s++) hands.push([]);
    for (let i = 0; i < 5 * n; i++) hands[i % n].push(deck[i]);
    for (let s = 0; s < n; s++) hands[s].sort(function (a, b) { return a - b; });
    const stables = [];
    for (let s = 0; s < n; s++) stables.push([BABY]);
    return {
      state: {
        deck: deck.slice(5 * n),
        discard: [],
        hands: hands,
        stables: stables,
        phase: "draw",
        seat: 0,
        over: false,
      },
      turn: [ctx.players[0].id],
    };
  },

  applyMove: function (state, playerId, move, ctx) {
    if (state.over) throw new InvalidMove("the game is over");
    if (!move || typeof move !== "object" || Array.isArray(move)) {
      throw new InvalidMove("send a card to play, a draw, or a pass");
    }
    const keys = Object.keys(move);
    const hasDraw = keys.indexOf("draw") !== -1;
    const hasCard = keys.indexOf("card") !== -1;
    const hasPass = keys.indexOf("pass") !== -1;
    const hasTarget = keys.indexOf("target") !== -1;
    const shapeOk = keys.length >= 1 && keys.length <= 2
      && (hasDraw ? keys.length === 1 : true)
      && (hasPass ? keys.length === 1 : true)
      && (hasCard ? (keys.length === 1 || (keys.length === 2 && hasTarget)) : true)
      && ((hasDraw ? 1 : 0) + (hasCard ? 1 : 0) + (hasPass ? 1 : 0) === 1);
    if (!shapeOk || (hasDraw && move.draw !== true) || (hasPass && move.pass !== true)) {
      throw new InvalidMove("send a card to play, a draw, or a pass");
    }
    if (hasCard && (!Number.isInteger(move.card) || move.card < 0 || move.card > 39)) {
      throw new InvalidMove("send a card to play, a draw, or a pass");
    }
    if (hasTarget && (!Number.isInteger(move.target) || move.target < 0 || move.target >= ctx.players.length)) {
      throw new InvalidMove("send a card to play, a draw, or a pass");
    }
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    if (seat === -1) throw new InvalidMove("you are not in this match");
    if (seat !== state.seat) throw new InvalidMove("it is not your turn");

    const next = copyState(state);
    const n = ctx.players.length;

    if (hasDraw) {
      if (state.phase !== "draw") throw new InvalidMove("you have already drawn");
      if (next.deck.length === 0) {
        // The deck ran out: the game ends, most unicorns win.
        next.last = { kind: "empty", seat };
        next.over = true;
        return { state: next, turn: null, payouts: endPayouts(next, ctx) };
      }
      next.hands[seat].push(next.deck[0]);
      next.hands[seat].sort(function (a, b) { return a - b; });
      next.deck = next.deck.slice(1);
      next.phase = "action";
      next.last = { kind: "draw", seat };
      return { state: next, turn: [ctx.players[seat].id] };
    }

    if (hasPass) {
      if (state.phase !== "action") throw new InvalidMove("you must draw first");
      next.last = { kind: "pass", seat };
      next.phase = "draw";
      next.seat = (seat + 1) % n;
      return { state: next, turn: [ctx.players[next.seat].id] };
    }

    // Playing a card.
    if (state.phase !== "action") throw new InvalidMove("you must draw first");
    const hand = next.hands[seat];
    const idx = hand.indexOf(move.card);
    if (idx === -1) throw new InvalidMove("that card is not in your hand");
    const type = cardType(move.card);
    if ((type === "steal" || type === "destroy") && !hasTarget) {
      throw new InvalidMove("that card needs a target");
    }
    if ((type === "unicorn" || type === "drawtwo") && hasTarget) {
      throw new InvalidMove("that card needs no target");
    }
    if (hasTarget && move.target === seat) {
      throw new InvalidMove("you cannot target yourself");
    }
    if (type === "steal" && firstStealable(next.stables[move.target]) === -1) {
      throw new InvalidMove("that player has no unicorn to steal");
    }
    if (type === "destroy" && firstStealable(next.stables[move.target]) === -1) {
      throw new InvalidMove("that player has no unicorn to destroy");
    }

    hand.splice(idx, 1);
    next.last = { kind: type, seat };
    let won = false;
    if (type === "unicorn") {
      next.stables[seat].push(move.card);
      if (unicornCount(next.stables[seat]) >= TARGET_UNICORNS) won = true;
    } else if (type === "drawtwo") {
      next.discard.push(move.card);
      const count = Math.min(2, next.deck.length);
      hand.push(...next.deck.splice(0, count));
      next.last.count = count;
      next.hands[seat].sort(function (a, b) { return a - b; });
    } else if (type === "steal") {
      next.discard.push(move.card);
      next.last.target = move.target;
      const pos = firstStealable(next.stables[move.target]);
      const stolen = next.stables[move.target][pos];
      next.stables[move.target].splice(pos, 1);
      next.stables[seat].push(stolen);
      if (unicornCount(next.stables[seat]) >= TARGET_UNICORNS) won = true;
    } else {
      next.discard.push(move.card);
      next.last.target = move.target;
      const pos = firstStealable(next.stables[move.target]);
      const destroyed = next.stables[move.target][pos];
      next.stables[move.target].splice(pos, 1);
      next.discard.push(destroyed);
    }

    if (won) {
      next.over = true;
      return { state: next, turn: null, payouts: endPayouts(next, ctx) };
    }
    next.phase = "draw";
    next.seat = (seat + 1) % n;
    return { state: next, turn: [ctx.players[next.seat].id] };
  },

  computerMove: function (state, playerId, ctx) {
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    const moves = legalMoves(state, seat);
    if (state.phase === "draw") return { draw: true };
    // Prefer playing a unicorn, then stealing from the leader, then
    // destroying the leader's unicorn, then drawing two, then pass.
    let best = null;
    let bestScore = -1;
    for (let i = 0; i < moves.length; i++) {
      const mv = moves[i];
      let score = 0;
      if (mv.pass) score = 1;
      else if (cardType(mv.card) === "drawtwo") score = 2;
      else if (cardType(mv.card) === "destroy") score = 3;
      else if (cardType(mv.card) === "steal") score = 4;
      else score = 5;
      if (mv.target !== undefined) score += state.stables[mv.target].length / (TARGET_UNICORNS + 1);
      if (score > bestScore) { bestScore = score; best = mv; }
    }
    return best;
  },

  randomMove: function (state, playerId, ctx) {
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    const moves = legalMoves(state, seat);
    return moves[Math.floor(ctx.random() * moves.length)];
  },

  viewFor: function (state, playerId, ctx) {
    const seat = ctx.players.findIndex(function (p) { return p.id === playerId; });
    return {
      hand: seat === -1 ? [] : state.hands[seat].slice(),
      stables: state.stables.map(function (s) { return s.slice(); }),
      discard: state.discard.slice(),
      deckCount: state.deck.length,
      phase: state.phase,
      seat: state.seat,
      over: state.over,
      ...(state.last ? { last: state.last } : {}),
      winners: state.over ? winnersOf(state) : [],
      options: seat===state.seat && !state.over ? legalMoves(state,seat) : [],
    };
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
    return tied(winnersOf(state));
  }
  const applyMove = game.applyMove;
  game.applyMove = function (state, playerId, move, ctx) {
    const result = applyMove.call(this, state, playerId, move, ctx);
    if (result.turn !== null || result.outcome !== undefined) return result;
    return { ...result, outcome: matchOutcomeFromRules(result.state, ctx) };
  };
}

