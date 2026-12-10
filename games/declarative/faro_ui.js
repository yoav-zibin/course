const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUITS = ['♠', '♥', '♦', '♣'];
const SUIT_KEYS = ['suit_spades', 'suit_hearts', 'suit_diamonds', 'suit_clubs'];

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const actor = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      actor != null && actor === state.acting_for_player_index;
    const over = state.status === 'over';
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (token, field) => values[field] ?? token);
    const name = (seat, limit = 12) => {
      const value = state.players?.[seat]?.name || t('seat', {seat: seat + 1});
      const letters = Array.from(value);
      return letters.length > limit ? letters.slice(0, limit - 1).join('') + '…' : value;
    };

    const scene = {pieces: [], labels: []};
    const ivory = '#fff1db';
    const gold = '#ffdb92';
    const label = (id, text, x, y, font_size, color = ivory) =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, details = {}) =>
      scene.pieces.push({id, type, board: 'table', position: {x, y}, actions: [], ...details});
    const card = (id, value, x, y, size) => {
      if (value == null) {
        piece(id, 'back', x, y);
        return;
      }
      const rank = RANKS[value % 13];
      const suit = Math.floor(value / 13);
      piece(id, size + (suit === 1 || suit === 2 ? '_red' : '_dark'), x, y, {
        text: rank + SUITS[suit],
        aria_label: t('card_label', {rank, suit: t(SUIT_KEYS[suit])}),
      });
    };

    const revealed = view.revealed || [];
    const chips = view.chips || [];
    const winners = view.winners || [];
    const round = view.round ?? 0;
    const status = over ? (winners.length === 1 ? t('wins', {name: name(winners[0])}) :
      winners.length > 1 ? t('tie') : t('over')) :
      actor != null ? t(active ? 'turn' : 'waiting_for', {name: name(actor), names: name(actor)}) :
      t('title');
    label('status', status, 12, 9, 25, gold);
    if (chips.length) label('round', t('round_label', {round: Math.min(round + 1, 13), total: 13}), 13, 40, 17);
    for (const [seat, count] of chips.entries()) {
      const x = 12 + (seat % 2) * 200;
      const y = 75 + Math.floor(seat / 2) * 34;
      const highlighted = over ? winners.includes(seat) : actor === seat;
      piece('seat_' + seat, highlighted ? 'seat_active' : 'seat_idle', x + 96, y + 8);
      label('score_' + seat, t('score', {name: name(seat, 8), count}), x + 8, y - 4, 16,
        highlighted ? gold : ivory);
    }

    const last = revealed[revealed.length - 1];
    card('latest_card', last, 56, 173, 'large');
    if (view.lastRank != null && last != null && chips.length) {
      const won = view.lastRank === last % 13;
      label('latest', t('latest'), 107, 139, 15, gold);
      label('bet', t('last_bet', {name: name((round - 1) % chips.length), rank: RANKS[view.lastRank]}), 107, 160, 21);
      label('result', t(won ? 'chip_won' : 'chip_lost'), 107, 187, 20, won ? '#b7f5b9' : '#ffb3a6');
    } else {
      label('latest', t(last == null ? 'next_card' : 'latest'), 107, 143, 21, gold);
      if (last == null) label('bet_hint', t('bet_hint'), 107, 174, 17);
    }

    label('casekeep', t('casekeep'), 13, 222, 17, gold);
    const counts = RANKS.map(() => 4);
    for (const value of revealed) counts[value % 13]--;
    let move;
    for (const [rank, face] of RANKS.entries()) {
      const id = 'rank_' + rank;
      const count = counts[rank];
      const remaining = t('rank_remaining', {rank: face, count});
      piece(id, active ? 'rank_action' : 'rank_idle', 44 + (rank % 5) * 83, 272 + Math.floor(rank / 5) * 55, {
        text: face + ' · ' + count,
        aria_label: active ? t('rank_button', {rank: face}) + '. ' + remaining : remaining,
        actions: active ? ['tap'] : [],
      });
      if (active && message.event?.type === 'tap' && message.event.id === id) move = {rank};
    }

    if (revealed.length) label('history', t('revealed_label'), 13, 415, 17, gold);
    for (const [index, value] of revealed.entries()) {
      card('history_' + index, value, 37 + (index % 7) * 58, 456 + Math.floor(index / 7) * 44, 'small');
    }
    return {scene, ...(move ? {make_move: move} : {})};
  }
};
