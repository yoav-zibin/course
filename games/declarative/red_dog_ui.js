const SUITS = ['♣', '♦', '♥', '♠'];
const SUIT_KEYS = ['suit_clubs', 'suit_diamonds', 'suit_hearts', 'suit_spades'];
const FACES = {11: 'J', 12: 'Q', 13: 'K', 14: 'A'};
const rank = card => card % 20 === 0 ? 14 : card % 20 + 1;

function spread(cards) {
  const [first, second] = cards.map(rank);
  const count = Math.abs(first - second) - 1;
  return {count, low: Math.min(first, second), high: Math.max(first, second),
    odds: count < 0 ? 11 : [0, 5, 4, 2][count] ?? 1};
}

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const actor = state.turn_of_player_indices?.[0];
    const over = state.status === 'over';
    const active = state.status === 'ongoing' && !state.replay &&
      actor != null && actor === state.acting_for_player_index;
    const winners = view.winners || [];
    const scores = view.scores || [];
    const table = view.table || [];
    const reveal = view.last_reveal || [];
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g,
      (token, field) => values[field] ?? token);
    const name = (seat, limit = 16) => {
      const full = state.players?.[seat]?.name || t('seat', {seat: seat + 1});
      const letters = Array.from(full);
      return letters.length > limit ? letters.slice(0, limit - 1).join('') + '…' : full;
    };

    const scene = {pieces: [], labels: []};
    const ivory = '#fff3e2';
    const gold = '#ffdd93';
    const label = (id, text, x, y, font_size, color = ivory) => {
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const piece = (id, type, x, y, detail = {}) => {
      scene.pieces.push({id, type, board: 'table', position: {x, y}, actions: [], ...detail});
    };
    const card = (id, value, x, y, small = false) => {
      if (value == null) {
        piece(id, 'back', x, y, {text: '◆', aria_label: t('hidden_card')});
        return;
      }
      const face = FACES[rank(value)] || String(rank(value));
      const suit = Math.floor(value / 20);
      const color = suit === 1 || suit === 2 ? 'red' : 'dark';
      piece(id, (small ? 'small_' : '') + color, x, y, {
        text: face + SUITS[suit], aria_label: t('card_label', {rank: face, suit: t(SUIT_KEYS[suit])}),
      });
    };
    const cards = (id, values, y, spacing, small) => {
      card(id + '_left', values[0], 198 - spacing, y, small);
      if (values.length === 3 || (!small && spread(values).count !== 0)) {
        card(id + '_draw', values[2], 198, y, small);
      }
      card(id + '_right', values[1], 198 + spacing, y, small);
    };

    let status = 'title';
    if (over) {
      status = winners.length === 1 ? 'board_wins' : winners.length > 1 ? 'tie' : 'board_finished';
    } else if (actor != null) {
      status = active ? 'your_stake' : 'to_stake';
    }
    label('status', t(status, {name: name(over ? (winners[0] ?? 0) : (actor ?? 0))}),
      14, 9, 27, gold);
    if (scores.length) label('score_title', t('net_chips'), 15, 44, 16, gold);
    for (const [seat, score] of scores.entries()) {
      const x = 14 + 185 * (seat % 2);
      const y = 65 + 26 * Math.floor(seat / 2);
      const highlighted = over ? winners.includes(seat) : actor === seat;
      piece('seat_' + seat, highlighted ? 'seat_active' : 'seat_idle', x + 88, y + 10);
      label('score_' + seat, t('score', {name: name(seat, 10), score: score > 0 ? '+' + score : score}),
        x + 7, y, 16, highlighted ? gold : ivory);
    }

    let move;
    if (!over && table.length === 2) {
      const gap = spread(table);
      const text = gap.count < 0 ? t('pair') : gap.count === 0 ? t('consecutive') :
        t(gap.count === 1 ? 'spread_one' : 'spread_many', {count: gap.count, odds: gap.odds});
      label('deal', text, 15, 151, 18, gold);
      cards('deal', table, 218, 96, false);
      if (active) {
        for (const wager of view.legal || []) {
          if (wager.action !== 'bet') continue;
          const id = 'bet_' + wager.value;
          piece(id, 'stake', wager.value === 1 ? 104 : 292, 291, {
            text: t(wager.value === 1 ? 'stake_one' : 'stake_two'), actions: ['tap'],
          });
          if (message.event?.type === 'tap' && message.event.id === id) move = wager;
        }
      }
    }

    if (reveal.length >= 2) {
      const gap = spread(reveal);
      const bettor = view.last_bettor;
      const stake = view.bids?.[bettor];
      const third = reveal.length === 3 ? rank(reveal[2]) : null;
      const won = gap.count < 0 ? third === gap.low : third > gap.low && third < gap.high;
      const push = gap.count === 0 || (gap.count < 0 && !won);
      const centerY = over ? 214 : 381;
      const resultY = over ? 270 : 421;
      cards('reveal', reveal, centerY, over ? 96 : 58, !over);
      if (bettor != null && stake > 0) {
        label('reveal_title', t('last_stake', {name: name(bettor, 14), stake}),
          15, over ? 151 : 328, 18, gold);
        const key = push ? (gap.count === 0 ? 'push_consecutive' : 'push_pair') :
          won ? (gap.count < 0 ? 'won_triple' : 'won_inside') : 'lost_outside';
        const change = won ? stake * gap.odds : stake;
        label('result', t(key, {change}), 15, resultY, 18,
          push ? ivory : won ? '#bef5bf' : '#ffb6a9');
      } else {
        label('reveal_title', t('last_reveal'), 15, over ? 151 : 328, 18, gold);
      }
    }

    return {scene, ...(move ? {make_move: move} : {})};
  },
};
