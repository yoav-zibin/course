const POINTS = Array.from({length: 9}, (_, point) => ({
  x: 82 + point % 3 * 108, y: 151 + Math.floor(point / 3) * 106,
}));
const MARKS = ['', '●', '◆'];

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || Array(9).fill(0);
    const count = view.ply ?? state.move_count;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      Number.isInteger(turn) && turn === state.acting_for_player_index;
    const placing = view.reserve?.some(Boolean);
    const moves = active ? view.actions || [] : [];
    const sources = new Set(moves.filter(move => move.a >= 0).map(move => move.a));
    let source = previous?.count === count && sources.has(previous.source) ? previous.source : null;
    let makeMove;
    const event = message.event;
    if (event?.type === 'tap') {
      const match = /^(source|to)_(\d+)$/.exec(event.id);
      if (match) {
        const point = Number(match[2]);
        if (match[1] === 'source' && sources.has(point)) {
          source = point === source ? null : point;
        } else if (match[1] === 'to') {
          makeMove = moves.find(move => move.a === (source ?? -1) && move.b === point);
        }
      }
    }
    const destinations = new Set(moves.filter(move => move.a === (source ?? -1)).map(move => move.b));

    const history = state.presentation_history?.find(entry => entry.move_count === count - 1);
    const before = history?.view?.board ?? (previous?.count === count - 1 ? previous.board : null);
    const last = before ? {
      from: before.findIndex((value, point) => value && !board[point]),
      to: board.findIndex((value, point) => value && !before[point]),
    } : previous?.count === count ? previous.last : null;

    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const playerName = seat => state.players?.[seat]?.name || text('player', {n: seat + 1});
    const shortName = seat => {
      const chars = Array.from(playerName(seat));
      return chars.length > 15 ? chars.slice(0, 14).join('') + '…' : chars.join('');
    };
    const scene = {labels: [], paths: [], pieces: [], targets: []};
    const label = (id, key, y, size, args) => scene.labels.push({
      id, text: text(key, args), x: 17, y, font_size: size, color: '#f7f1e2',
    });
    const winner = view.winner;
    const winningLine = Number.isInteger(winner) && LINES.find(line => line.every(point => board[point] === winner + 1));

    if (Number.isInteger(winner)) {
      label('status', 'board_wins', 15, 25, {name: `${MARKS[winner + 1]} ${shortName(winner)}`});
      if (winningLine) label('hint', 'winning_line', 51, 20);
    } else if (view.draw) {
      label('status', 'board_draw', 15, 25);
      label('hint', 'repetition', 51, 20);
    } else if (state.replay) {
      label('status', 'history', 15, 25);
    } else if (state.status === 'over') {
      label('status', 'board_finished', 15, 25);
    } else if (Number.isInteger(turn)) {
      label('status', 'turn', 15, 25, {mark: MARKS[turn + 1], name: shortName(turn)});
      const hint = active
        ? (placing ? 'place_hint' : source === null ? 'choose_piece' : 'choose_hole')
        : (placing ? 'placing' : 'moving');
      label('hint', hint, 51, 20);
      if (placing) label('reserve', 'board_reserve', 79, 17, {a: view.reserve[0], b: view.reserve[1]});
    }
    if (!winningLine && !view.draw) label('goal', 'orthogonal_goal', 410, 19);

    LINES.forEach((line, index) => scene.paths.push({
      id: `line_${index}`, points: line.map(point => POINTS[point]), color: '#a795b6', width: 3,
    }));
    if (winningLine) scene.paths.push({
      id: 'winning_line', points: winningLine.map(point => POINTS[point]), color: '#ffe099', width: 9,
    });

    const piece = (type, point, extra = {}) => scene.pieces.push({
      id: `${type}_${point}`, type, board: 'board', position: POINTS[point], actions: [], ...extra,
    });
    const target = (id, point, key, args) => scene.targets.push({
      id: `${id}_${point}`, board: 'board', position: POINTS[point], color: '#00000000',
      hit_area: {x: -49, y: -49, width: 98, height: 98}, aria_label: text(key, args),
    });
    board.forEach((value, point) => {
      if (value) {
        if (winningLine && winningLine.includes(point)) piece('win', point);
        else if (point === source) piece('selected', point);
        else if (sources.has(point)) piece('available', point);
        piece(value === 1 ? 'first' : 'second', point, {
          text: MARKS[value], aria_label: text('stone_at', {name: playerName(value - 1), n: point + 1}),
        });
      } else {
        piece(destinations.has(point) ? 'destination' : 'socket', point);
      }
      if (point === last?.to || point === last?.from) {
        piece('last', point, {position: {x: POINTS[point].x + 28, y: POINTS[point].y - 28}});
      }
      if (destinations.has(point)) target('to', point, placing ? 'board_position' : 'landing', {n: point + 1});
      if (sources.has(point)) target('source', point, point === source ? 'deselect_piece' : 'board_select', {n: point + 1});
    });
    return {scene, local_state: {board, count, last, source}, ...(makeMove ? {make_move: makeMove} : {})};
  },
};
