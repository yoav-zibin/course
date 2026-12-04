const CELL = 69;
const BOARD_X = 24;
const BOARD_Y = 124;
const COLOURS = ['brown', 'green', 'red', 'yellow', 'pink', 'purple', 'blue', 'orange'];

const position = (point) => ({
  x: (point % 8 + 0.5) * CELL,
  y: (7.5 - Math.floor(point / 8)) * CELL,
});

const gameUI = {
  getLastMoveAnimations(view) {
    const move = view.last_move;
    if (!move) return [];
    const board = 'board_0';
    return [{piece_id: `tower_${move.seat}_${move.colour}`,
      path: [move.from, move.to].map(point => ({board, position: position(point)}))}];
  },

  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && seat != null && seat === turn;
    const text = (key, args = {}) =>
      (state.strings?.[key] || WORDS[key]).replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const name = (player) => {
      const chars = Array.from(state.players?.[player]?.name || '');
      return chars.length > 24 ? chars.slice(0, 23).join('') + '…' : chars.join('');
    };
    const side = ['black_player', 'white_player'];
    const coordinate = (point) => String.fromCharCode(97 + point % 8) + (1 + Math.floor(point / 8));
    const colour = (index) => text('colour_' + COLOURS[index]);

    const options = active ? view.options || [] : [];
    const movesBySource = new Map();
    const sourceById = new Map();
    view.towers?.forEach((towers, player) => towers.forEach((point, index) => {
      sourceById.set(`tower_${player}_${index}`, point);
    }));
    for (const move of options) {
      if (!movesBySource.has(move.from)) movesBySource.set(move.from, []);
      movesBySource.get(move.from).push(move);
    }
    const forced = movesBySource.size === 1 ? options[0].from : null;
    const sameTurn = previous?.count === state.move_count && previous?.seat === seat;
    let selected = forced ?? (sameTurn && movesBySource.has(previous.selected) ? previous.selected : null);
    const event = active ? message.event : null;
    let makeMove;
    if (event?.type === 'tap') {
      const source = sourceById.get(event.id);
      if (movesBySource.has(source)) {
        selected = source === selected ? forced : source;
      } else {
        makeMove = movesBySource.get(selected)?.find(move => event.id === 'to_' + move.to);
      }
    } else if (event?.type === 'drop') {
      const source = sourceById.get(event.piece_id);
      if (source === selected) {
        makeMove = movesBySource.get(source)?.find(move => event.target_id === 'to_' + move.to);
      }
    }

    const scene = {pieces: [], labels: [], targets: []};
    const label = (id, content, x, y, size = 25) => {
      scene.labels.push({id, text: content, x, y, font_size: size, color: '#f8f0dd'});
    };
    const piece = (id, type, pos, extra = {}) => {
      scene.pieces.push({id, type, board: 'board_0', position: pos, actions: [], ...extra});
    };
    const last = view.last_move;
    if (state.status === 'over' || view.winner != null || view.draw) {
      const winner = view.winner;
      label('status', winner != null ? text('board_wins', {name: name(winner)}) :
        text(view.draw ? 'board_draw' : 'board_finished'), 24, 10, 30);
      if (winner != null && last) label('instruction', text(last.deadlock ? 'deadlock' : 'home_win'), 24, 48);
    } else if (turn != null) {
      label('status', text(active ? 'board_turn' : 'turn_of', {name: name(turn)}), 24, 10, 30);
      if (view.required >= 0) {
        label('instruction', text('required_tower', {colour: colour(view.required), number: view.required + 1}), 24, 48);
      } else if (active) {
        label('instruction', text(selected === null ? 'select_hint' : 'move_hint'), 24, 48);
      }
      if (last?.passes) label('passes', text('blocked_pass'), 24, 80, 22);
    }
    label('white', text(side[1], {name: name(1)}), BOARD_X, 98, 21);
    label('black', text(side[0], {name: name(0)}), BOARD_X, 704, 21);

    const occupied = new Set(sourceById.values());
    view.grid?.forEach((index, point) => {
      const pos = position(point);
      piece('tile_' + point, 'tower_tile_' + index, pos);
      if (point === last?.from || point === last?.to) {
        piece('last_' + point, 'last_square', pos, {z: 1});
      }
      if (!occupied.has(point)) {
        piece('tile_number_' + point, 'tile_number', {x: pos.x + 22, y: pos.y - 22},
          {text: String(index + 1), z: 2});
      }
    });
    for (let i = 0; i < 8; i++) {
      label('rank_' + i, String(8 - i), 6, BOARD_Y + i * CELL + 24, 17);
      label('file_' + i, String.fromCharCode(97 + i), BOARD_X + i * CELL + 29, BOARD_Y + 554, 17);
    }
    const visibleTargets = new Set((movesBySource.get(selected) || []).map(move => move.to));
    for (const to of visibleTargets) {
      const pos = position(to);
      piece('hint_' + to, 'hint', pos, {z: 3});
      scene.targets.push({
        id: 'to_' + to, board: 'board_0', position: pos, color: '#00000000',
        hit_area: {x: -CELL / 2, y: -CELL / 2, width: CELL, height: CELL},
        aria_label: text('landing', {square: coordinate(to), colour: colour(view.grid[to]), number: view.grid[to] + 1}),
      });
    }

    view.towers?.forEach((towers, player) => towers.forEach((point, index) => {
      const id = `tower_${player}_${index}`;
      const pos = position(point);
      const sourceMoves = movesBySource.get(point) || [];
      if (sourceMoves.length) {
        piece('available_' + point, point === selected ? 'selected' : 'available', pos, {z: 3});
      }
      piece(id, player === 0 ? 'dark_man' : 'light_man', pos, {
        z: 4,
        aria_label: text(player === 0 ? 'black_on_square' : 'white_on_square', {
          square: coordinate(point), colour: colour(view.grid[point]), tower: colour(index),
        }),
        actions: point === selected ? (forced === null ? ['tap', 'move'] : ['move']) : sourceMoves.length ? ['tap'] : [],
        ...(point === selected ? {move_targets: sourceMoves.map(move => 'to_' + move.to), selected: true} : {}),
      });
      piece(id + '_colour', 'tower_dot_' + index, {x: 0, y: 0}, {parent: id, text: String(index + 1), z: 5});
    }));
    return {scene, local_state: {count: state.move_count, seat, selected}, ...(makeMove ? {make_move: makeMove} : {})};
  },
};
