const SHAPES = { C: '○', T: '△', S: '□', P: '◇' };
const FILES = 'ABCDEFGH';
const squareName = i => FILES[i % 8] + (12 - Math.floor(i / 8));
const squarePosition = i => ({ x: 58 + i % 8 * 56, y: 205 + Math.floor(i / 8) * 48 });
const shortName = name => Array.from(name).length > 16
  ? Array.from(name).slice(0, 15).join('') + '…' : name;

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const actor = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && actor != null && actor === turn;
    const names = state.players.map(player => shortName(player.name));
    const strings = { ...WORDS, ...state.strings };
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const tap = event?.type === 'tap' ? event.id : '';
    const legal = new Map();
    for (const move of active ? view.options : []) {
      if (!legal.has(move.from)) legal.set(move.from, new Map());
      legal.get(move.from).set(move.to, move);
    }

    const key = state.move_count + ':' + actor;
    let source = previous?.key === key && legal.has(previous.source) ? previous.source : null;
    const picked = /^math_from_(\d+)$/.exec(tap);
    if (picked && legal.has(Number(picked[1]))) {
      const index = Number(picked[1]);
      source = source === index ? null : index;
    }
    if (tap === 'clear') source = null;
    const destinations = legal.get(source);
    const target = /^math_to_(\d+)$/.exec(tap);
    const move = target ? destinations?.get(Number(target[1])) : null;

    const scene = { pieces: [], labels: [], controls: [], targets: [] };
    const label = (id, text, x, y, font_size, color = '#fff1dc') => {
      scene.labels.push({ id, text, x, y, font_size, color });
    };
    const piece = (id, type, position, text) => {
      scene.pieces.push({ id, type, board: 'main', position, text, actions: [] });
    };
    const hit = (id, position, aria_label) => {
      scene.targets.push({ id, board: 'main', position, color: '#00000000', aria_label,
        hit_area: { x: -28, y: -24, width: 56, height: 48 } });
    };

    let status;
    if (state.status === 'over' || view.over) {
      status = view.winner != null ? t('wins', { name: names[view.winner] })
        : view.draw ? t('draw') : t('ended');
    } else if (state.replay) {
      status = t('replay');
    } else {
      status = t('turn', { name: names[turn ?? view.seat] });
    }
    label('status', status, 20, 12, 28, '#ffda89');

    names.forEach((name, seat) => {
      const x = 20 + seat * 242;
      const tint = seat === 0 ? '#ffd292' : '#c2daff';
      if (turn === seat && state.status === 'ongoing' && !view.over) {
        piece('turn_' + seat, 'turn_panel', { x: x + 111, y: 76 });
      }
      label('side_' + seat, (seat === 0 ? '● ' : '◆ ') + name, x + 10, 54, 22, tint);
      label('score_' + seat, t('score', { points: view.capv[seat], count: view.capn[seat] }),
        x + 10, 83, 17, tint);
    });

    const hint = active ? source == null ? t('choose_piece') : t('choose_square', {
      square: squareName(source), shape: SHAPES[view.cells[source][1]], value: view.cells[source].slice(2),
    }) : '';
    if (hint) label('hint', hint, 20, 123, 23);
    const last = view.last_move;
    for (let col = 0; col < 8; col++) label('col_' + col, FILES[col], 51 + col * 56, 158, 18);
    for (let row = 0; row < 12; row++) label('row_' + row, String(12 - row), 5, 195 + row * 48, 17);

    view.cells.forEach((value, i) => {
      const position = squarePosition(i);
      const option = destinations?.get(i);
      const selectable = legal.has(i);
      const tile = (i % 8 + Math.floor(i / 8)) % 2 ? 'square_light' : 'square_dark';
      piece('square_' + i, tile, position);
      if (last && (i === last.from || i === last.to)) piece('last_' + i, 'last_square', position);
      if (source === i) piece('selected_' + i, 'selected', position);
      if (i === last?.from) piece('origin_' + i, 'origin', position);
      if (option) piece('option_' + i, value ? 'capture' : 'destination', position);
      if (value) {
        const side = Number(value[0]);
        const shape = SHAPES[value[1]];
        const number = value.slice(2);
        piece('force_' + value, 'faction_' + side, position, number);
        label('shape_' + value, shape, position.x + 12, position.y - 20, 20,
          side === 0 ? '#401d10' : '#102c55');
        if (selectable) {
          piece('ready_' + i, 'ready', { x: position.x - 21, y: position.y - 15 });
          hit('math_from_' + i, position, t('piece_at', { square: squareName(i), shape, value: number }));
        }
      }
      if (option) {
        hit('math_to_' + i, position, t(value ? 'capture_at' : 'move_at', { square: squareName(i) }));
      }
    });

    if (last) {
      label('last_move', t('move_label', { from: squareName(last.from), to: squareName(last.to) }),
        20, 749, 22);
      if (last.count) {
        label('last_capture', t('captured', { points: last.points, count: last.count }), 188, 751, 19);
      }
    }
    label('remaining', t('remaining', { count: view.plies_left }), 20, 784, 19, '#d4c8d9');
    if (source != null) scene.controls.push({ id: 'clear', kind: 'button', label: t('clear') });
    if (move) return { scene, local_state: { key, source: null }, make_move: move };
    return { scene, local_state: { key, source } };
  },
};
