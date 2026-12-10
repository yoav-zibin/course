const BOARD = 'board_0';
const CELL = 72;
const position = square => ({
  x: (square % 6 + 0.5) * CELL,
  y: (5.5 - Math.floor(square / 6)) * CELL,
});
const coordinate = square => 'abcdef'[square % 6] + (Math.floor(square / 6) + 1);
const reasons = {
  checkmate: 'end_checkmate', stalemate: 'end_stalemate', resign: 'end_resign',
  agreement: 'end_agreement', claim: 'end_claim', material: 'end_material',
  fivefold: 'end_fivefold', seventyfive: 'end_seventyfive', budget: 'end_budget',
};

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const actor = state.acting_for_player_index;
    const ended = state.status === 'over' || view.over;
    const active = !ended && state.status === 'ongoing' && !state.replay &&
      Number.isInteger(actor) && state.turn_of_player_indices?.includes(actor);
    const words = {...WORDS, ...state.strings};
    const text = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const color = seat => text(seat === 0 ? 'side_white' : 'side_black');
    const pieceName = code => text('piece_' + code.toLowerCase());
    const moves = active ? view.options || [] : [];
    const sources = new Set(moves.map(move => move.from));
    const current = active && previous?.count === state.move_count && previous.actor === actor;
    const local = {
      count: state.move_count, actor, from: current && sources.has(previous.from) ? previous.from : null,
      to: current ? previous.to : null, offer: current && previous.offer, resign: current && previous.resign,
    };
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const cellTap = /^(from|to)_0_(\d+)$/.exec(event);
    if (event === 'reset') local.from = local.to = null;
    if (event === 'offer_draw') local.offer = !local.offer;
    if (event === 'resign') local.resign = true;
    if (event === 'cancel_resign') local.resign = false;
    if (cellTap?.[1] === 'from' && local.to === null && sources.has(Number(cellTap[2]))) {
      const square = Number(cellTap[2]);
      local.from = local.from === square ? null : square;
    }

    const routes = moves.filter(move => move.from === local.from);
    const destinations = new Set(routes.map(move => move.to));
    const choseDestination = cellTap?.[1] === 'to' && local.to === null && destinations.has(Number(cellTap[2]));
    if (choseDestination) local.to = Number(cellTap[2]);
    const choices = routes.filter(move => move.to === local.to);
    const promotion = /^choose_(\d+)$/.exec(event);
    const chosenMove = promotion && choices.length > 1 ? choices[Number(promotion[1])] :
      choseDestination && choices.length === 1 ? choices[0] : null;
    let makeMove = chosenMove && (local.offer ? {...chosenMove, offer_draw: true} : chosenMove);

    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, value, y, font_size = 24, x = 25, tint = '#fff3dc') =>
      scene.labels.push({id, text: value, x, y, font_size, color: tint});
    const piece = (id, type, square, z, extra = {}) =>
      scene.pieces.push({id, type, board: BOARD, position: position(square), z, actions: [], ...extra});
    const control = (id, label, move) => {
      scene.controls.push({id, label, kind: 'button'});
      if (move && event === id) makeMove = move;
    };
    const turn = state.turn_of_player_indices?.[0] ?? view.seat;
    const offerReceived = active && view.draw_offer === 1 - actor;
    if (ended) {
      const draw = view.draw;
      const status = draw ? text('board_draw') : Number.isInteger(view.winner) ?
        text('board_wins', {name: color(view.winner)}) : text('board_finished');
      label('status', status, 9, 31);
      const reason = draw && view.result === 'resign' ? 'end_material' : reasons[view.result];
      if (reason) label('prompt', text(reason), 47);
    } else if (Number.isInteger(turn)) {
      label('status', text(active ? 'turn_yours' : 'turn_side', {side: color(turn)}), 9, 31);
      const prompt = local.to !== null ? 'choose_promotion' : local.from !== null ? 'choose_destination' :
        active ? 'choose_piece' : null;
      if (prompt) label('prompt', text(prompt), 47);
      if (view.in_check) label('check', text('king_checked', {side: color(turn)}), 76, 22, 25, '#ffc5bb');
      else if (offerReceived) label('draw_offer', text('draw_received'), 76, 22);
    }

    for (let i = 0; i < 6; i++) {
      label('file_' + i, 'abcdef'[i], 542, 19, 56 + i * CELL);
      label('rank_' + i, String(6 - i), 130 + i * CELL, 19, 7);
    }
    const last = view.last_move;
    for (const [square, value] of (view.board || []).entries()) {
      const occupied = value !== '.';
      const white = occupied && value === value.toUpperCase();
      const squareName = coordinate(square);
      const pieceLabel = occupied ? pieceName(value) : '';
      const source = local.to === null && sources.has(square);
      const destination = local.to === null && destinations.has(square);
      if (square === last?.from || square === last?.to) piece('last_' + square, 'last', square, 1);
      if (view.in_check && value === (view.seat === 0 ? 'K' : 'k')) piece('check_' + square, 'checked', square, 2);
      if (square === local.from || square === local.to) piece('selected_' + square, 'selected', square, 3);
      if (destination && occupied) piece('capture_' + square, 'capture', square, 4);
      if (occupied) {
        const asset = (white ? 'white_' : 'black_') + '.PNBRQK'.indexOf(value.toUpperCase());
        piece('man_' + square, 'chess_piece', square, 5, {asset,
          aria_label: [color(white ? 0 : 1), pieceLabel, squareName].join(' · ')});
      }
      if (source && square !== local.from) {
        scene.pieces.push({id: 'source_' + square, type: 'source', board: BOARD,
          position: {x: position(square).x + 25, y: position(square).y + 25}, z: 6, actions: []});
      }
      if (destination && !occupied) piece('hint_' + square, 'hint', square, 6);
      if (source || destination) {
        const key = destination ? (occupied ? 'capture_on' : 'chess_destination') : 'select_on';
        scene.targets.push({id: (destination ? 'to' : 'from') + '_0_' + square,
          board: BOARD, position: position(square), color: '#00000000',
          aria_label: text(key, {square: squareName, piece: pieceLabel})});
      }
    }
    if (last) {
      const route = coordinate(last.from) + (last.capture ? ' × ' : ' → ') + coordinate(last.to);
      label('last_move', text('last_move', {route}) + (last.promo ? ' · ' + pieceName(last.promo) : ''), 572, 23);
    }

    if (active) {
      if (choices.length > 1) choices.forEach((move, i) =>
        control('choose_' + i, text('chess_promote', {piece: pieceName(move.promo)})));
      if (local.from !== null && !makeMove) control('reset', text('chess_reset'));
      if (offerReceived) control('accept_draw', text('accept'), {type: 'accept'});
      if (view.claim_now) control('claim_draw', text('claim'), {type: 'claim'});
      for (const [index, move] of (view.claim_moves || []).entries()) {
        control('claim_' + move.from + '_' + move.to + '_' + index, text('claim_after', {
          from: coordinate(move.from), to: coordinate(move.to), promo: move.promo ? pieceName(move.promo) : '',
        }).trim(), {type: 'claim', ...move});
      }
      control('offer_draw', text(local.offer ? 'cancel_offer' : 'offer'));
      if (local.resign) {
        control('confirm_resign', text('chess_resign_confirm'), {type: 'resign'});
        control('cancel_resign', text('cancel_choice'));
      } else control('resign', text('resign'));
    }
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view, scene) {
    if (['agreement', 'claim', 'resign'].includes(view.result)) return [];
    const last = view.last_move;
    if (!last || !scene.pieces.some(piece => piece.id === 'man_' + last.to)) return [];
    return [{piece_id: 'man_' + last.to, path: [last.from, last.to].map(square =>
      ({board: BOARD, position: position(square)}))}];
  },
};
