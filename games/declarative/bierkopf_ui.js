const RANKS = ['A', '10', 'K', 'O', 'U', '9'];
const RANK_NAMES = ['ace', 'ten', 'king', 'ober', 'unter', 'nine'];
const SUITS = ['⚜', '❧', '♥', '♢'];
const SUIT_NAMES = ['acorn', 'leaf', 'heart', 'bell'];
const POINTS = [11, 10, 4, 3, 2, 0];

const rank = card => card % 6;
const suit = card => Math.floor(card / 6);
const trump = card => suit(card) === 2 || rank(card) === 3 || rank(card) === 4;
const strength = card => rank(card) === 3 ? 24 - suit(card)
  : rank(card) === 4 ? 20 - suit(card) : 6 - rank(card);
const face = card => RANKS[rank(card)] + SUITS[suit(card)];

// Resolve public feedback from completed cards. The rules engine decides payouts and legality.
function trickWinner(cards) {
  const lead = cards[0].card;
  const order = card => trump(card) ? 30 + strength(card)
    : !trump(lead) && suit(card) === suit(lead) ? strength(card) : 0;
  return cards.reduce((best, play) => order(play.card) > order(best.card) ? play : best);
}

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const acting = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      Number.isInteger(seat) && seat === acting && seat === view.seat;
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const actions = new Map();
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, key) => args[key]);
    const name = i => state.players?.[i]?.name || text('table_player', {n: i + 1});
    const trimmedName = (i, limit = 9) => {
      const chars = Array.from(name(i));
      return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : name(i);
    };
    const gold = '#ffdc91';
    const mint = '#bde8d6';
    const label = (id, content, x, y, font_size, color = '#fff6de') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const cardName = card => text('card_name', {
      rank: text(RANK_NAMES[rank(card)]), suit: text(SUIT_NAMES[suit(card)]),
    });
    const cardLabel = card => trump(card) ? text('trump_card', {card: cardName(card)}) : cardName(card);
    const piece = (id, type, position, extra = {}) =>
      scene.pieces.push({id, board: 'table', type, position, ...extra});

    if (!view.scores) {
      label('status', text('loading'), 16, 14, 24);
      return {scene};
    }

    const over = state.status === 'over' || view.stage === 'over';
    const winner = view.winner_team ?? view.winner;
    const scored = view.stage === 'between' || view.stage === 'over';
    const multiplier = view.re ? 4 : view.contra >= 0 ? 2 : 1;

    label('deal', text('deal', {hand: view.hand, trick: Math.min(view.trick + 1, 6)}), 16, 12, 22);
    label('multiplier', '×' + multiplier, 316, 13, 18, gold);
    const status = over ? (winner >= 0 ? text('winner', {team: winner + 1}) : text('board_finished'))
      : Number.isInteger(acting) ? (active ? text('board_turn') : text('board_wait', {name: trimmedName(acting, 18)}))
      : text('spectator');
    label('status', status, 16, 43, 28, gold);

    for (let team = 0; team < 2; team++) {
      const x = 16 + team * 234;
      const accent = team === 0 ? mint : gold;
      label('team_' + team, text('team_score', {team: team + 1, score: view.scores[team]}), x, 91, 23, accent);
      label('members_' + team, [team, team + 2].map(i => {
        const mark = !over && i === acting ? '▸ ' : '';
        return mark + trimmedName(i, 8);
      }).join(' · '), x, 120, 19);
      label('eyes_' + team, text('eyes', {eyes: view.eyes[team], tricks: view.wonCounts[team] / 4}), x, 145, 17);
    }

    const current = view.table || [];
    const last = view.lastTrick || [];
    const showingLast = !current.length && last.length > 0;
    const trick = showingLast ? last : current;
    label('trick_heading', text(showingLast ? 'last' : 'current'), 16, 181, 20, mint);
    if (view.carry) label('carry', text('carry', {points: view.carry}), 312, 182, 16, gold);
    if (!trick.length) label('lead', text('no_cards'), 16, 225, 21);
    for (const [i, entry] of trick.entries()) {
      const x = 65 + i * 116;
      piece('table_card_' + entry.card, trump(entry.card) ? 'table_trump' : 'table_plain', {x, y: 246}, {
        text: face(entry.card),
        aria_label: text('played_card', {name: name(entry.seat), card: cardLabel(entry.card)}),
      });
      label('played_' + i, trimmedName(entry.seat), x - 42, 282, 17);
    }

    if (last.length) {
      const lastWinner = trickWinner(last);
      const points = last.reduce((sum, entry) => sum + POINTS[rank(entry.card)], 0);
      label('last_winner', text('last_winner', {name: trimmedName(lastWinner.seat, 12), points}), 16, 312, 20, mint);
      if (!showingLast) {
        label('last_cards', last.map(({card}) => face(card)).join('   '), 16, 337, 21);
      }
    }

    if (scored) {
      label('deal_result', text('result_' + view.outcome), 16, 383, 21, gold);
      const award = view.delta.findIndex(points => points > 0);
      if (award >= 0) label('award', text('award', {team: award + 1, points: view.delta[award]}), 16, 418, 20);
    } else {
      label('trumps', text('trump_guide'), 16, 367, 20, gold);
      const moves = active ? view.choices || [] : [];
      const legal = new Map(moves.filter(move => move.type === 'play').map(move => [move.card, move]));
      const hand = view.handCards || [];
      if (hand.length) label('hand', text('table_hand'), 16, 400, 22, mint);
      if (active && view.stage === 'call') {
        label('hint', text(view.trick === 0 ? 'kontra_hint' : 're_hint'), 16, 427, 19);
      } else if (active && legal.size) {
        const lead = current[0]?.card;
        const restricted = legal.size < hand.length && lead !== undefined;
        const led = lead === undefined ? null : trump(lead) ? 'trump' : SUIT_NAMES[suit(lead)];
        label('hint', restricted ? text('follow', {suit: text(led)}) : text('tap_card'), 16, 427, 19);
      }

      const sorted = hand.slice().sort((a, b) => Number(trump(b)) - Number(trump(a))
        || (trump(a) ? strength(b) - strength(a) : a - b));
      for (const [i, value] of sorted.entries()) {
        const position = {x: 82 + (i % 3) * 158, y: 500 + Math.floor(i / 3) * 93};
        const available = legal.has(value);
        const type = trump(value) ? 'hand_trump' : 'hand_plain';
        if (available) piece('legal_' + value, 'highlight', position);
        piece('hand_card_' + value, legal.size && !available ? 'muted' : type, position, {
          text: face(value), aria_label: cardLabel(value),
        });
        if (available) {
          const id = 'play_hand_' + value;
          scene.targets.push({id, board: 'table', position, color: '#00000000',
            hit_area: {x: -63, y: -43, width: 126, height: 86},
            aria_label: text('play', {card: cardLabel(value)})});
          actions.set(id, legal.get(value));
        }
      }
    }

    if (active && !over) {
      for (const move of view.choices || []) {
        if (!['pass', 'contra', 're', 'next'].includes(move.type)) continue;
        scene.controls.push({id: move.type, kind: 'button', label: text(move.type)});
        actions.set(move.type, move);
      }
    }
    const move = message.event?.type === 'tap' && actions.get(message.event.id);
    return move ? {scene, make_move: move} : {scene};
  },
};
