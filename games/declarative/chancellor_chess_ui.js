const BOARD = 'board_0';
const SIZE = 9;
const CELL = 61;
const BOARD_X = 25;
const BOARD_Y = 95;
const PIECES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king', 'chancellor'];
const point = square => ({x: (square % SIZE + 0.5) * CELL, y: (Math.floor(square / SIZE) + 0.5) * CELL});
const squareName = square => 'abcdefghi'[square % SIZE] + (SIZE - Math.floor(square / SIZE));
const sourceId = square => 'from_0_' + square;
const targetId = square => 'to_0_' + square;

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || [];
    const actor = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay &&
      state.turn_of_player_indices?.includes(actor);
    const moves = active ? (view.legal || []) : [];
    const fromSquares = new Set(moves.map(move => move.from));
    const sameTurn = active && previous?.count === state.move_count && previous?.actor === actor;
    let selected = sameTurn && fromSquares.has(previous.from) ? previous.from : null;
    let destination = selected === null ? null : previous.to;
    const choices = (from, to) => moves.filter(move => move.from === from && move.to === to);
    const event = active ? message.event : null;
    const source = /^from_0_(\d+)$/.exec(event?.id || '');
    const target = /^to_0_(\d+)$/.exec(event?.type === 'drop' ? event.target_id : event?.id || '');
    let makeMove;

    if (event?.type === 'tap' && source && fromSquares.has(Number(source[1]))) {
      const square = Number(source[1]);
      selected = selected === square ? null : square;
      destination = null;
    } else if (event?.type === 'tap' && event.id === 'reset') {
      selected = null;
      destination = null;
    } else if (target && (event?.type === 'tap' || (event?.type === 'drop' && source))) {
      const from = event.type === 'drop' ? Number(source[1]) : selected;
      const to = Number(target[1]);
      const available = choices(from, to);
      if (available.length === 1) {
        makeMove = available[0];
      } else if (available.length > 1) {
        selected = from;
        destination = to;
      }
    } else if (event?.type === 'tap' && destination != null) {
      const promotion = /^choose_(\d+)$/.exec(event.id);
      if (promotion) makeMove = choices(selected, destination)[Number(promotion[1])];
    }
    if (makeMove) {
      selected = null;
      destination = null;
    }

    const words = {...WORDS, ...state.strings};
    const text = (key, args = {}) => (words[key] || key).replace(/\{(\w+)\}/g,
      (placeholder, field) => args[field] ?? placeholder);
    const side = seat => text(seat === 0 ? 'white' : 'black');
    const scene = {pieces: [], labels: [], paths: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#fff1dc') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const control = (id, value) => scene.controls.push({id, label: value, kind: 'button'});
    const mark = (id, type, square, extra = {}) =>
      scene.pieces.push({id, type, board: BOARD, position: point(square), actions: [], ...extra});
    const outline = (id, square, color, inset, width) => {
      const pos = point(square);
      const x = BOARD_X + pos.x - CELL / 2 + inset;
      const y = BOARD_Y + pos.y - CELL / 2 + inset;
      const end = CELL - 2 * inset;
      scene.paths.push({id, color, width, points: [
        {x, y}, {x: x + end, y}, {x: x + end, y: y + end}, {x, y: y + end}, {x, y},
      ]});
    };

    const winner = view.winners?.[0];
    const turn = state.turn_of_player_indices?.[0] ?? view.seat;
    if (state.status === 'over') {
      label('status', winner != null ? text('mate', {side: side(winner)}) :
        text(view.over ? 'board_draw' : 'board_finished'), 25, 21, 29);
    } else if (state.status === 'ongoing' && turn != null) {
      label('status', text(active ? 'your_turn' : 'side_turn', {side: side(turn)}), 25, 15, 29);
      if (view.check) label('check', text('check', {side: side(turn)}), 25, 47, 21, '#ffc2ba');
      if (active) label('instruction', text(destination != null ? 'promotion' :
        selected != null ? 'choose_square' : 'choose_piece'), 25, view.check ? 70 : 53, 21);
    }
    if (view.last) {
      for (const [name, square] of Object.entries(view.last)) outline('last_' + name, square, '#f6c86a', 2, 4);
      label('last', text('last_move', {from: squareName(view.last.from), to: squareName(view.last.to)}), 25, 671, 21);
    }
    for (let i = 0; i < SIZE; i++) {
      label('file_' + i, 'abcdefghi'[i], BOARD_X + (i + 0.5) * CELL - 5, 648, 17);
      label('rank_' + i, String(SIZE - i), 6, BOARD_Y + (i + 0.5) * CELL - 10, 17);
    }

    const enabled = destination == null ? moves : [];
    const drops = new Set(enabled.map(move => move.to));
    for (const square of drops) {
      scene.targets.push({id: targetId(square), board: BOARD, position: point(square),
        hit_area: {x: -(CELL - 2) / 2, y: -(CELL - 2) / 2, width: CELL - 2, height: CELL - 2}, color: '#00000000',
        aria_label: text('chess_destination', {square: squareName(square)})});
    }
    const hints = new Set(enabled.filter(move => move.from === selected).map(move => move.to));
    for (const [square, value] of board.entries()) {
      if (square === selected || square === destination) outline('selected_' + square, square, '#fff1a1', 5, 5);
      if (view.check && value === (view.seat === 0 ? 6 : -6)) {
        outline('checked_king', square, '#ff9a94', 8, 5);
      }
      if (hints.has(square)) {
        if (value) outline('capture_' + square, square, '#9ff7de', 7, 5);
        else mark('hint_' + square, 'hint', square);
      }
      if (!value) continue;
      const kind = Math.abs(value);
      const color = value > 0 ? 'white' : 'black';
      const movesHere = [...new Set(enabled.filter(move => move.from === square).map(move => targetId(move.to)))];
      const name = text(PIECES[kind]);
      mark(sourceId(square), kind === 7 ? color + '_fairy' : 'chess_piece', square, {
        ...(kind === 7 ? {text: 'C'} : {asset: color + '_' + kind}),
        aria_label: text('named_piece', {side: side(value > 0 ? 0 : 1), piece: name, square: squareName(square)}),
        actions: movesHere.length ? ['tap', 'move'] : [],
        ...(movesHere.length ? {move_targets: movesHere} : {}),
      });
      if (movesHere.length && selected == null) {
        const pos = point(square);
        mark('available_' + square, 'available', square, {position: {x: pos.x + 22, y: pos.y + 22}, z: 1});
      }
    }
    if (destination != null) choices(selected, destination).forEach((move, index) =>
      control('choose_' + index, text('chess_promote', {piece: text(PIECES[move.promote])})));
    if (selected != null) control('reset', text('chess_reset'));
    return {scene, local_state: {count: state.move_count, actor, from: selected, to: destination},
      ...(makeMove ? {make_move: makeMove} : {})};
  }
};
