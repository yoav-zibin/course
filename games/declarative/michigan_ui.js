const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = [
  {code: 'S', glyph: '♠', name: 'spades', color: 'black'},
  {code: 'H', glyph: '♥', name: 'hearts', color: 'red'},
  {code: 'D', glyph: '♦', name: 'diamonds', color: 'red'},
  {code: 'C', glyph: '♣', name: 'clubs', color: 'black'},
];

function suitOf(card) {
  return SUITS.find(suit => suit.code === card.slice(-1));
}

function face(card) {
  return card.slice(0, -1) + suitOf(card).glyph;
}

function compareCards(a, b) {
  return SUITS.indexOf(suitOf(a)) - SUITS.indexOf(suitOf(b)) ||
    RANKS.indexOf(a.slice(0, -1)) - RANKS.indexOf(b.slice(0, -1));
}

function shorten(value, max) {
  const chars = [...value];
  return chars.length > max ? chars.slice(0, max - 1).join('') + '…' : value;
}

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const name = seat => state.players?.[seat]?.name || state.players?.[seat]?.display_name ||
      t('table_player', {n: seat + 1});
    const cardName = card => t('card_name', {rank: card.slice(0, -1), suit: t(suitOf(card).name)});
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0] ?? view.turnSeat;
    const over = state.status === 'over' || Number.isInteger(view.winner);
    const active = state.status === 'ongoing' && !over && !state.replay && seat === turn &&
      Number.isInteger(seat);
    const options = new Map(active ? (view.choices || []).map(move => ['hand_' + move.card, move]) : []);
    const needed = over ? null : view.needed;
    const last = view.trick?.[0];
    const hand = (view.hand || []).slice().sort(compareCards);
    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const gold = '#ffe09a', muted = '#c4d8d0';
    const label = (id, text, x, y, font_size, color = '#f7f3e9') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, text, x, y, aria_label, enabled = false) =>
      scene.pieces.push({id, type, board: 'table', position: {x, y}, text, aria_label,
        actions: enabled ? ['tap'] : []});

    const status = over ? Number.isInteger(view.winner)
      ? t('board_wins', {name: shorten(name(view.winner), 18)}) : t('board_finished')
      : active ? t('board_turn')
        : Number.isInteger(turn) ? t('board_wait', {name: shorten(name(turn), 16)}) : t('waiting_platform');
    label('status', status, 14, 10, 24, gold);
    if (state.replay) {
      label('hint', t('history'), 14, 40, 18, muted);
    } else if (!over && needed) {
      label('hint', t('needed_card', {card: face(needed)}), 14, 40, 19);
    } else if (active) {
      label('hint', t('lead_card'), 14, 40, 18);
    } else if (!over && Number.isInteger(turn)) {
      label('hint', t('new_sequence'), 14, 40, 18);
    }
    if (last) {
      label('last_move', t('played', {name: shorten(name(last.seat), 16), card: face(last.card)}),
        14, 65, 17, muted);
    } else if (!over) {
      label('last_move', t('goal'), 14, 65, 17, muted);
    }

    const viewer = view.you ?? state.my_player_index;
    (view.counts || []).forEach((count, i) => {
      const x = 14 + 199 * i;
      const player = i === viewer ? t('player_line_you', {name: shorten(name(i), 10)}) : shorten(name(i), 14);
      const color = i === (over ? view.winner : turn) ? gold : muted;
      label('player_' + i, player, x, 94, 18, color);
      label('count_' + i, t('cards', {count}), x, 116, 16, color);
    });

    SUITS.forEach((suit, index) => {
      const y = 160 + index * 29;
      label('suit_' + suit.code, suit.glyph, 15, y - 10, 20, suit.color === 'red' ? '#ffb1b8' : muted);
      const played = view.played?.[index] || [];
      RANKS.forEach((rank, rankIndex) => {
        const card = rank + suit.code;
        const type = card === last?.card ? 'latest' : card === needed ? 'needed' :
          played.includes(rankIndex + 1) ? 'track_' + suit.color : 'slot';
        const description = type === 'needed' ? t('needed_card', {card: cardName(card)}) :
          type === 'latest' || type.startsWith('track_') ? t('played_card', {card: cardName(card)}) : cardName(card);
        piece('track_' + card, type, rank, 52 + rankIndex * 28.5, y, description);
      });
    });

    if (Number.isInteger(viewer) && viewer >= 0) {
      label('hand', t('table_hand'), 14, 266, 18, muted);
    }
    hand.forEach((card, index) => {
      const id = 'hand_' + card;
      const enabled = options.has(id);
      const color = suitOf(card).color;
      piece(id, (enabled ? 'play_' : 'hand_') + color, face(card),
        42 + (index % 7) * 56, 311 + Math.floor(index / 7) * 52,
        enabled ? t('table_play', {card: cardName(card)}) : cardName(card), enabled);
    });

    const move = message.event?.type === 'tap' ? options.get(message.event.id) : null;
    return move ? {scene, make_move: move} : {scene};
  }
};
