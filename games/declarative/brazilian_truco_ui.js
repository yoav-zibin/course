const ranks = ['4', '5', '6', '7', 'Q', 'J', 'K', 'A', '2', '3'];
const suits = { C: '♣', H: '♥', S: '♠', D: '♦' };
const stakes = [1, 3, 6, 9, 12];
const colors = ['#ffda9c', '#b3f0e7'];
const cardFace = card => card.slice(0, -1) + suits[card.slice(-1)];

const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const actor = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const over = state.status === 'over';
    const active = state.status === 'ongoing' && !state.replay && actor != null && actor === turn;
    const strings = { ...WORDS, ...state.strings };
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const names = state.players.map(p => {
      const characters = Array.from(p.name);
      return characters.length > 11 ? characters.slice(0, 10).join('') + '…' : p.name;
    });
    const scene = { pieces: [], labels: [], controls: [], targets: [] };
    const moves = new Map();
    const label = (id, text, x, y, font_size = 23, color = '#fff0d9') => {
      scene.labels.push({ id, text, x, y, font_size, color });
    };
    const piece = (id, type, x, y, text) => {
      scene.pieces.push({ id, type, board: 'main', position: { x, y }, text, actions: [] });
    };
    const card = (id, value, x, y, playable = false) => {
      const face = cardFace(value);
      if (playable) piece('edge_' + id, 'available', x, y);
      piece('card_' + id, /[♥♦]/.test(face) ? 'red' : 'dark', x, y, face);
      if (playable) {
        scene.targets.push({ id, board: 'main', position: { x, y }, color: '#00000000',
          aria_label: t('play_card', { card: face }),
          hit_area: { x: -41, y: -49, width: 82, height: 98 } });
        moves.set(id, { type: 'play', card: value });
      }
    };
    const button = (type, text) => {
      scene.controls.push({ id: type, kind: 'button', label: text });
      moves.set(type, { type });
    };

    label('title', t('title'), 20, 13, 32);
    if (!v.turned) return { scene };

    const status = over ? t(v.winner == null ? 'game_over' : 'team_win', { side: v.winner + 1 }) :
      active ? t(v.raise ? 'your_answer' : 'your_turn') :
      turn == null ? t('waiting_to_start') :
      t(v.raise ? 'waiting_answer' : 'waiting', { name: names[turn] });
    label('status', status, 20, 61, 25, '#ffda9c');
    for (const side of [0, 1]) {
      const x = 20 + side * 260;
      const members = names.slice(0, v.n).filter((_, seat) => seat % 2 === side);
      label('score_' + side, t('team_score', { side: side + 1, n: v.scores[side] }), x, 108, 24, colors[side]);
      members.forEach((name, i) => {
        const seat = side + i * 2;
        const takingTurn = !over && seat === turn;
        label('seat_' + seat, (takingTurn ? '▶ ' : '') + name + ' · ' +
          t('cards', { n: v.hand_counts[seat] }), x, 144 + i * 29, 20,
          takingTurn ? colors[side] : '#fff0d9');
      });
    }

    const trump = ranks[(ranks.indexOf(v.turned.slice(0, -1)) + 1) % ranks.length];
    label('round', t('round', { n: v.hand_no }), 20, 216);
    label('worth', t('worth', { n: v.value }), 278, 216);
    card('turned', v.turned, 63, 299);
    label('vira', t('vira'), 116, 267, 20);
    label('trump', t('trump', { rank: trump }), 116, 300, 23, '#ffda9c');

    const current = v.trick.length > 0;
    const previous = !current && v.tricks.length > 0 ? v.last_trick : null;
    const table = current ? v.trick : previous?.plays ?? [];
    label('trick', previous ? (previous.side < 0 ? t('trick_tie') :
      t('trick_winner', { side: previous.side + 1 })) : t('trick'), 20, 355);
    if (!table.length) label('lead_empty', t('no_cards'), 20, 398, 20);
    table.forEach((play, i) => {
      const x = 62 + i * 135;
      card('trick_' + i, play.card, x, 437);
      label('played_' + i, names[play.seat], x - 40, 489, 18, colors[play.seat % 2]);
    });

    if (v.last_hand) {
      const { side, points, how } = v.last_hand;
      const key = side == null ? 'tied_hand' : how === 'run' ? 'hand_run' : 'last_hand';
      label('hand_summary', t(key, { side: side + 1, n: points }), 20, 528, 21,
        side == null ? '#fff0d9' : colors[side]);
    }
    if (v.raise) {
      label('challenge', t('challenge', { name: names[v.raise.caller], n: v.raise.to }), 20, 562, 21, '#ffda9c');
    } else if (v.raise_log?.result === 'accepted') {
      label('accepted', t('accepted', { n: v.raise_log.value }), 20, 562, 21, '#ffda9c');
    }

    if (!over && v.hand.length) {
      const playable = active && !v.raise;
      label('hand', t(playable ? 'play_hint' : 'hand'), 20, 604);
      v.hand.forEach((value, i) => card('play_' + value, value, 63 + i * 106, 682, playable));
    }
    if (active && v.raise) {
      button('accept', t('accept', { n: v.raise.to }));
      button('run', t('run_for', { n: v.value }));
      if (v.raise.to < 12) button('raise', t('raise_to', { n: stakes[stakes.indexOf(v.raise.to) + 1] }));
    } else if (active && v.can_raise) {
      const next = stakes[stakes.indexOf(v.value) + 1];
      button('raise', t(next === 3 ? 'call_truco' : 'raise_to', { n: next }));
    }
    const move = event?.type === 'tap' ? moves.get(event.id) : null;
    return { scene, ...(move ? { make_move: move } : {}) };
  },
};
