const SIDES = [
  {type: 'red_pawn', name: 'red', arrow: '↑', color: '#ffab9e'},
  {type: 'blue_pawn', name: 'blue', arrow: '↓', color: '#9ddcff'},
];

const pointAt = cell => ({x: 88 + (cell % 3) * 92, y: 142 + Math.floor(cell / 3) * 92});
const coordinate = cell => 'abc'[cell % 3] + (3 - Math.floor(cell / 3));

function endReason(view) {
  const winner = view.winner;
  const goalRow = winner === 0 ? view.board.slice(0, 3) : view.board.slice(6, 9);
  if (goalRow.includes(winner + 1)) return 'won_far_row';
  return view.board.includes(2 - winner) ? 'won_blocked' : 'won_capture';
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || [];
    const turn = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && Number.isInteger(seat) && seat === turn;
    const actions = active ? view.actions || [] : [];
    const sources = new Set(actions.map(action => action.a));
    let selected = previous?.seat === seat && previous.move_count === state.move_count &&
      sources.has(previous.selected) ? previous.selected : null;

    const event = message.event;
    let move;
    if (active && event?.type === 'tap') {
      const cell = /^[0-8]$/.test(event.id?.slice(-1)) ? Number(event.id.slice(-1)) : -1;
      if (event.id === `select_${cell}` && sources.has(cell)) {
        selected = selected === cell ? null : cell;
      } else if (event.id === `land_${cell}`) {
        move = actions.find(action => action.a === selected && action.b === cell);
      }
    }
    const destinations = new Set(actions.filter(action => action.a === selected).map(action => action.b));
    const strings = {...WORDS, ...state.strings};
    const t = (key, parts = {}) => strings[key].replace(/\{(\w+)\}/g, (token, word) => parts[word] ?? token);
    const name = index => {
      const chars = Array.from(state.players?.[index]?.name || t(SIDES[index].name));
      return chars.length > 15 ? chars.slice(0, 14).join('') + '…' : chars.join('');
    };
    const scene = {pieces: [], targets: [], labels: []};
    const piece = (id, type, position, extra = {}) =>
      scene.pieces.push({id, type, board: 'board', position, actions: [], ...extra});
    const label = (id, text, x, y, font_size, color = '#f8f4ef') =>
      scene.labels.push({id, text, x, y, font_size, color});

    const winner = state.status === 'over' ? SIDES[view.winner] : null;
    if (winner) {
      label('status', t('board_wins', {name: name(view.winner)}), 25, 13, 23, winner.color);
      label('hint', t(endReason(view)), 25, 44, 17);
    } else if (state.status === 'over') {
      label('status', t('board_finished'), 25, 13, 23);
    } else if (SIDES[turn]) {
      const side = SIDES[turn];
      const status = t(active ? 'board_turn' : 'move_turn', {name: name(turn)});
      label('status', `${side.arrow}  ${status}`, 25, 13, 23, side.color);
      if (active) label('hint', t(selected === null ? 'pick_pawn' : 'pick_square'), 25, 44, 17);
    }
    label('blue', `${t('blue')} ↓`, 40, 73, 17, SIDES[1].color);
    label('red', `${t('red')} ↑`, 227, 73, 17, SIDES[0].color);

    for (let cell = 0; cell < 9; cell++) {
      const mark = board[cell];
      const position = pointAt(cell);
      const source = sources.has(cell);
      const destination = destinations.has(cell);
      const last = view.last_move;
      piece(`square_${cell}`, cell % 2 === 0 ? 'light_square' : 'dark_square', position);
      if (last?.from === cell || last?.to === cell) piece(`recent_${cell}`, 'recent', position);
      if (source) piece(`choice_${cell}`, selected === cell ? 'selected' : 'source', position);
      if (mark) {
        const side = SIDES[mark - 1];
        piece(`pawn_${cell}`, side.type, position, {text: '♟',
          aria_label: t('pawn_at', {side: t(side.name), cell: coordinate(cell)})});
      }
      if (destination) piece(`destination_${cell}`, mark ? 'capture' : 'landing', position);
      if (source || destination) {
        const key = destination ? (mark ? 'capture_at' : 'advance_at') :
          selected === cell ? 'clear_pawn' : 'select_pawn';
        scene.targets.push({
          id: `${destination ? 'land' : 'select'}_${cell}`, board: 'board', position,
          hit_area: {x: -44, y: -44, width: 88, height: 88},
          color: '#00000000', aria_label: t(key, {cell: coordinate(cell)}),
        });
      }
      label(`coord_${cell}`, coordinate(cell), position.x - 37, position.y + 22, 14, '#dfebef');
    }

    const last = view.last_move;
    if (last) {
      label('last_move', t(last.capture ? 'last_capture' : 'last_step',
        {from: coordinate(last.from), to: coordinate(last.to)}), 25, 393, 17, '#dfc9f4');
    }

    return {scene, local_state: {selected, seat: seat ?? null, move_count: state.move_count},
      ...(move ? {make_move: move} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view.last_move;
    if (!last) return null;
    return [{
      piece_id: `pawn_${last.to}`,
      path: [last.from, last.to].map(cell => ({board: 'board', position: pointAt(cell)})),
    }];
  },
};
