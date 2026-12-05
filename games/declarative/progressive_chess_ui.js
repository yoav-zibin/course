const UNIT = 69;
const BOARD = 'board_0';
const coordinate = square => 'abcdefgh'[square % 8] + (Math.floor(square / 8) + 1);
const position = square => ({x: (square % 8 + 0.5) * UNIT, y: (7.5 - Math.floor(square / 8)) * UNIT});
const pieceId = square => `man_0_${square}`;
const targetId = square => `to_0_${square}`;
const promotionKeys = {Q: 'queen', R: 'rook', B: 'bishop', N: 'knight'};

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const strings = {...WORDS, ...state.strings};
    const text = (key, values = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token);
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && seat === turn && seat != null;
    const board = view.board || [];
    const offered = active ? view.options || [] : [];
    const pass = offered.find(move => move.from === move.to);
    const moves = offered.filter(move => move.from !== move.to);
    const bySource = new Map();
    for (const move of moves) {
      if (!bySource.has(move.from)) bySource.set(move.from, []);
      bySource.get(move.from).push(move);
    }
    const choices = (from, to) => (bySource.get(from) || []).filter(move => move.to === to);
    const current = active && previous?.seat === seat && previous.count === state.move_count;
    let source = current && bySource.has(previous.source) ? previous.source : null;
    let destination = source != null ? previous.destination : null;
    if (!choices(source, destination).length) destination = null;

    let makeMove;
    const stage = (from, to) => {
      const options = choices(from, to);
      if (options.length === 1) makeMove = options[0];
      if (options.length > 1) {
        source = from;
        destination = to;
      }
    };
    const event = active ? message.event : null;
    const pieceEvent = /^man_0_(\d+)$/.exec(event?.id);
    const targetEvent = /^to_0_(\d+)$/.exec(event?.type === 'drop' ? event.target_id : event?.id);
    if (event?.type === 'tap') {
      if (event.id === 'pass') {
        makeMove = pass;
      } else if (event.id === 'reset') {
        source = destination = null;
      } else if (pieceEvent && destination == null && bySource.has(Number(pieceEvent[1]))) {
        const point = Number(pieceEvent[1]);
        source = source === point ? null : point;
      } else if (targetEvent && destination == null) {
        stage(source, Number(targetEvent[1]));
      } else if (event.id.startsWith('choose_')) {
        makeMove = choices(source, destination).find(move => event.id === 'choose_' + move.promo);
      }
    } else if (event?.type === 'drop' && pieceEvent && targetEvent && destination == null) {
      stage(Number(pieceEvent[1]), Number(targetEvent[1]));
    }
    if (makeMove) source = destination = null;

    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#fff4e5') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const mark = (id, type, point) =>
      scene.pieces.push({id, type, board: BOARD, position: position(point), actions: []});
    const isCapture = move => board[move.to] !== '.' ||
      (board[move.from].toUpperCase() === 'P' && move.from % 8 !== move.to % 8);
    const control = (id, key, values) =>
      scene.controls.push({id, kind: 'button', label: text(key, values)});
    const sideName = index => text(index === 0 ? 'white' : 'black');
    let headline = 'board_finished';
    let values;
    if (state.status === 'over' || view.over) {
      if (view.winner != null) {
        headline = 'mate';
        values = {side: sideName(view.winner)};
      } else if (view.draw) {
        headline = view.finish || 'board_draw';
      }
    } else if (turn != null) {
      headline = active ? 'your_turn' : 'side_turn';
      values = {side: sideName(turn)};
    }
    label('turn', text(headline, values), 22, 5, 26);
    if (state.status === 'ongoing' && !view.over && turn != null) {
      const length = view.series_length;
      label('series', text('series_progress', {move: length - view.sub + 1, total: length}), 22, 36, 22);
      const checked = view.check_square != null;
      let prompt;
      if (destination != null) prompt = 'choose_promotion';
      else if (checked && (view.sub === length || view.sub === 1)) prompt = 'answer_check';
      else if (pass) prompt = 'forced_pass';
      else if (checked) prompt = 'restore_safety';
      else if (active) prompt = source != null ? 'choose_destination' :
        view.sub === 1 && length > 1 ? 'last_in_series' : 'choose_piece';
      if (prompt) label('prompt', text(prompt), 22, 65, 19, checked ? '#ffb0a9' : '#ffdd94');
    }

    const playable = destination == null && !makeMove;
    const destinations = new Set(playable ? (bySource.get(source) || []).map(move => move.to) : []);
    const dropTargets = new Map();
    for (const move of playable ? moves : []) {
      dropTargets.set(move.to, isCapture(move) || dropTargets.get(move.to) || false);
    }
    for (const [point, capture] of dropTargets) {
      // Transparent drop zones support dragging an unselected piece. A
      // rectangular outline is only drawn for the selected piece's moves.
      const geometry = destinations.has(point)
        ? {hit_area: {x: -UNIT / 2, y: -UNIT / 2, width: UNIT, height: UNIT}}
        : {hit_shape: {kind: 'line', from: {x: -2, y: 0}, to: {x: 2, y: 0}, width: 64}};
      scene.targets.push({id: targetId(point), board: BOARD, position: position(point),
        ...geometry, color: '#00000000',
        aria_label: text(capture ? 'chess_capture' : 'chess_destination', {square: coordinate(point)})});
    }
    for (const [point, value] of board.entries()) {
      const landed = view.last_move?.to === point || view.last_move?.from === point;
      if (landed) mark(`recent_${point}`, 'recent', point);
      if (point === source || point === destination) mark(`selected_${point}`, 'selected', point);
      if (point === view.check_square) mark(`check_${point}`, 'checked', point);
      if (destinations.has(point)) {
        mark(`hint_${point}`, dropTargets.get(point) ? 'capture_hint' : 'move_hint', point);
      }

      if (value === '.') continue;
      const token = value.toUpperCase();
      const side = value === token ? 'white' : 'black';
      const options = playable ? bySource.get(point) : null;
      const pos = position(point);
      scene.pieces.push({id: pieceId(point), type: 'chess_piece', board: BOARD,
        position: pos, asset: `${side}_${'.PNBRQK'.indexOf(token)}`,
        aria_label: text('chess_origin', {square: coordinate(point)}),
        ...(options ? {actions: ['tap', 'move'], selected: source === point,
          move_targets: [...new Set(options.map(move => targetId(move.to)))]} : {actions: []})});
      if (options && source !== point) {
        scene.pieces.push({id: `ready_${point}`, type: 'ready', board: BOARD, actions: [],
          position: {x: pos.x + 24, y: pos.y + 24}});
      }
    }

    for (let index = 0; index < 8; index++) {
      label(`file_${index}`, 'abcdefgh'[index], 25 + position(index).x - 4, 651, 17);
      label(`rank_${index}`, String(8 - index), 6, 93 + (index + 0.5) * UNIT - 9, 17);
    }

    const last = view.last_move;
    if (last) label('last_move', text(last.from === last.to ? 'last_pass' : 'last_move', {
      side: sideName(last.seat), from: coordinate(last.from), to: coordinate(last.to),
    }), 22, 676, 21);
    if (!makeMove) {
      if (pass) control('pass', 'pass');
      for (const move of choices(source, destination)) {
        control('choose_' + move.promo, 'chess_promote', {piece: text(promotionKeys[move.promo])});
      }
      if (source != null) control('reset', 'chess_reset');
    }
    return {
      scene, local_state: {seat, count: state.move_count, source, destination},
      ...(makeMove ? {make_move: makeMove} : {}),
    };
  },

  getLastMoveAnimations(view) {
    const last = view.last_move;
    if (!last || last.from === last.to) return [];
    return [{piece_id: pieceId(last.to), path: [last.from, last.to].map(square => ({
      board: BOARD, position: position(square),
    }))}];
  },
};
