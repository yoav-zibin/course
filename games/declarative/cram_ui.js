const SIZE = 6;
const CELL = 64;

function center(index) {
  return {x: 50 + CELL * (index % SIZE), y: 124 + CELL * Math.floor(index / SIZE)};
}

function coordinate(index) {
  return 'ABCDEF'[index % SIZE] + (1 + Math.floor(index / SIZE));
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || [];
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && seat === turn && turn != null;
    const actions = active ? view.actions || [] : [];
    const partners = new Map();
    for (const move of actions) {
      for (const [from, to] of [[move.a, move.b], [move.b, move.a]]) {
        if (!partners.has(from)) partners.set(from, new Map());
        partners.get(from).set(to, move);
      }
    }

    let source = previous && previous.move_count === state.move_count && previous.seat === seat &&
      partners.has(previous.source) ? previous.source : null;
    let move;
    if (message.event?.type === 'tap') {
      const clicked = /^(select|point)_(\d+)$/.exec(message.event.id);
      if (clicked) {
        const cell = Number(clicked[2]);
        const option = partners.get(source)?.get(cell);
        if (clicked[1] === 'point') {
          move = option;
        } else if (partners.has(cell) && !option) {
          source = cell === source ? null : cell;
        }
      }
    }

    const scene = {pieces: [], labels: [], targets: []};
    const words = {...WORDS, ...state.strings};
    const t = (key, values = {}) => words[key].replace(/\{(\w+)\}/g, (token, field) => values[field] ?? token);
    const name = index => {
      const full = state.players?.[index]?.name || t('seat', {n: index + 1});
      let shown = '', width = 0;
      for (const character of full) {
        width += character.codePointAt(0) >= 0x2e80 ? 2 : 1;
        if (width > 19) return shown + '…';
        shown += character;
      }
      return shown;
    };
    const label = (id, text, x, y, font_size, color = '#f4f7ff') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, position, text) =>
      scene.pieces.push({id, type, board: 'board', position, ...(text ? {text} : {})});

    const winner = view.winner;
    const result = state.status === 'over' || winner != null || view.draw;
    const status = result
      ? winner == null ? t('board_finished') : t('board_wins', {name: name(winner)})
      : turn == null ? t('title') : t('board_wait', {name: name(turn)});
    const statusSeat = result ? winner : turn;
    if (statusSeat != null) {
      label('seat', statusSeat === 0 ? '●' : '◆', 18, 16, 20, statusSeat === 0 ? '#9fc3ff' : '#ffba96');
    }
    label('status', status, statusSeat == null ? 18 : 44, 13, 26);
    if (winner != null) {
      label('hint', t('no_pair'), 18, 52, 20, '#dce9ff');
    } else if (active) {
      label('hint', t(source == null ? 'start_pair' : 'finish_pair'), 18, 52, 20, '#dce9ff');
    }

    for (let axis = 0; axis < SIZE; axis++) {
      label('column_' + axis, 'ABCDEF'[axis], center(axis).x - 4, 74, 13, '#b8c6de');
      label('row_' + axis, String(axis + 1), 5, center(axis * SIZE).y - 6, 13, '#b8c6de');
    }

    const destinations = partners.get(source);
    for (let index = 0; index < SIZE * SIZE; index++) {
      const pos = center(index);
      const available = partners.has(index);
      const destination = destinations?.has(index);
      const selected = index === source;
      const type = selected ? 'selected'
        : destination ? 'destination' : available && source == null ? 'available' : 'square';
      piece('square_' + index, type, pos);
      if (destination || (available && source == null)) {
        piece('dot_' + index, destination ? 'destination_dot' : 'start_dot', pos);
      }
      if (available) {
        scene.targets.push({
          id: (destination ? 'point_' : 'select_') + index,
          board: 'board', position: pos,
          hit_area: {x: 0, y: 0, width: CELL - 2, height: CELL - 2},
          aria_label: t(selected ? 'clear_selection' : destination ? 'place_at' : 'start_at',
            {cell: coordinate(index)}),
          color: '#00000000'
        });
      }
    }

    const occupied = new Set();
    const placements = view.aux || [];
    for (let i = 0; i + 1 < placements.length; i += 2) {
      const a = placements[i], b = placements[i + 1];
      const first = center(a), second = center(b);
      const pos = {x: (first.x + second.x) / 2, y: (first.y + second.y) / 2};
      const orientation = b - a === 1 ? 'h' : 'v';
      if (i === placements.length - 2) piece('latest_' + a, 'rim_' + orientation, pos);
      const owner = board[a];
      piece('domino_' + a, 'p' + owner + '_' + orientation, pos, owner === 1 ? '●' : '◆');
      occupied.add(a);
      occupied.add(b);
    }
    // Imported snapshots can have occupied squares without placement records.
    board.forEach((owner, index) => {
      if (owner && !occupied.has(index)) {
        piece('occupied_' + index, 'p' + owner + '_cell', center(index), owner === 1 ? '●' : '◆');
      }
    });
    if (placements.length >= 2) {
      const a = placements[placements.length - 2], b = placements[placements.length - 1];
      label('last', t('last_pair', {a: coordinate(a), b: coordinate(b)}), 18, 488, 20, '#dce9ff');
    } else if (!result) {
      label('goal', t('goal'), 18, 488, 20, '#dce9ff');
    }
    return {
      scene, local_state: {move_count: state.move_count, seat, source},
      ...(move ? {make_move: move} : {})
    };
  }
};
