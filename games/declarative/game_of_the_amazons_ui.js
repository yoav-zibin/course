const SIZE = 10, CELL = 55, BOARD_X = 25, BOARD_Y = 95;
const ORIGIN = /^(?:from_0_|queen_)(\d+)$/;
const TARGET = /^to_0_(\d+)$/;

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || [];
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && Number.isInteger(seat) && turn === seat;
    const flipped = (seat ?? state.my_player_index) === 1;
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const coordinate = point => String.fromCharCode(97 + point % SIZE) + (SIZE - Math.floor(point / SIZE));
    const position = point => {
      const shown = flipped ? SIZE * SIZE - 1 - point : point;
      return {x: (shown % SIZE + 0.5) * CELL, y: (Math.floor(shown / SIZE) + 0.5) * CELL};
    };
    const playerName = index => {
      const chars = Array.from(state.players?.[index]?.name || '');
      return chars.length > 20 ? chars.slice(0, 19).join('') + '…' : chars.join('');
    };

    const moves = active ? view.options || [] : [];
    const origins = new Set(moves.map(move => move.from));
    let from, to;
    if (previous?.count === state.move_count && previous.seat === seat && origins.has(previous.from)) {
      from = previous.from;
      if (moves.some(move => move.from === from && move.to === previous.to)) to = previous.to;
    }
    const gesture = active ? message.event : null;
    const id = gesture?.type === 'tap' ? gesture.id :
      gesture?.type === 'drop' && to === undefined && gesture.piece_id === `queen_${from}`
        ? gesture.target_id : '';
    const origin = ORIGIN.exec(id), target = TARGET.exec(id);
    let makeMove;
    if (id === 'reset') {
      if (to === undefined) from = undefined;
      to = undefined;
    } else if (gesture?.type === 'tap' && origin && to === undefined && origins.has(Number(origin[1]))) {
      const point = Number(origin[1]);
      from = from === point ? undefined : point;
    } else if (target && from !== undefined) {
      const point = Number(target[1]);
      if (to === undefined) {
        if (moves.some(move => move.from === from && move.to === point)) to = point;
      } else {
        makeMove = moves.find(move => move.from === from && move.to === to && move.arrow === point);
        if (makeMove) from = to = undefined;
      }
    }

    // A consecutive board snapshot identifies the newly blocked square, even
    // when the arrow landed on the square the amazon just vacated.
    const count = state.move_count;
    let recentArrow = previous?.count === count ? previous.recentArrow : -1;
    if (previous?.count === count - 1 && previous.board?.length === SIZE * SIZE) {
      recentArrow = board.findIndex((value, point) => value === 3 && previous.board[point] !== 3);
    }

    const aiming = to !== undefined;
    const destinations = new Set(moves.filter(move => move.from === from && (!aiming || move.to === to))
      .map(move => aiming ? move.arrow : move.to));
    const scene = {pieces: [], labels: [], paths: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#f6efe0') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, point, extra = {}) =>
      scene.pieces.push({id, type, board: 'board_0', position: position(point), actions: [], ...extra});
    const over = state.status === 'over';
    const winner = view.winner;
    const winnerName = playerName(winner);
    const name = playerName(turn);
    if (over) {
      label('status', winner === 0 ? text('white_wins') : winner === 1 ? text('black_wins') :
        text(view.draw ? 'board_draw' : 'board_finished'), 25, 14, 32);
      if (winner === 0 || winner === 1) {
        label('prompt', winnerName ? text('board_wins', {name: winnerName}) : text('no_moves'), 25, 55, 25);
        if (winnerName) label('ending', text('no_moves'), 25, 671, 22);
      }
    } else if (turn === 0 || turn === 1) {
      const status = turn === 1 ? (active ? 'amazons_black_turn' : 'black_turn') :
        (active ? 'amazons_white_turn' : 'white_turn');
      label('status', text(status), 25, 14, 32);
      if (active) {
        label('prompt', text(aiming ? 'arrow_prompt' : from === undefined ? 'pick_amazon' : 'pick_landing'),
          25, 55, 25, '#ffe2a0');
      } else if (name) {
        label('prompt', text('board_wait', {name}), 25, 55, 25);
      }
    } else {
      label('status', text('title'), 25, 14, 32);
    }

    for (let i = 0; i < SIZE; i++) {
      label(`file_${i}`, String.fromCharCode(97 + (flipped ? SIZE - 1 - i : i)),
        BOARD_X + (i + 0.5) * CELL - 5, BOARD_Y + SIZE * CELL + 4, 17);
      label(`rank_${i}`, String(flipped ? i + 1 : SIZE - i),
        BOARD_X - 22, BOARD_Y + (i + 0.5) * CELL - 9, 17);
    }
    if (aiming) {
      scene.paths.push({id: 'planned_slide', width: 4, color: '#ffe2a0', points: [from, to].map(point => {
        const {x, y} = position(point);
        return {x: x + BOARD_X, y: y + BOARD_Y};
      })});
    }

    for (const [point, original] of board.entries()) {
      const source = !aiming && origins.has(point);
      const destination = destinations.has(point);
      const value = aiming && point === from ? 0 : aiming && point === to ? board[from] : original;
      if (point === from || point === to) piece(`selected_${point}`, 'selected', point);
      else if (source) piece(`origin_${point}`, 'origin', point);
      if (destination) piece(`hint_${point}`, aiming ? 'shot_hint' : 'slide_hint', point,
        aiming ? {text: '+'} : {});
      if (value === 3) {
        piece(`block_${point}`, point === recentArrow ? 'recent_block' : 'arrow_block', point, {text: '×'});
      } else if (value === 1 || value === 2) {
        piece(`queen_${aiming && point === to ? from : point}`, 'chess_piece', point, {
          asset: value === 1 ? 'white_5' : 'black_5',
          ...(source ? {actions: ['tap'], aria_label: text('chess_origin', {square: coordinate(point)})} : {}),
          ...(!aiming && point === from ? {move_targets: [...destinations].map(cell => `to_0_${cell}`)} : {}),
        });
      }
      if (destination || source) {
        scene.targets.push({id: `${destination ? 'to' : 'from'}_0_${point}`, board: 'board_0', position: position(point),
          hit_area: {x: -CELL / 2, y: -CELL / 2, width: CELL, height: CELL}, color: '#00000000',
          aria_label: text(destination ? (aiming ? 'arrow_target' : 'chess_destination') : 'chess_origin',
            {square: coordinate(point)})});
      }
    }
    if (!over && board[recentArrow] === 3) {
      label('last_arrow', text('last_arrow', {square: coordinate(recentArrow)}), 25, 671, 22);
    }
    if (from !== undefined) {
      scene.controls.push({id: 'reset', label: text(aiming ? 'change_landing' : 'chess_reset'), kind: 'button'});
    }
    return {scene, local_state: {count, seat, from, to, board, recentArrow}, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
