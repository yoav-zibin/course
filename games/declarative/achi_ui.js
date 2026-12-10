const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const MARKS = ['●', '◆'];
const COLORS = ['#f4cd83', '#8fddcc'];
const pointAt = point => ({x: 68 + 112 * (point % 3), y: 130 + 108 * Math.floor(point / 3)});
const stoneId = point => `stone_${point}`;
const targetId = point => `point_${point}`;

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const board = view.board || [];
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      Number.isInteger(turn) && turn === state.acting_for_player_index;
    const moves = active ? view.options || [] : [];
    const sliding = view.phase === 'slide';
    const sources = new Set(moves.filter(move => move.from !== undefined).map(move => move.from));
    const destinations = new Set(moves.map(move => move.place ?? move.to));
    const strings = {...WORDS, ...state.strings};
    const t = (key, parts = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (token, name) => parts[name] ?? token);
    const playerName = seat => state.players?.[seat]?.name || t('player', {n: seat + 1});
    const shortName = seat => {
      const name = Array.from(playerName(seat));
      return name.length <= 16 ? name.join('') : name.slice(0, 15).join('') + '…';
    };

    let selected = null;
    if (previous?.move_count === state.move_count && previous?.seat === turn &&
        sources.has(previous.selected)) selected = previous.selected;
    const event = message.event;
    let move;
    if (active && event?.type === 'tap') {
      const source = [...sources].find(point => event.id === stoneId(point));
      if (source !== undefined) selected = source === selected ? null : source;
      else move = moves.find(option => event.id === targetId(option.place ?? option.to) &&
        (option.place !== undefined || option.from === selected));
    } else if (active && event?.type === 'drop') {
      move = moves.find(option => option.from !== undefined &&
        event.piece_id === stoneId(option.from) && event.target_id === targetId(option.to));
    }

    const scene = {pieces: [], targets: [], paths: [], labels: []};
    const label = (id, value, y, size, color = '#fff6e9') =>
      scene.labels.push({id, text: value, x: 18, y, font_size: size, color});
    const path = (id, line, color, width) =>
      scene.paths.push({id, points: line.map(pointAt), color, width});

    const winner = view.winner;
    const winningLines = Number.isInteger(winner)
      ? LINES.filter(line => line.every(point => board[point] === winner + 1)) : [];
    const winnerColor = COLORS[winner];
    let status = t('goal'), hint;
    let statusColor = '#fff6e9';
    if (Number.isInteger(winner)) {
      status = t('board_wins', {name: shortName(winner)});
      hint = t(winningLines.length ? 'winning_line' : 'blocked');
      statusColor = winnerColor;
    } else if (view.draw) {
      status = t('board_draw');
      hint = t('draw_limit');
    } else if (state.status === 'over') {
      status = t('board_finished');
    } else if (state.replay) {
      status = t('history');
    } else if (Number.isInteger(turn)) {
      status = t(active ? 'board_turn' : 'board_wait', {name: shortName(turn)});
      status = MARKS[turn] + '  ' + status;
      statusColor = COLORS[turn];
      hint = t(active ? (!sliding ? 'place_hint' : selected === null ? 'slide_hint' : 'land_hint')
        : sliding ? 'sliding' : 'placing');
    }
    label('status', status, 12, 25, statusColor);
    if (hint) label('hint', hint, 48, 19);
    if (state.status === 'ongoing' && !state.replay && Array.isArray(view.placed)) {
      const detail = sliding ? t('slides_left', {n: view.slides_left}) :
        t('reserve', {a: 4 - view.placed[0], b: 4 - view.placed[1]});
      label('progress', detail, 398, 19);
    }

    LINES.forEach((line, index) => path(`line_${index}`, line, '#a2b5a6', 3));
    winningLines.forEach((line, index) => path(`win_${index}`, line, winnerColor, 10));
    const destination = moves.find(option => option.from === selected)?.to;
    if (destination !== undefined) path('slide_preview', [selected, destination], '#fff1ad', 7);

    for (let point = 0; point < 9; point++) {
      const position = pointAt(point);
      const mark = board[point] || 0;
      const source = sources.has(point);
      if (mark) {
        if (source) {
          scene.pieces.push({id: `ring_${point}`, type: point === selected ? 'selected' : 'source',
            board: 'board', position, actions: []});
        }
        scene.pieces.push({
          id: stoneId(point), type: mark === 1 ? 'first' : 'second', board: 'board', position,
          text: MARKS[mark - 1],
          aria_label: t(source ? 'board_select' : 'stone_at', {n: point + 1, name: playerName(mark - 1)}),
          actions: source ? ['tap', 'move'] : [],
          ...(source ? {move_targets: moves.filter(option => option.from === point).map(option => targetId(option.to))} : {}),
        });
      } else {
        scene.pieces.push({
          id: `socket_${point}`, board: 'board', position, actions: [],
          type: destinations.has(point) && (!sliding || point === destination) ? 'landing' : 'socket',
        });
      }
      if (destinations.has(point)) {
        scene.targets.push({
          id: targetId(point), board: 'board', position,
          hit_area: {x: -43, y: -43, width: 86, height: 86},
          color: '#00000000', aria_label: t(sliding ? 'land_at' : 'board_position', {n: point + 1}),
        });
      }
    }
    return {scene, local_state: {move_count: state.move_count, seat: turn ?? null, selected},
      ...(move ? {make_move: move} : {})};
  },
};
