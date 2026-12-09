const MARKS = ['', 'X', 'O', '—'];
const COLORS = ['#f4f6fa', '#f9dc97', '#a9e4f3'];
const CELL = 50;
const STEP = 175;
const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
];

function cellPosition(board, cell) {
  return {
    x: 47 + board % 3 * STEP + cell % 3 * CELL,
    y: 114 + Math.floor(board / 3) * STEP + Math.floor(cell / 3) * CELL
  };
}

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      Number.isInteger(turn) && turn === state.acting_for_player_index;
    const moves = new Map((active ? view.actions || [] : []).map(move => [`to_${move.at}`, move]));
    const makeMove = message.event?.type === 'tap' ? moves.get(message.event.id) : undefined;

    const strings = {...WORDS, ...state.strings};
    const text = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
    const scene = {labels: [], pieces: [], targets: []};
    const label = (id, content, y, font_size, color = COLORS[0]) =>
      scene.labels.push({id, text: content, x: 22, y, font_size, color});
    const piece = (id, type, position, z, extra = {}) =>
      scene.pieces.push({id, type, board: 'board', position, z, actions: [], ...extra});
    const markedName = seat => {
      const name = state.players?.[seat]?.name || MARKS[seat + 1];
      const characters = Array.from(name);
      const shortName = characters.length > 20 ? characters.slice(0, 19).join('') + '…' : name;
      return text('marked_player', {name: shortName, mark: MARKS[seat + 1]});
    };
    if (state.status === 'over') {
      label('status', Number.isInteger(view.winner)
        ? text('board_wins', {name: markedName(view.winner)})
        : text(view.draw ? 'board_draw' : 'board_finished'), 13, 30);
    } else if (state.replay) {
      label('status', text('board_history'), 13, 30);
    } else if (Number.isInteger(turn)) {
      label('status', text(active ? 'marked_turn' : 'board_wait', {name: markedName(turn)}),
        13, 30, COLORS[turn + 1]);
    }
    if (active) {
      label('hint', text(Number.isInteger(view.forced) ? 'forced_hint' : 'free_hint'), 51, 21);
    }

    const winningMark = Number.isInteger(view.winner) ? view.winner + 1 : 0;
    const winningBoards = new Set(winningMark
      ? LINES.filter(line => line.every(board => view.boards?.[board] === winningMark)).flat()
      : []);
    const latestBoard = Number.isInteger(view.last_at) ? Math.floor(view.last_at / 9) : -1;

    for (let board = 0; board < 9; board++) {
      const result = view.boards?.[board] || 0;
      const center = cellPosition(board, 4);
      if (winningBoards.has(board)) {
        piece(`win_${board}`, 'win_frame', center, 0);
      } else if (result && latestBoard === board) {
        piece(`recent_board_${board}`, 'recent_board', center, 0);
      } else if (state.status === 'ongoing' && !state.replay && view.forced === board) {
        piece(`forced_${board}`, 'forced_board', center, 0);
      }

      const boardType = ['open_board', 'claimed_x', 'claimed_o', 'drawn_board'][result];
      piece(`board_${board}`, boardType, center, 1, result ? {
        text: MARKS[result],
        aria_label: result === 3
          ? text('drawn_board', {board: board + 1})
          : text('claimed_board', {board: board + 1, mark: MARKS[result]})
      } : {});
      if (result) continue;

      for (let cell = 0; cell < 9; cell++) {
        const at = board * 9 + cell;
        const position = cellPosition(board, cell);
        const mark = view.cells?.[at] || 0;
        const id = `to_${at}`;
        const legal = moves.has(id);
        piece(`cell_${at}`, legal ? 'legal_cell' : 'cell', position, 2);
        if (at === view.last_at) piece(`recent_cell_${at}`, 'recent_cell', position, 3);
        if (mark) {
          piece(`mark_${at}`, mark === 1 ? 'mark_x' : 'mark_o', position, 4, {text: MARKS[mark]});
        }
        if (legal) {
          scene.targets.push({
            id, board: 'board', position, color: '#00000000',
            hit_area: {x: -CELL / 2, y: -CELL / 2, width: CELL, height: CELL},
            aria_label: text('play_cell', {board: board + 1, cell: cell + 1})
          });
        }
      }
    }
    return {scene, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
