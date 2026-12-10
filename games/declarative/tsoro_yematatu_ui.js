const MARKS = ['', '●', '◆'];
const STONE_TYPES = ['', 'first', 'second'];
const POINTS = BOARD.positions.map(([x, y]) => ({x: 52 + x * 84, y: 138 + y * 77}));
const stoneId = point => `stone_${point}`;
const targetId = point => `point_${point}`;

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || [];
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      Number.isInteger(turn) && turn === state.acting_for_player_index;
    const moves = active ? view.actions || [] : [];
    const placing = view.reserve?.some(Boolean);
    const destinations = new Set(moves.map(move => move.b));
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const playerName = seat => state.players?.[seat]?.name || text('player', {n: seat + 1});
    const boardName = seat => {
      const characters = Array.from(playerName(seat));
      return characters.length > 18 ? characters.slice(0, 17).join('') + '…' : characters.join('');
    };

    const scene = {pieces: [], targets: [], paths: [], labels: []};
    const label = (id, value, y, font_size = 22, color = '#fff4e7') =>
      scene.labels.push({id, text: value, x: 18, y, font_size, color});
    const path = (id, line, color, width) => scene.paths.push({
      id, points: line.map(point => POINTS[point]), color, width,
    });

    const winner = view.winner;
    const winningLines = Number.isInteger(winner)
      ? BOARD.lines.filter(line => line.every(point => board[point] === winner + 1))
      : [];
    label('goal', text('goal'), 16, 22, '#f7d499');
    if (Number.isInteger(winner)) {
      label('status', text('board_wins', {name: boardName(winner)}), 47, 26);
      if (winningLines.length) label('hint', text('winning_line'), 79);
    } else if (view.draw) {
      label('status', text('board_draw'), 47, 26);
      label('hint', text('repetition'), 79);
    } else if (state.replay) {
      label('status', text('history'), 47, 26);
    } else if (state.status === 'over') {
      label('status', text('board_finished'), 47, 26);
    } else if (Number.isInteger(turn)) {
      label('status', text('turn', {mark: MARKS[turn + 1], name: boardName(turn)}), 47, 24);
      label('hint', text(active
        ? (placing ? 'place_hint' : 'move_hint')
        : (placing ? 'placing' : 'moving')), 79);
    }
    if (placing && !winningLines.length && state.status !== 'over') {
      label('reserve', text('board_reserve', {a: view.reserve[0], b: view.reserve[1]}), 334, 22);
    }

    for (const [a, b] of BOARD.edges) path(`edge_${a}_${b}`, [a, b], '#bfaabd', 3);
    winningLines.forEach((line, index) => path(`win_${index}`, line, '#f6e28d', 9));

    for (const [point, position] of POINTS.entries()) {
      const value = board[point] || 0;
      if (value) {
        const options = moves.filter(move => move.a === point);
        scene.pieces.push({
          id: stoneId(point), type: STONE_TYPES[value], board: 'board', position,
          text: MARKS[value],
          aria_label: text('stone_at', {name: playerName(value - 1), n: point + 1}),
          actions: options.length ? ['move'] : [],
          ...(options.length ? {move_targets: options.map(move => targetId(move.b))} : {}),
        });
      } else if (!destinations.has(point)) {
        scene.pieces.push({id: `socket_${point}`, type: 'socket', board: 'board', position, actions: []});
      }
      if (destinations.has(point)) {
        scene.targets.push({
          id: targetId(point), board: 'board', position,
          hit_area: {x: -36, y: -36, width: 72, height: 72},
          color: '#355344',
          aria_label: text(placing ? 'board_position' : 'landing', {n: point + 1}),
        });
      }
    }

    const event = message.event;
    const makeMove = active && event && moves.find(move =>
      (event.type === 'tap' && move.a === -1 && event.id === targetId(move.b)) ||
      (event.type === 'drop' && move.a >= 0 && event.piece_id === stoneId(move.a) &&
        event.target_id === targetId(move.b)));
    return {scene, ...(makeMove ? {make_move: makeMove} : {})};
  },
};
