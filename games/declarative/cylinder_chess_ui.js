const UNIT = 69;
const BOARD = 'board_0';
const coordinate = square => 'abcdefgh'[square % 8] + (Math.floor(square / 8) + 1);
const position = square => ({x: (square % 8 + 0.5) * UNIT, y: (7.5 - Math.floor(square / 8)) * UNIT});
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
    const moves = active ? view.options || [] : [];
    const origins = new Set(moves.map(move => move.from));
    const current = active && previous?.seat === seat && previous.count === state.move_count;
    let source = current && origins.has(previous.source) ? previous.source : null;
    let destination = source != null ? previous.destination : null;
    const fromSource = () => moves.filter(move => move.from === source);
    const atDestination = () => fromSource().filter(move => move.to === destination);
    if (!atDestination().length) destination = null;
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const square = /^(from|to)_0_(\d+)$/.exec(event);
    let makeMove;
    if (square) {
      const point = Number(square[2]);
      if (square[1] === 'from' && origins.has(point)) {
        source = source === point ? null : point;
        destination = null;
      } else if (square[1] === 'to' && destination == null) {
        const choices = fromSource().filter(move => move.to === point);
        if (choices.length === 1) makeMove = choices[0];
        if (choices.length > 1) destination = point;
      }
    } else if (event === 'reset') {
      source = destination = null;
    } else if (event.startsWith('choose_')) {
      makeMove = atDestination().find(move => event === 'choose_' + move.promo);
    }

    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#fff4e5') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const mark = (id, type, point) =>
      scene.pieces.push({id, type, board: BOARD, position: position(point), actions: []});
    const target = (kind, point, key) => {
      scene.targets.push({id: `${kind}_0_${point}`, board: BOARD, position: position(point),
        hit_area: {x: -UNIT / 2, y: -UNIT / 2, width: UNIT, height: UNIT}, color: '#00000000',
        aria_label: text(key, {square: coordinate(point)})});
    };
    const control = (id, key, values) =>
      scene.controls.push({id, kind: 'button', label: text(key, values)});
    const color = index => text(index === 0 ? 'white' : 'black');
    let headline = 'board_finished';
    let values;
    if (state.status === 'over' || view.over) {
      if (view.winner != null) {
        headline = 'mate';
        values = {side: color(view.winner)};
      } else if (view.draw) {
        headline = view.draw_reason || 'board_draw';
      }
    } else if (turn != null) {
      headline = active ? 'your_turn' : 'side_turn';
      values = {side: color(turn)};
    }
    label('turn', text(headline, values), 22, 9, 25);
    if (state.status === 'ongoing' && !view.over) {
      const prompt = destination != null ? 'choose_promotion' : view.check_square != null ? 'check' :
        source != null ? 'choose_destination' : active ? 'choose_piece' : null;
      if (prompt) label('prompt', text(prompt), 22, 42, 19, prompt === 'check' ? '#ffb0a9' : '#ffdd94');
    }

    const destinations = destination == null && !makeMove ? new Set(fromSource().map(move => move.to)) : new Set();
    for (const [point, value] of (view.board || []).entries()) {
      const landed = view.last_move?.to === point || view.last_move?.from === point;
      if (landed) mark(`recent_${point}`, 'recent', point);
      if (point === source || point === destination) mark(`selected_${point}`, 'selected', point);
      if (point === view.check_square) mark(`check_${point}`, 'checked', point);

      if (value !== '.') {
        const token = value.toUpperCase();
        const side = value === token ? 'white' : 'black';
        scene.pieces.push({id: `man_0_${point}`, type: 'chess_piece', board: BOARD,
          position: position(point), actions: [], asset: `${side}_${'.PNBRQK'.indexOf(token)}`});
      }

      if (destinations.has(point)) {
        const captures = value !== '.' || ((view.board[source] || '').toUpperCase() === 'P' &&
          source % 8 !== point % 8);
        mark(`hint_${point}`, captures ? 'capture_hint' : 'move_hint', point);
        target('to', point, captures ? 'chess_capture' : 'chess_destination');
      } else if (origins.has(point) && destination == null && !makeMove) {
        if (point !== source) {
          scene.pieces.push({id: `ready_${point}`, type: 'ready', board: BOARD, actions: [],
            position: {...position(point), x: position(point).x + 24, y: position(point).y + 24}});
        }
        target('from', point, 'chess_origin');
      }
    }

    for (let index = 0; index < 8; index++) {
      label(`file_${index}`, 'abcdefgh'[index], 22 + position(index).x - 4, 625, 17);
      label(`rank_${index}`, String(8 - index), 6, 67 + (index + 0.5) * UNIT - 9, 17);
    }

    // Matching edge rails show where files a and h meet on the cylinder.
    scene.paths = [22, 574].map((x, index) => ({
      id: `seam_${index}`, color: '#e9b968', width: 3, points: [{x, y: 67}, {x, y: 619}],
    }));
    label('seam_note', text('wrap_edges'), 22, 650, 20, '#ffdd94');

    const last = view.last_move;
    if (last) label('last_move', text(last.capture ? 'last_capture' : 'last_move', {
      from: coordinate(last.from), to: coordinate(last.to),
    }), 22, 677, 19);
    if (!makeMove) {
      for (const move of atDestination()) {
        control('choose_' + move.promo, 'chess_promote', {piece: text(promotionKeys[move.promo])});
      }
      if (source != null) control('reset', 'chess_reset');
    }
    return {
      scene, local_state: {seat, count: state.move_count, source, destination},
      ...(makeMove ? {make_move: makeMove} : {}),
    };
  },
};
