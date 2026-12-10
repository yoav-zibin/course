"use strict";

function shuffle(cards, ctx) {
    for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(ctx.random() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
}

function discardPairs(cards) {
    const ranks = new Map();
    for (const card of cards) {
        const rank = card % 13;
        if (!ranks.has(rank)) ranks.set(rank, []);
        ranks.get(rank).push(card);
    }
    return [...ranks.values()].filter(group => group.length % 2).map(group => group[0]);
}

function nextOccupied(hands, from) {
    for (let step = 1; step < hands.length; step++) {
        const seat = (from + step) % hands.length;
        if (hands[seat].length) return seat;
    }
    return -1;
}

function finish(state, ctx) {
    state.done = true;
    state.winner = state.eliminated[0];
    state.loser = state.hands.findIndex(hand => hand.length);
    state.turn = 0;

    // Keep the catalog's first-out token settlement. Every safe seat wins the game.
    const humans = ctx.players.filter(player => player.kind === 'human' && player.active !== false);
    const firstOut = ctx.players[state.winner];
    const pot = ctx.pot || 0;
    const payouts = {};
    if (humans.includes(firstOut)) payouts[firstOut.id] = pot;
    else humans.forEach((player, i) => {
        payouts[player.id] = Math.floor(pot / humans.length) + (i < pot % humans.length ? 1 : 0);
    });
    const winner_ids = ctx.players.filter((_, i) => i !== state.loser).map(player => player.id);
    return {state, turn: null, payouts, outcome: {kind: 'win', winner_ids}};
}

function drawRandom(state, playerId, ctx) {
    const seat = ctx.players.findIndex(player => player.id === playerId);
    const target = nextOccupied(state.hands, seat);
    return {target, cardIndex: Math.floor(ctx.random() * state.hands[target].length)};
}

const game = {
    newMatch(ctx) {
        const count = ctx.players.length;
        const deck = shuffle(Array.from({length: 52}, (_, card) => card).filter(card => card !== 11), ctx);
        const dealt = Array.from({length: count}, () => []);
        deck.forEach((card, i) => dealt[i % count].push(card));
        const hands = dealt.map(discardPairs);
        const eliminated = hands.flatMap((hand, seat) => hand.length ? [] : [seat]);
        const turn = hands.findIndex(hand => hand.length);
        const state = {hands, turn, done: false, winner: null, loser: null, eliminated};
        if (eliminated.length === count - 1) return finish(state, ctx);
        return {state, turn: [ctx.players[turn].id]};
    },

    applyMove(previous, playerId, move, ctx) {
        if (previous.done) throw new InvalidMove('game over');
        const seat = ctx.players.findIndex(player => player.id === playerId);
        if (seat !== previous.turn) throw new InvalidMove('not your turn');
        if (!move || !Number.isInteger(move.target) || !Number.isInteger(move.cardIndex)) {
            throw new InvalidMove('pick an opponent card');
        }
        const {target, cardIndex} = move;
        if (target < 0 || target !== nextOccupied(previous.hands, seat)) throw new InvalidMove('invalid opponent');
        if (cardIndex < 0 || cardIndex >= previous.hands[target].length) throw new InvalidMove('invalid card');

        const hands = previous.hands.map(hand => hand.slice());
        const eliminated = previous.eliminated.slice();
        const [card] = hands[target].splice(cardIndex, 1);
        const pairIndex = hands[seat].findIndex(held => held % 13 === card % 13);
        const paired = pairIndex >= 0;
        if (paired) hands[seat].splice(pairIndex, 1);
        else {
            hands[seat].push(card);
            // A former holder should not be able to locate their card by its new position.
            shuffle(hands[seat], ctx);
        }
        if (!hands[target].length) eliminated.push(target);
        if (!hands[seat].length) eliminated.push(seat);
        const turn = nextOccupied(hands, seat);
        const state = {...previous, hands, eliminated, turn, lastDraw: {seat, target, card, paired}};
        const result = eliminated.length === hands.length - 1
            ? finish(state, ctx)
            : {state, turn: [ctx.players[turn].id]};
        const rank = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][card % 13];
        const suit = ['♣', '♦', '♠', '♥'][Math.floor(card / 13)];
        return {...result, local_turn_feedback: {kind: 'card_drawn', card: rank + suit}};
    },

    computerMove: drawRandom,
    randomMove: drawRandom,

    viewFor(state, playerId, ctx) {
        const seat = ctx.players.findIndex(player => player.id === playerId);
        const target = state.done ? -1 : nextOccupied(state.hands, state.turn);
        const canDraw = seat === state.turn && target >= 0;
        const view = {
            hand: seat >= 0 ? state.hands[seat].slice() : [],
            counts: state.hands.map(hand => hand.length),
            opponents: state.hands.flatMap((hand, i) => i !== seat && hand.length
                ? [{seat: i, count: hand.length, selectable: canDraw && i === target}] : []),
            turn: state.turn, done: state.done, winner: state.winner, loser: state.loser,
            legalTargets: canDraw ? [target] : [],
        };
        if (state.lastDraw) {
            const {seat: actor, target: source, card, paired} = state.lastDraw;
            view.lastDraw = {seat: actor, target: source, paired};
            if (seat === actor) view.lastDraw.card = card;
        }
        if (state.done) view.finalCard = state.hands[state.loser][0];
        return view;
    },
};
