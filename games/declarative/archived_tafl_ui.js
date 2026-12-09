const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const {size, unit, marked, throne} = BOARD;
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay &&
      state.turn_of_player_indices?.includes(seat);
    const moves = active ? (view.actions || view.options || []) : [];
    const origins = new Set(moves.map(move => move.from));
    const local = {turn: state.move_count, seat, source: null};
    if (previous?.turn === local.turn && previous?.seat === seat && origins.has(previous.source)) {
      local.source = previous.source;
    }
    let makeMove;
    const event = active && message.event?.type === 'tap' && /^(from|to)_(\d+)$/.exec(message.event.id);
    if (event) {
      const point = Number(event[2]);
      if (event[1] === 'from' && origins.has(point)) {
        local.source = point === local.source ? null : point;
      } else if (event[1] === 'to') {
        makeMove = moves.find(move => move.from === local.source && move.to === point);
      }
    }

    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const position = point => ({x: (point % size + 0.5) * unit,
      y: (Math.floor(point / size) + 0.5) * unit});
    const coordinate = point => String.fromCharCode(97 + point % size) + (size - Math.floor(point / size));
    const scene = {pieces: [], labels: [], targets: []};
    const label = (id, text, x, y, font_size = 20, color = '#f4e9d7') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, point, text) =>
      scene.pieces.push({id, type, board: 'board', position: position(point), ...(text ? {text} : {})});
    label('title', text('title'), 22, 16, 30);
    const name = state.players?.[state.turn_of_player_indices?.[0]]?.name;
    const winner = state.players?.[view.winner]?.name;
    if (state.status === 'over') {
      label('status', winner ? text('board_wins', {name: winner}) : text(view.draw ? 'board_draw' : 'board_finished'), 22, 55);
    } else if (active || name) {
      label('status', active ? text('board_turn') : text('board_wait', {name}), 22, 55);
    }
    for (const point of marked) piece(`escape_${point}`, 'escape', point);
    if (throne !== null) piece('throne', 'throne', throne, BOARD.preset === 'knights' ? '◎' : '◇');
    for (let col = 0; col < size; col++) {
      label(`file_${col}`, String.fromCharCode(97 + col), 22 + col * unit + unit / 2 - 4, 99 + size * unit, 13);
    }
    const destinations = new Set(moves.filter(move => move.from === local.source).map(move => move.to));
    for (const [point, value] of (view.board || []).entries()) {
      const target = destinations.has(point);
      const origin = origins.has(point);
      if (local.source === point) piece(`focus_${point}`, 'focus', point);
      if (target) piece(`hint_${point}`, 'hint', point);
      if (value) {
        const leader = BOARD.preset === 'dux' && value >= 3;
        const type = leader ? value === 3 ? 'attack' : 'guard' : ['empty', 'attack', 'guard', 'king'][value];
        const symbol = BOARD.preset === 'knights' ? '♞' : leader ? 'D' : ['', '●', '◆', '♛'][value];
        piece(`piece_${point}`, type, point, symbol);
      }
      if (origin || target) scene.targets.push({id: `${target ? 'to' : 'from'}_${point}`,
        board: 'board', position: position(point), hit_area: {x: 0, y: 0, width: unit - 1, height: unit - 1},
        color: '#00000000', aria_label: text(target ? 'tafl_to' : 'tafl_from', {square: coordinate(point)})});
    }
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
