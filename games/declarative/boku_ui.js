function winningHoles(board, last, winner) {
  const holes = new Set();
  for (const line of BOARD.lines) {
    const index = line.indexOf(last);
    if (index < 0) continue;
    let first = index;
    let end = index;
    while (first > 0 && board[line[first - 1]] === winner + 1) first--;
    while (end + 1 < line.length && board[line[end + 1]] === winner + 1) end++;
    if (end - first + 1 >= 5) {
      for (const hole of line.slice(first, end + 1)) holes.add(hole);
    }
  }
  return holes;
}

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || [];
    const players = state.players || [];
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      turn != null && turn === state.acting_for_player_index;
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const scene = {pieces: [], targets: [], labels: [], paths: []};
    const label = (id, value, x, y, size, color = '#fff0da') => {
      scene.labels.push({id, text: value, x, y, font_size: size, color});
    };
    const piece = (id, type, position, extra = {}) => {
      scene.pieces.push({id, type, board: 'play', position, actions: [], ...extra});
    };
    const shortName = name => {
      const chars = Array.from(name || '');
      return chars.length > 16 ? chars.slice(0, 15).join('') + '…' : chars.join('');
    };
    const name = shortName(players[turn]?.name);
    const winner = shortName(players[view.winner]?.name);
    const finished = state.status === 'over' || view.phase === 'over';
    const status = finished ? winner ? text('wins', {name: winner}) : text(view.draw ? 'draw' : 'over')
      : state.replay ? text('replay', {index: state.replay.index, total: state.replay.total})
      : name ? text(active ? 'your_move' : 'waiting_for', {name, names: name}) : text('waiting_platform');
    label('status', status, 16, 9, 25);
    if (!finished && !state.replay && turn != null) {
      const hint = view.phase === 'remove' ? 'phase_remove'
        : view.blocked >= 0 ? 'ko_hint' : view.moves === 0 ? 'place_hint' : 'phase_place';
      label('action', text(hint), 16, 43, 19, '#f3d5aa');
    }

    for (const [seat, player] of players.entries()) {
      const x = 25 + 244 * seat;
      const count = board.filter(value => value === seat + 1).length;
      piece('swatch_' + seat, seat === 0 ? 'first' : 'second', {x, y: 88}, {scale: .47});
      label('player_' + seat, shortName(player.name), x + 17, 70, 17);
      label('marbles_' + seat, text('on_board', {count}), x + 17, 92, 14, '#f3d5aa');
    }

    for (const [index, line] of BOARD.lines.entries()) {
      if (line.length < 2) continue;
      scene.paths.push({id: 'groove_' + index, points: [BOARD.cells[line[0]], BOARD.cells[line[line.length - 1]]],
        color: '#84644d', width: 2});
    }
    const won = finished && Number.isInteger(view.winner)
      ? winningHoles(board, view.last, view.winner) : new Set();
    const options = new Map((active && !finished ? view.options || [] : []).map(move => [move.at ?? move.remove, move]));
    const pending = new Set(view.phase === 'remove' ? view.pending : []);
    const event = message.event?.type === 'tap' ? message.event.id : null;
    let makeMove;
    for (const [index, position] of BOARD.cells.entries()) {
      const stone = board[index];
      const move = options.get(index);
      if (stone) {
        piece('stone_' + index, stone === 1 ? 'first' : 'second', position);
        if (won.has(index)) piece('won_' + index, 'winning_ring', position);
        if (pending.has(index)) piece('capture_' + index, 'capture_ring', position);
        if (index === view.last) piece('last_' + index, 'last', position);
      } else if (index === view.blocked) {
        piece('blocked_' + index, 'blocked', position, {text: '×'});
      } else {
        piece('hole_' + index, move ? 'legal_hole' : 'hole', position);
      }
      if (!move) continue;
      const id = 'at_' + index;
      const aria = text(move.remove === undefined ? 'place_on_hole' : 'remove_marble', {hole: index + 1});
      scene.targets.push({id, board: 'play', position, color: '#00000000', aria_label: aria,
        hit_area: {x: -22.5, y: -19.5, width: 45, height: 39}});
      if (event === id) makeMove = move;
    }
    return {scene, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
