const BOARD = 'board_0';
const CELL = 69;
const TYPES = '.PNBRQK';
const position = point => ({
  x: (point % 8 + 0.5) * CELL,
  y: (7.5 - Math.floor(point / 8)) * CELL,
});
const square = point => String.fromCharCode(97 + point % 8) + (1 + Math.floor(point / 8));

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const board = view.board || [];
    const ended = view.over || state.status === 'over';
    const active = !ended && state.status === 'ongoing' && !state.replay && seat != null && turn === seat;
    const moves = active ? view.options || [] : [];
    const strings = {...WORDS, ...state.strings};
    const text = (key, values = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token);
    const colorName = index => text(index === 0 ? 'white' : 'black');
    const pieceName = value => text('piece_' + value.toUpperCase());

    const origins = new Set(moves.map(move => move.from));
    const samePosition = previous?.ply === view.plies_left && previous?.seat === seat;
    let from = samePosition && origins.has(previous?.from) ? previous.from : null;
    let promotion = from == null ? null : previous.promotion;
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const origin = /^from_0_(\d+)$/.exec(event);
    const destination = /^to_0_(\d+)$/.exec(event);
    if (event === 'clear') {
      from = null;
      promotion = null;
    } else if (promotion == null && origin && origins.has(Number(origin[1]))) {
      const point = Number(origin[1]);
      from = from === point ? null : point;
    }
    const routes = moves.filter(move => move.from === from);
    let makeMove;
    if (promotion == null && destination) {
      const point = Number(destination[1]);
      const choices = routes.filter(move => move.to === point);
      if (choices.length === 1) makeMove = choices[0];
      if (choices.length > 1) promotion = point;
    }
    const promote = routes.filter(move => move.to === promotion);
    if (event.startsWith('promote_')) {
      makeMove = promote.find(move => event === 'promote_' + move.promo);
    }

    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#f7f0df') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, point, extra) =>
      scene.pieces.push({id, type, board: BOARD, position: position(point), actions: [], ...extra});
    const button = (id, key, values) =>
      scene.controls.push({id, label: text(key, values), kind: 'button'});
    const target = (id, point, aria_label) => scene.targets.push({
      id, board: BOARD, position: position(point), hit_area: {x: 0, y: 0, width: CELL, height: CELL},
      color: '#00000000', aria_label,
    });

    if (ended) {
      const result = view.winner != null ? text('board_wins', {name: colorName(view.winner)})
        : text(view.draw ? 'board_draw' : 'board_finished');
      label('status', result, 15, 7, 33, '#ffdf93');
      if (view.end_reason) label('prompt', text('end_' + view.end_reason), 15, 46, 24);
    } else if (turn != null) {
      label('status', text(view.sub === 2 ? 'two_left' : 'one_left', {side: colorName(turn)}), 15, 7, 31);
      const prompt = promote.length ? 'pick_promotion' : active && from != null ? 'pick_square'
        : view.in_check ? 'in_check' : active ? 'pick_piece' : null;
      if (prompt) label('prompt', text(prompt), 15, 46, 24, view.in_check ? '#ffc899' : '#d9e9e4');
    }

    const last = view.last_move;
    const landings = new Set(promotion == null ? routes.map(move => move.to) : []);
    for (const [point, value] of board.entries()) {
      const landing = landings.has(point);
      const isMan = value !== '.';
      const capture = landing && (isMan || (board[from].toUpperCase() === 'P' && from % 8 !== point % 8));
      if (from === point || promotion === point) piece('selected_' + point, 'selected', point);
      else if (last && (last.from === point || last.to === point)) piece('last_' + point, 'last', point);
      if (isMan) {
        const token = value.toUpperCase();
        const side = value === token ? 'white' : 'black';
        piece('man_' + point, 'chess_piece', point, {asset: side + '_' + TYPES.indexOf(token)});
      }
      if (view.in_check && value === (view.seat === 0 ? 'K' : 'k')) piece('check_' + point, 'check', point);
      if (landing) {
        piece('landing_' + point, capture ? 'capture' : 'hint', point);
        target('to_0_' + point, point, text(capture ? 'capture_on' : 'chess_destination', {square: square(point)}));
      } else if (promotion == null && origins.has(point)) {
        if (point !== from) {
          const pos = position(point);
          piece('origin_' + point, 'origin', point, {position: {x: pos.x + 24, y: pos.y - 24}});
        }
        target('from_0_' + point, point, text('select_on', {piece: pieceName(value), square: square(point)}));
      }
    }
    for (let i = 0; i < 8; i++) {
      label('file_' + i, String.fromCharCode(97 + i), 15 + (i + 0.5) * CELL - 5, 646, 19);
      label('rank_' + i, String(8 - i), 570, 92 + (i + 0.5) * CELL - 10, 19);
    }
    if (last) {
      label('last_action', text(last.capture ? 'last_capture' : 'last_move',
        {from: square(last.from), to: square(last.to)}), 15, 677, 24, '#d9e9e4');
    }
    for (const move of promote) button('promote_' + move.promo, 'chess_promote', {piece: pieceName(move.promo)});
    if (from != null) button('clear', 'chess_reset');

    return {scene, local_state: {ply: view.plies_left, seat, from, promotion}, ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view.last_move;
    if (!last) return [];
    const path = (from, to) => ({piece_id: 'man_' + to,
      path: [from, to].map(point => ({board: BOARD, position: position(point)}))});
    const animations = [path(last.from, last.to)];
    if (view.board[last.to].toUpperCase() === 'K' && Math.abs(last.from - last.to) === 2) {
      const home = Math.floor(last.from / 8) * 8;
      animations.push(last.to > last.from ? path(home + 7, home + 5) : path(home, home + 3));
    }
    return animations;
  },
};
