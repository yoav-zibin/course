const SUITS = ['♣', '♦', '♥', '♠'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const suitOf = card => Math.floor(card / 13);
const faceOf = card => RANKS[card % 13] + SUITS[suitOf(card)];
const effectiveSuit = (card, trump) => card % 13 === 9 && suitOf(card) === 3 - trump
  ? trump : suitOf(card);
const GOLD = '#f4d48c';
const MUTED = '#b7d4c9';

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const turn = state.turn_of_player_indices?.[0];
    const over = state.status === 'over';
    const active = state.status === 'ongoing' && !state.replay && Number.isInteger(turn) &&
      turn === state.acting_for_player_index;
    const legal = new Set(active ? view.legal : []);
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const player = seat => state.players?.[seat]?.name || text('table_player', {n: seat + 1});
    const shortName = (seat, limit = 20) => {
      const letters = Array.from(player(seat));
      return letters.length > limit ? letters.slice(0, limit - 1).join('') + '…' : letters.join('');
    };
    const scene = {pieces: [], targets: [], labels: [], controls: []};
    const label = (id, content, x, y, font_size, color = '#fff5df') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const card = (value, x, y, {enabled = false, highlight = false, dim = false} = {}) => {
      const position = {x, y};
      const id = `card_${value}`;
      if (enabled || highlight) scene.pieces.push({
        id: `halo_${value}`, board: 'table', type: 'halo', position, z: -1,
      });
      const suit = suitOf(value);
      scene.pieces.push({
        id, board: 'table', position, text: faceOf(value), opacity: dim ? 0.55 : 1,
        type: suit === 1 || suit === 2 ? 'red_card' : 'black_card',
        actions: enabled ? ['tap'] : [],
        aria_label: enabled ? text('table_play', {card: faceOf(value)}) : faceOf(value),
      });
    };

    const winners = view.winners || [];
    if (over) {
      const outcome = winners.length === 1 ? text('board_wins', {name: shortName(winners[0])})
        : winners.length > 1 ? text('board_draw') : text('board_finished');
      label('status', outcome, 20, 32, 25, GOLD);
    } else if (Number.isInteger(turn)) {
      label('status', active ? text('board_turn') : text('board_wait', {name: shortName(turn)}),
        20, 32, 25, active ? GOLD : '#fff5df');
    }

    label('scores', text('score_heading'), 20, 72, 16, MUTED);
    const scores = view.scores || [];
    scores.forEach((score, seat) => label(`score_${seat}`,
      `${shortName(seat, 13)} · ${score}`,
      20 + (seat % 2) * 209, 94 + Math.floor(seat / 2) * 22, 18,
      seat === turn || winners.includes(seat) ? GOLD : '#fff5df'));

    if (Number.isInteger(view.trump)) {
      const trump = view.trump;
      label('trump', text('table_trump', {suit: SUITS[trump]}), 20, 165, 21, GOLD);
      label('bowers', text('top_trumps', {first: faceOf(trump * 13 + 9), second: faceOf((3 - trump) * 13 + 9)}),
        20, 190, 17, MUTED);
    }

    const current = view.trick || [];
    const previous = view.last_trick;
    const showingPrevious = current.length === 0 && previous;
    const played = showingPrevious ? previous.cards : current;
    const completed = scores.reduce((sum, score) => sum + score, 0);
    const center = (index, count) => 220 + (index - (count - 1) / 2) * 79;
    const n = showingPrevious || over ? completed : completed + 1;
    const next = text('table_trick', {n});
    const trickHeading = showingPrevious ? text('trick_taken', {name: shortName(previous.winner), n}) : next;
    label('trick', trickHeading, 20, 226, 21, showingPrevious ? GOLD : '#fff5df');
    played.forEach(({card: value, seat}, index) => {
      const x = center(index, played.length);
      card(value, x, 290, {highlight: showingPrevious && seat === previous.winner});
      label(`played_${seat}`, shortName(seat, 7), x - 33, 337, 15);
    });
    if (current.length && previous) {
      label('last_trick', text('trick_taken', {
        name: shortName(previous.winner), n: completed,
      }), 20, 363, 17, MUTED);
    }

    const hand = view.hand || [];
    if (hand.length) {
      label('hand', text('table_hand'), 20, 392, 19, MUTED);
      if (active) {
        const lead = current.length ? effectiveSuit(current[0].card, view.trump) : null;
        let hint = text('lead_card');
        if (lead !== null) {
          if (hand.some(value => effectiveSuit(value, view.trump) === lead)) {
            hint = text('follow_suit', {suit: SUITS[lead]});
          } else if (hand.some(value => effectiveSuit(value, view.trump) === view.trump)) {
            hint = text('must_trump', {suit: SUITS[view.trump]});
          } else {
            hint = text('discard_card');
          }
        }
        label('hint', hint, 20, 419, 20, GOLD);
      }
      hand.forEach((value, index) => card(value, center(index, hand.length), 475, {
        enabled: legal.has(value), dim: active && !legal.has(value),
      }));
    }
    const event = message.event;
    const value = event?.type === 'tap' && /^card_\d+$/.test(event.id) ? Number(event.id.slice(5)) : -1;
    return {scene, ...(legal.has(value) ? {make_move: {card: value}} : {})};
  },
};
