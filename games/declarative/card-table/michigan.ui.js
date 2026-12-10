const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['♣', '♦', '♥', '♠'];
const SUIT_KEYS = ['clubs', 'diamonds', 'hearts', 'spades'];
const SOURCE_STRINGS = {
  "title": "Michigan",
  "server_message_1": "game over",
  "server_message_2": "not your turn",
  "server_message_3": "illegal card",
  "server_message_4": "you have a playable card",
  "server_message_5": "bad move",
  "seat": "Player {seat}",
  "seat_count": "{player} · Cards left: {count}",
  "turn": "{player} to play",
  "winner": "{player} wins",
  "ended": "Match ended",
  "waiting": "Waiting for players",
  "empty_win": "The winner emptied their hand.",
  "history": "Move history",
  "blocked": "No playable cards.",
  "open_seven": "Play a highlighted 7.",
  "play_highlight": "Play a highlighted card.",
  "goal": "First to empty their hand wins.",
  "pass": "Pass",
  "pass_move": "Pass your turn",
  "played": "{player} played {card}",
  "passed": "{player} passed",
  "opens_with_seven": "Each suit starts with a 7.",
  "card": "{rank} of {suit}",
  "play_card": "Play {card}",
  "next_rank": "Open spot for {card}",
  "hand": "Your hand · {count}",
  "clubs": "clubs",
  "diamonds": "diamonds",
  "hearts": "hearts",
  "spades": "spades"
};

function cardText(card) {
  return RANKS[card % 13] + SUITS[Math.floor(card / 13)];
}

function shorten(text, limit) {
  const chars = Array.from(text);
  return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : text;
}

const gameUI = {
  reduce(message) {
    const m = message.type === 'ui_event' ? message.state_changed : message;
    const view = m.view || m.state || {};
    const strings = { ...SOURCE_STRINGS, ...m.strings };
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, field) => String(values[field] ?? ''));
    const done = m.status === 'over' || view.done;
    const active = m.status === 'ongoing' && !done && !m.replay &&
      Number.isInteger(view.turn) && m.acting_for_player_index === view.turn;
    const legal = active ? view.legal || [] : [];
    const canPass = active && legal.length === 0;
    const hand = (view.hand || []).slice().sort((a, b) => a - b);
    const rows = view.rows || [];
    const counts = view.counts || [];
    const pieces = [], labels = [];
    const light = '#f5faf6', muted = '#b8d4cb', gold = '#ffe19d';
    const name = seat => {
      const player = (m.players || [])[seat];
      return player?.name || player?.display_name || t('seat', { seat: seat + 1 });
    };
    const label = (id, text, x, y, size, color = light) =>
      labels.push({ id, text, x, y, font_size: size, color });
    const piece = (id, type, text, x, y, aria, enabled = false) =>
      pieces.push({ id, type, board: 'table', position: { x, y }, text, aria_label: aria,
        actions: enabled ? ['tap'] : [] });

    const winner = view.winner;
    const turn = Number.isInteger(view.turn) ? view.turn : (m.turn_of_player_indices || [])[0];
    const status = done ? Number.isInteger(winner)
      ? t('winner', { player: shorten(name(winner), 20) }) : t('ended')
      : Number.isInteger(turn) ? t('turn', { player: shorten(name(turn), 20) }) : t('waiting');
    label('turn', status, 16, 17, 27, gold);
    const isOpening = rows.length > 0 && rows.every(row => row.low === null);
    const hint = done ? (counts[winner] === 0 ? t('empty_win') : '')
      : m.replay ? t('history')
      : active ? t(canPass ? 'blocked' : isOpening ? 'open_seven' : 'play_highlight')
      : t('goal');
    if (hint) label('hint', hint, 16, 51, 21);
    if (canPass) piece('pass', 'pass', t('pass'), 509, 42, t('pass_move'), true);

    counts.forEach((count, seat) => {
      const marker = done ? winner === seat : turn === seat;
      piece('seat-' + seat, marker ? 'seat-active' : 'seat', shorten(name(seat), 8) + ' · ' + count,
        78 + (seat % 4) * 148, 89 + Math.floor(seat / 4) * 28,
        t('seat_count', { player: name(seat), count }));
    });
    const last = view.last_move;
    if (last) {
      const player = shorten(name(last.seat), 16);
      label('last-move', Number.isInteger(last.card)
        ? t('played', { player, card: cardText(last.card) }) : t('passed', { player }), 16, 134, 22, light);
    } else if (isOpening) {
      label('last-move', t('opens_with_seven'), 16, 134, 21, muted);
    }

    const xFor = rank => 58 + (rank - 1) * 42.5;
    RANKS.forEach((rank, index) =>
      label('rank-' + index, rank, xFor(index + 1) - (rank.length === 2 ? 10 : 5), 163, 17, index === 6 ? gold : muted));
    rows.forEach((row, suit) => {
      const y = 200 + suit * 35;
      const color = suit === 1 || suit === 2 ? 'red' : 'black';
      label('suit-' + suit, SUITS[suit], 15, y - 13, 26, color === 'red' ? '#ffacb3' : light);
      for (let rank = 1; rank <= 13; rank++) {
        const card = suit * 13 + rank - 1;
        const played = row.low !== null && rank >= row.low && rank <= row.high;
        const next = row.low === null ? rank === 7 : rank === row.low - 1 || rank === row.high + 1;
        const x = xFor(rank);
        const cardName = t('card', { rank: RANKS[rank - 1], suit: t(SUIT_KEYS[suit]) });
        if (played) {
          piece('hand-' + card, (last?.card === card ? 'last-' : 'table-') + color,
            RANKS[rank - 1], x, y, cardName);
        } else if (!done && next) {
          piece('next-' + card, 'next', RANKS[rank - 1], x, y, t('next_rank', { card: cardName }));
        }
      }
    });

    const hasSeat = active || (Number.isInteger(m.my_player_index) && m.my_player_index >= 0) || hand.length > 0;
    if (hasSeat) label('hand', t('hand', { count: hand.length }), 16, 323, 24);
    hand.forEach((card, index) => {
      const suit = Math.floor(card / 13);
      const color = suit === 1 || suit === 2 ? 'red' : 'black';
      const enabled = legal.includes(card);
      const cardName = t('card', { rank: RANKS[card % 13], suit: t(SUIT_KEYS[suit]) });
      piece('hand-' + card, (enabled ? 'play-' : 'hand-') + color, cardText(card),
        51 + (index % 7) * 83, 387 + Math.floor(index / 7) * 77,
        enabled ? t('play_card', { card: cardName }) : cardName, enabled);
    });

    const result = { scene: { pieces, labels, controls: [], targets: [] }, local_state: {} };
    if (active && message.type === 'ui_event' && message.event.type === 'tap') {
      const id = message.event.id;
      const card = legal.find(option => id === 'hand-' + option);
      if (card !== undefined) result.make_move = { card };
      else if (canPass && id === 'pass') result.make_move = { pass: true };
    }
    return result;
  }
};
