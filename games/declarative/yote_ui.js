const YOTE_BOARD = 'board_0';
const CELL = 64;
const BOARD_X = 18;
const BOARD_Y = 98;
const STONES = ['light_man', 'dark_man'];

function position(cell) {
  return {x: (cell % 6 + 0.5) * CELL, y: (Math.floor(cell / 6) + 0.5) * CELL};
}

function square(cell) {
  return String.fromCharCode(97 + cell % 6) + (5 - Math.floor(cell / 6));
}

function isJump(move) {
  return [2, 12].includes(Math.abs(move.to - move.from));
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && seat === turn && seat === view.seat;
    const moves = active ? view.options || [] : [];
    const sources = new Set(moves.filter(move => move.from !== undefined).map(move => move.from));
    const placement = new Map(moves.filter(move => move.place !== undefined).map(move => [move.place, move]));
    const current = active && previous?.count === state.move_count && previous?.seat === seat;
    let from = current && sources.has(previous.from) ? previous.from : null;
    const fromMoves = () => moves.filter(move => move.from === from);
    let to = current && from !== null && fromMoves().some(move => move.to === previous.to && move.remove !== undefined)
      ? previous.to : null;
    const scene = {pieces: [], labels: [], paths: [], targets: [], controls: []};
    const strings = {...WORDS, ...state.strings};
    const text = (key, args) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args?.[name] ?? token);
    const targets = new Map();
    const offer = (id, cell, action, change) => {
      targets.set(id, change);
      scene.targets.push({id, board: YOTE_BOARD, position: position(cell), color: '#00000000',
        hit_area: {x: 0, y: 0, width: CELL, height: CELL}, aria_label: text(action, {square: square(cell)})});
    };
    const piece = (id, type, cell, extra = {}) =>
      scene.pieces.push({id, type, board: YOTE_BOARD, position: position(cell), ...extra});
    const label = (id, value, x, y, font_size, color = '#f5f1e8') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const playerName = index => {
      const name = state.players?.[index]?.name || text(index === 0 ? 'light' : 'dark');
      const chars = Array.from(name);
      return chars.length > 15 ? chars.slice(0, 14).join('') + '…' : name;
    };

    function render() {
      targets.clear();
      for (const list of Object.values(scene)) list.length = 0;
      const over = state.status === 'over' || view.over;
      const board = view.board || [];
      const last = view.last_move;
      const draft = to !== null;
      const jumped = draft ? (from + to) / 2 : null;
      const selectedMoves = from === null ? [] : fromMoves().filter(move => !draft || move.to === to);
      const destinations = new Map(selectedMoves.map(move => [draft ? move.remove : move.to, move]));
      label('turn', over ? view.draw ? text('board_draw') : Number.isInteger(view.winner)
        ? text('board_wins', {name: playerName(view.winner)}) : text('board_finished')
        : turn === undefined ? text('title') : text('turn_name', {name: playerName(turn)}), 18, 9, 22);
      const prompt = over
        ? view.draw ? 'turn_limit' : Number.isInteger(view.winner) ? 'blocked' : null
        : active ? draft ? 'remove_prompt' : from !== null ? 'choose_destination'
          : placement.size ? sources.size ? 'place_or_move' : 'place_prompt' : 'select_prompt' : null;
      if (prompt) label('prompt', text(prompt), 18, 43, 18, '#fae1a5');
      for (const [index, count] of (view.hand || []).entries()) {
        const x = 28 + 202 * index;
        scene.pieces.push({id: 'reserve_' + index, type: STONES[index], board: 'background',
          position: {x, y: 80}, text: index === 1 ? '•' : '', scale: 0.43});
        label('reserve_count_' + index, text('reserve_short', {count}), x + 20, 68, 17);
      }

      for (const [cell, original] of board.entries()) {
        const landing = last?.place ?? last?.to;
        const captured = last && (cell === last.remove || (isJump(last) && cell === (last.from + last.to) / 2));
        if (last && (cell === landing || cell === last.from || captured)) {
          piece('last_' + cell, captured ? 'captured' : 'last', cell, captured ? {text: '×'} : {});
        }

        const value = draft && (cell === from || cell === jumped) ? 0 : draft && cell === to ? board[from] : original;
        if (cell === (draft ? to : from)) {
          piece('selected_' + cell, 'selected', cell);
        } else if (!draft && sources.has(cell)) {
          piece('source_' + cell, 'source', cell);
        }
        if (value) {
          piece('man_' + cell, STONES[value - 1], cell, {text: value === 2 ? '•' : '',
            aria_label: text('stone_at', {side: text(value === 1 ? 'light' : 'dark'), square: square(cell)})});
        }

        const destination = destinations.get(cell);
        if (destination) {
          const capture = isJump(destination);
          piece('target_' + cell, draft ? 'remove' : capture ? 'jump' : 'step', cell,
            draft ? {text: '×'} : capture ? {text: '↟'} : {});
          offer('to_' + cell, cell, draft ? 'remove_at' : capture ? 'jump_at' : 'chess_destination', () => {
            if (draft || destination.remove === undefined) return destination;
            to = cell;
          });
        } else if (!draft && sources.has(cell)) {
          offer('from_' + cell, cell, 'chess_origin', () => { from = from === cell ? null : cell; });
        } else if (from === null && placement.has(cell)) {
          piece('placement_dot_' + cell, 'place', cell);
          offer('place_' + cell, cell, 'place_at', () => placement.get(cell));
        }
      }

      if (draft) {
        const points = [from, to].map(cell => {
          const pos = position(cell);
          return {x: BOARD_X + pos.x, y: BOARD_Y + pos.y};
        });
        scene.paths.push({id: 'draft_jump', points, color: '#ffe397', width: 4});
        piece('draft_capture', 'captured', jumped, {text: '×'});
      }
      if (from !== null) scene.controls.push({id: 'reset', label: text(draft ? 'cancel_jump' : 'chess_reset'), kind: 'button'});

      if (last) {
        const key = last.place !== undefined ? 'last_place' : last.remove !== undefined ? 'last_capture_two'
          : isJump(last) ? 'last_capture_one' : 'last_step';
        label('last_move', text(key, {from: square(last.from ?? last.place),
          to: square(last.to ?? last.place)}), 18, 431, 17, '#c4e8de');
      }
    }

    render();
    const event = active && message.event?.type === 'tap' ? message.event.id : null;
    let makeMove;
    if (event === 'reset' && from !== null) {
      from = to = null;
      render();
    } else if (targets.has(event)) {
      makeMove = targets.get(event)();
      if (!makeMove) render();
    }
    return {scene, local_state: {count: state.move_count, seat, from, to}, ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view, scene) {
    const last = view.last_move;
    if (last?.from === undefined || !scene.pieces.some(piece => piece.id === 'man_' + last.to)) return null;
    const points = isJump(last) ? [last.from, (last.from + last.to) / 2, last.to] : [last.from, last.to];
    return [{piece_id: 'man_' + last.to, path: points.map(cell => ({board: YOTE_BOARD, position: position(cell)}))}];
  }
};
