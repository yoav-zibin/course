// Board highlights are attempts on the visible position. Only the referee
// knows which of these moves are legal on the full board.
const UNIT = 69;
const BOARD_X = 25;
const BOARD_Y = 111;
const BOARD_SIZE = 8 * UNIT;
const PIECES = ' PNBRQK';

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && seat != null && turn === seat;
    const options = active ? view.options || [] : [];
    const sources = new Set(options.map(move => move.from));
    const flipped = view.your_seat === 1;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const file = column => 'abcdefgh'[column];
    const square = point => file(point % 8) + (1 + Math.floor(point / 8));
    const position = point => {
      const displayed = flipped ? 63 - point : point;
      return {x: (displayed % 8 + .5) * UNIT, y: (7.5 - Math.floor(displayed / 8)) * UNIT};
    };

    const sameTurn = previous?.count === state.move_count && previous?.seat === seat;
    let from = sameTurn && sources.has(previous.from) ? previous.from : null;
    let to = from !== null && options.some(move => move.from === from && move.to === previous.to)
      ? previous.to : null;
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const source = /^from_0_(\d+)$/.exec(event);
    const destination = /^to_0_(\d+)$/.exec(event);
    const promotion = /^choose_(\d+)$/.exec(event);
    let makeMove;
    if (event === 'reset') {
      from = to = null;
    } else if (source && to === null && sources.has(Number(source[1]))) {
      from = from === Number(source[1]) ? null : Number(source[1]);
    } else if (destination && from !== null && to === null) {
      const point = Number(destination[1]);
      const choices = options.filter(move => move.from === from && move.to === point);
      if (choices.length === 1) makeMove = choices[0];
      if (choices.length > 1) to = point;
    } else if (promotion && to !== null) {
      makeMove = options.filter(move => move.from === from && move.to === to)[Number(promotion[1])];
    }
    if (makeMove) from = to = null;

    const scene = {pieces: [], targets: [], labels: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#fff4dd') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const addPiece = (id, type, point, extra = {}) =>
      scene.pieces.push({id, type, board: 'board_0', position: position(point), actions: [], ...extra});
    const target = (id, point, aria_label) =>
      scene.targets.push({id, board: 'board_0', position: position(point), color: '#00000000', aria_label});
    const button = (id, label) => scene.controls.push({id, label, kind: 'button'});

    const colorName = index => t(index === 1 ? 'black_side' : 'white_side');
    const playerName = (index, fallback) => {
      const name = state.players?.find(player => player.player_index === index)?.name || fallback;
      return name ? Array.from(name).slice(0, 24).join('') + (Array.from(name).length > 24 ? '…' : '') : colorName(index);
    };
    const winner = view.winner;
    const status = state.status === 'over' || view.over
      ? winner === 0 || winner === 1 ? t('board_wins', {name: playerName(winner, view.winner_name)})
        : t(view.draw ? 'board_draw' : 'board_finished')
      : active ? t('board_turn')
        : turn === 0 || turn === 1 ? t('board_wait', {name: playerName(turn)}) : t('board_ready');
    label('status', status, BOARD_X, 8, Math.min(32, 910 / Math.max(1, Array.from(status).length)));
    if (active && view.in_check) label('check', t('referee_check'), BOARD_X, 46, 23, '#ffd383');
    if (active) {
      const hint = to !== null ? 'choose_promotion' : from !== null ? 'try_square' :
        view.referee_refused ? 'referee_refused' : 'choose_piece';
      label('instruction', t(hint), BOARD_X, 77, 22);
    } else if (state.status === 'ongoing' && !view.over) {
      label('instruction', t('hidden_pieces'), BOARD_X, 77, 22);
    }

    for (let i = 0; i < 8; i++) {
      label('file_' + i, file(flipped ? 7 - i : i), BOARD_X + (i + .5) * UNIT - 5,
        BOARD_Y + BOARD_SIZE + 3, 17);
      label('rank_' + i, String(flipped ? i + 1 : 8 - i), 8, BOARD_Y + (i + .5) * UNIT - 9, 17);
    }
    const destinations = new Set(options.filter(move => move.from === from).map(move => move.to));
    for (const [point, value] of (view.board || []).entries()) {
      const symbol = value.toUpperCase();
      const kind = PIECES.indexOf(symbol);
      const canChoose = to === null && sources.has(point);
      if (point === from || point === to) addPiece('selected_' + point, 'selected', point);
      else if (canChoose) addPiece('source_' + point, 'source', point);
      if (kind > 0) {
        addPiece('man_0_' + point, 'chess_piece', point, {
          asset: (value === symbol ? 'white_' : 'black_') + kind,
          aria_label: t('piece_at', {piece: t('piece_' + symbol), square: square(point)}),
        });
      }
      if (to === null && destinations.has(point)) {
        addPiece('hint_' + point, 'hint', point);
        target('to_0_' + point, point, t('chess_destination', {square: square(point)}));
      } else if (canChoose) {
        target('from_0_' + point, point, t('chess_origin', {piece: t('piece_' + symbol), square: square(point)}));
      }
    }
    if (to !== null) {
      options.filter(move => move.from === from && move.to === to).forEach((move, index) => {
        button('choose_' + index, t('chess_promote', {piece: t('piece_' + move.promo)}));
      });
    }
    if (from !== null) button('reset', t('chess_reset'));
    return {scene, local_state: {count: state.move_count, seat, from, to},
      ...(makeMove ? {make_move: makeMove} : {})};
  },
};
