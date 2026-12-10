const SIZE = 5;
const STEP = 82;
const CENTER = 69;
const TOP = 136;
const MARKS = ['●', '◆'];

function position(point) {
  return {x: CENTER + STEP * (point % SIZE), y: TOP + STEP * Math.floor(point / SIZE)};
}

function coordinate(point) {
  return 'ABCDE'[point % SIZE] + (Math.floor(point / SIZE) + 1);
}

function waypoint(point) {
  return {board: 'board', position: position(point)};
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const turn = state.turn_of_player_indices?.[0];
    const over = state.status === 'over';
    const active = state.status === 'ongoing' && !state.replay &&
      turn != null && turn === state.acting_for_player_index;
    const moves = active ? view.actions || [] : [];
    const placing = view.reserve?.some(Boolean);
    const sources = new Set(moves.filter(move => move.a >= 0).map(move => move.a));
    const local = {ply: state.move_count, turn, source: null};
    if (previous?.ply === local.ply && previous?.turn === turn && sources.has(previous.source)) {
      local.source = previous.source;
    }

    let makeMove;
    const tap = message.event?.type === 'tap' && /^(source|to)_(\d+)$/.exec(message.event.id);
    if (active && tap) {
      const point = Number(tap[2]);
      if (tap[1] === 'source' && sources.has(point)) {
        local.source = local.source === point ? null : point;
      } else if (tap[1] === 'to') {
        makeMove = moves.find(move => move.a === (local.source ?? -1) && move.b === point);
      }
    }

    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const player = index => {
      const name = state.players?.find(seat => seat.player_index === index)?.name ??
        state.players?.[index]?.name ?? text('board_seat', {n: index + 1});
      const characters = Array.from(name);
      return characters.length > 20 ? characters.slice(0, 19).join('') + '…' : name;
    };
    const scene = {labels: [], pieces: [], targets: []};
    const label = (id, content, x, y, font_size = 21, color = '#fbf4fa') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const painted = (id, type, point, mark) =>
      scene.pieces.push({id, type, ...waypoint(point), actions: [], ...(mark ? {text: mark} : {})});
    const target = (id, point, name) => scene.targets.push({
      id, ...waypoint(point), color: '#00000000',
      hit_area: {x: -40, y: -40, width: 80, height: 80},
      aria_label: name,
    });

    let heading = text('title');
    let hint = text('board_goal');
    if (over) {
      heading = view.winner != null ? text('board_wins', {name: player(view.winner)}) :
        text(view.draw ? 'board_draw' : 'board_finished');
      if (view.draw) hint = text('board_repeated');
      else if (view.winner != null) hint = text('board_pattern');
    } else if (turn != null) {
      heading = `${MARKS[turn]}  ${text('board_plays', {name: player(turn)})}`;
      if (active) {
        hint = text(placing ? 'board_place_hint' :
          local.source == null ? 'board_source_hint' : 'board_slide_hint');
      }
    }
    label('status', heading, 24, 18, heading.length > 25 ? 22 : 29);
    label('hint', hint, 24, 57, hint.length > 42 ? 18 : 21);

    const board = view.board || [];
    const last = view.last_move;
    const destinations = new Set(moves.filter(move => move.a === (local.source ?? -1)).map(move => move.b));
    for (let point = 0; point < SIZE * SIZE; point++) {
      const value = board[point] || 0;
      const source = sources.has(point);
      const destination = destinations.has(point);
      painted(`cell_${point}`, 'cell', point);
      if (value) {
        if (view.winner != null && value === view.winner + 1 && over) painted(`win_${point}`, 'win', point);
        else if (point === local.source) painted(`selected_${point}`, 'selected', point);
        else if (source) painted(`source_ring_${point}`, 'source', point);
        painted(`stone_${point}`, value === 1 ? 'first' : 'second', point, MARKS[value - 1]);
      } else {
        painted(`point_${point}`, destination ? 'destination' : 'socket', point);
      }
      if (point === last?.b) {
        const center = position(point);
        scene.pieces.push({
          id: 'last_mark', type: 'last', board: 'board', actions: [],
          position: {x: center.x + 29, y: center.y - 28},
        });
      }
      if (source) target(`source_${point}`, point, text('board_select', {n: coordinate(point)}));
      if (destination) target(`to_${point}`, point, text(placing ? 'board_place_at' : 'board_slide_to', {n: coordinate(point)}));
    }

    for (let index = 0; index < SIZE; index++) {
      label(`file_${index}`, 'ABCDE'[index], position(index).x - 6, 91, 15, '#ead8e4');
      label(`rank_${index}`, String(index + 1), 15, position(index * SIZE).y - 9, 15, '#ead8e4');
    }
    if (placing && !over) {
      label('reserve', text('board_reserve', {a: view.reserve[0], b: view.reserve[1]}), 24, 513);
    } else if (!over) {
      label('goal', text('board_goal'), 24, 513, 18);
    }
    if (last) {
      const args = {to: coordinate(last.b), from: last.a >= 0 ? coordinate(last.a) : ''};
      label('last', text(last.a >= 0 ? 'board_last_slide' : 'board_last_place', args), 24, 544, 18, '#ead8e4');
    }

    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view) {
    const move = view.last_move;
    if (!move || move.a < 0) return null;
    return [{piece_id: `stone_${move.b}`, path: [waypoint(move.a), waypoint(move.b)]}];
  },
};
