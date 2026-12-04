const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const match = event ? message.state_changed : message;
    const view = match.view || match.state || {};
    const board = view.board || Array(20).fill(null);
    const strings = {...WORDS, ...match.strings};
    const text = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
    const mark = seat => seat === 0 ? 'X' : 'O';
    const coordinates = cell => ({row: Math.floor(cell / 5) + 1, col: cell % 5 + 1});
    const position = cell => ({cell: String(cell)});
    const seat = match.turn_of_player_indices?.[0];
    const acting = match.status === 'ongoing' && !match.replay && view.winner == null &&
      Number.isInteger(seat) && match.acting_for_player_index === seat;
    const scene = {labels: [], pieces: [], targets: []};
    const label = (id, value, y, size, color = '#f0f7fa') => {
      scene.labels.push({id, text: value, x: 20, y, font_size: size, color});
    };

    if (view.winner === -1) {
      label('status', text('board_draw'), 12, 31);
      label('instruction', text('board_full'), 51, 25);
    } else if (view.winner === 0 || view.winner === 1) {
      label('status', text('board_win', {mark: mark(view.winner)}), 12, 31);
    } else if (match.status === 'over') {
      label('status', text('board_finished'), 12, 31);
    } else if (match.replay) {
      label('status', text('board_replay'), 12, 31);
    } else if (Number.isInteger(seat)) {
      label('status', text(acting ? 'board_your_turn' : 'board_turn', {mark: mark(seat)}), 12, 31);
      label('instruction', text(acting ? 'board_place' : 'board_goal'), 51, 25);
    } else {
      label('status', text('board_goal'), 12, 31);
    }

    const winningLine = new Set(view.winningLine || []);
    for (const [cell, owner] of board.entries()) {
      if (owner == null) {
        if (acting) {
          scene.targets.push({
            id: 'cell_' + cell, board: 'main', position: position(cell),
            hit_area: {x: -48, y: -48, width: 96, height: 96},
            color: '#52777f',
            aria_label: text('board_action', {mark: mark(seat), ...coordinates(cell)}),
          });
        }
        continue;
      }

      const last = cell === view.lastMove;
      if (last || winningLine.has(cell)) {
        scene.pieces.push({
          id: 'highlight_' + cell, type: winningLine.has(cell) ? 'winning_square' : 'last_square',
          board: 'main', position: position(cell), actions: [],
        });
      }
      scene.pieces.push({
        id: 'mark_' + cell, type: owner === 0 ? 'mark_x' : 'mark_o',
        board: 'main', position: position(cell), text: mark(owner), actions: [],
        aria_label: text('board_occupied', {mark: mark(owner), ...coordinates(cell)}),
        ...(last ? {animation: {kind: 'pulse', key: 'placement_' + cell}} : {}),
      });
    }

    if (Number.isInteger(view.lastMove)) {
      const cell = view.lastMove;
      const {row, col} = coordinates(cell);
      scene.pieces.push({
        id: 'latest', type: 'last_dot', board: 'main',
        position: {x: (col - 0.5) * 100 + 37, y: (row - 0.5) * 100 - 37}, actions: [],
      });
      label('last_move', text('board_last', {mark: mark(board[cell]), ...coordinates(cell)}), 497, 24, '#c5dee6');
    }

    const tapped = event?.type === 'tap' && scene.targets.find(target => target.id === event.id);
    return tapped ? {scene, make_move: {cell: Number(tapped.position.cell)}} : {scene};
  },
};
