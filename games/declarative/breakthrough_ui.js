const SIZE = 8;
const CELL = 60;
const COLORS = ['#f5ce93', '#afd6e6'];
const MARKS = ['●', '◆'];
const PAWNS = ['gold_pawn', 'blue_pawn'];
const point = index => ({
  x: 54 + index % SIZE * CELL,
  y: 124 + Math.floor(index / SIZE) * CELL,
});
const square = index => 'abcdefgh'[index % SIZE] + (SIZE - Math.floor(index / SIZE));

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || [];
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      Number.isInteger(turn) && turn === state.acting_for_player_index;
    const moves = active ? view.options || [] : [];
    const sources = new Set(moves.map(move => move.from));
    const local = {turn: state.move_count, seat: turn, source: null};

    if (previous?.turn === local.turn && previous?.seat === local.seat &&
        sources.has(previous.source)) local.source = previous.source;

    let makeMove;
    if (active && message.event?.type === 'tap') {
      const id = message.event.id;
      const source = /^source_(\d+)$/.exec(id);
      const target = /^to_(\d+)$/.exec(id);
      if (source && sources.has(Number(source[1]))) {
        const index = Number(source[1]);
        local.source = local.source === index ? null : index;
      } else if (target) {
        makeMove = moves.find(move => move.from === local.source && move.to === Number(target[1]));
      }
    }

    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const name = seat => {
      const fallback = text(seat === 0 ? 'gold' : 'blue');
      const characters = Array.from(state.players?.[seat]?.name || fallback);
      return characters.length > 18 ? characters.slice(0, 17).join('') + '…' : characters.join('');
    };
    const scene = {pieces: [], targets: [], paths: [], labels: []};
    const label = (id, value, x, y, font_size, color = '#f7f1e2') =>
      scene.labels.push({id, text: value, x, y, color, font_size});
    const piece = (id, type, position, extra = {}) =>
      scene.pieces.push({id, type, board: 'board', position, actions: [], ...extra});
    const target = (id, position, aria_label) => scene.targets.push({
      id, board: 'board', position, aria_label, color: '#00000000',
      hit_area: {x: -29, y: -29, width: 58, height: 58},
    });

    const last = view.last_move;
    const winner = view.winner;
    const finished = view.over || state.status === 'over';
    if (finished && Number.isInteger(winner)) {
      const rival = 2 - winner;
      const goalRow = winner === 0 ? board.slice(0, SIZE) : board.slice(-SIZE);
      const reason = goalRow.includes(winner + 1) ? 'won_goal' :
        board.includes(rival) ? 'won_blocked' : 'won_capture';
      label('status', text('board_wins', {name: name(winner)}), 24, 12, 28, COLORS[winner]);
      label('hint', text(reason), 24, 48, 22);
    } else if (finished) {
      label('status', text(view.draw ? 'board_draw' : 'board_finished'), 24, 12, 28);
    } else if (state.replay) {
      label('status', text('history'), 24, 12, 28);
    } else if (Number.isInteger(turn)) {
      label('status', text('turn', {mark: MARKS[turn], name: name(turn)}), 24, 12, 28, COLORS[turn]);
      const hint = !active ? 'goal_hint' : local.source === null ? 'select_hint' : 'destination_hint';
      label('hint', text(hint), 24, 48, 22);
    }

    label('gold_goal', text('gold_goal'), 24, 75, 17, COLORS[0]);
    label('blue_goal', text('blue_goal'), 24, 580, 17, COLORS[1]);
    for (const [index, y] of [92, 576].entries()) {
      scene.paths.push({
        id: `goal_${index}`, points: [{x: 24, y}, {x: 504, y}], color: COLORS[index], width: 4,
      });
    }
    const destinations = new Set(moves.filter(move => move.from === local.source).map(move => move.to));
    for (let index = 0; index < SIZE * SIZE; index++) {
      const position = point(index);
      const row = Math.floor(index / SIZE);
      const col = index % SIZE;
      const value = board[index] || 0;
      const destination = destinations.has(index);
      const isLast = last?.from === index || last?.to === index;
      const tile = (row + col) % 2 === 0 ? 'tile_light' : 'tile_dark';
      const cell = index === local.source ? 'selected' :
        destination && value ? 'capture' : isLast ? 'last' : tile;
      piece(`square_${index}`, cell, position);
      if (value) {
        if (sources.has(index) && index !== local.source) piece(`source_ring_${index}`, 'source_ring', position);
        piece(`pawn_${index}`, PAWNS[value - 1], position, {text: MARKS[value - 1]});
      } else if (destination) {
        piece(`step_${index}`, 'step', position);
      }
      if (destination) {
        target(`to_${index}`, position, text(value ? 'capture_at' : 'move_to', {square: square(index)}));
      }
      if (sources.has(index)) {
        target(`source_${index}`, position, text(index === local.source ? 'deselect' : 'select_pawn', {square: square(index)}));
      }
      if (col === 0) label(`rank_${row}`, String(SIZE - row), 7, position.y - 9, 15);
      if (row === SIZE - 1) label(`file_${col}`, 'abcdefgh'[col], position.x - 4, 601, 15);
    }
    if (last) {
      label('last_move', text(last.capture ? 'last_capture' : 'last_move',
        {from: square(last.from), to: square(last.to)}), 24, 624, 19);
    }
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view.last_move;
    if (!last) return [];
    return [{
      piece_id: `pawn_${last.to}`,
      path: [last.from, last.to].map(index => ({board: 'board', position: point(index)})),
    }];
  },
};
