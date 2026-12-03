const UNIT = 69;
const BOARD_X = 25;
const BOARD_Y = 130;

function position(point) {
  return {x: (point % 8 + .5) * UNIT, y: (Math.floor(point / 8) + .5) * UNIT};
}

function square(point) {
  return String.fromCharCode(97 + point % 8) + (8 - Math.floor(point / 8));
}

function victimOn(board, from, to) {
  const dr = Math.sign(Math.floor(to / 8) - Math.floor(from / 8));
  const dc = Math.sign(to % 8 - from % 8);
  if (dr && dc) return -1;
  const step = 8 * dr + dc;
  for (let point = from + step; point !== to; point += step) {
    if (board[point]) return point;
  }
  return -1;
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const board = view.board || [];
    const actor = state.acting_for_player_index;
    const playing = state.status === 'ongoing';
    const active = playing && !view.over && !state.replay && state.turn_of_player_indices?.includes(actor);
    const options = active ? view.options || [] : [];
    const strings = {...WORDS, ...state.strings};
    const text = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
    const matches = path => options.filter(move => path.every((point, index) => move.path[index] === point));
    const sources = new Set(options.map(move => move.path[0]));
    let path = previous && previous.count === state.move_count && previous.actor === actor &&
      previous.path?.length && matches(previous.path).length ? previous.path.slice() : [];
    const event = active ? message.event : null;
    const drop = event?.type === 'drop' && path.length && event.piece_id === `man_${path[path.length - 1]}`;
    const input = event?.type === 'tap' ? event.id : drop ? event.target_id : '';
    const target = /^(from|to)_0_(\d+)$/.exec(input);
    let makeMove;
    if (input === 'reset') path = [];
    if (target) {
      const point = Number(target[2]);
      if (target[1] === 'from' && !drop && path.length < 2 && sources.has(point)) {
        path = path[0] === point ? [] : [point];
      }
      if (target[1] === 'to' && path.length) {
        const next = [...path, point];
        const routes = matches(next);
        if (routes.length) {
          path = next;
          makeMove = routes.find(move => move.path.length === path.length);
        }
      }
    }

    const scene = {pieces: [], labels: [], paths: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size = 24, color = '#faf2df') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, point, extra = {}) =>
      scene.pieces.push({id, type, board: 'board_0', position: position(point), actions: [], ...extra});
    const capture = options.length > 0 && victimOn(board, ...options[0].path.slice(0, 2)) >= 0;
    const routes = path.length ? matches(path) : [];
    const landings = new Set(routes.map(move => move.path[path.length]).filter(Number.isInteger));
    const selected = path[path.length - 1];
    const draft = board.slice();
    if (path.length > 1 && !makeMove) {
      const movingPiece = draft[path[0]];
      draft[path[0]] = 0;
      for (let index = 1; index < path.length; index++) {
        const victim = victimOn(draft, path[index - 1], path[index]);
        if (victim >= 0) draft[victim] = 0;
      }
      draft[selected] = movingPiece;
    }

    const sides = [text('light_side'), text('dark_side')];
    const playerName = seat => {
      const name = state.players?.[seat]?.name || (seat === view.winner && view.winner_name) || sides[seat];
      if (!name) return '';
      const letters = Array.from(name);
      return letters.length > 16 ? letters.slice(0, 15).join('') + '…' : name;
    };
    const turn = state.turn_of_player_indices?.[0] ?? view.seat;
    if (view.over || state.status === 'over') {
      const name = playerName(view.winner);
      label('status', view.draw ? text('board_draw') : name ? text('board_wins', {name}) : text('match_ended'), BOARD_X, 8, 30);
      if (view.draw) label('phase', text('draw_limit'), BOARD_X, 46);
      else if (view.winner === 0 || view.winner === 1) {
        const lostAll = !board.some(value => value && (value > 2 ? 1 : 0) === 1 - view.winner);
        label('phase', text(lostAll ? 'all_taken' : 'blocked'), BOARD_X, 46);
      }
    } else if (playing && sides[turn]) {
      label('status', text('side_turn', {name: playerName(turn), side: sides[turn]}), BOARD_X, 8, 28);
      if (active) {
        const prompt = makeMove ? 'move_ready' : path.length > 1 ? 'chess_continue' :
          path.length ? (capture ? 'jump_prompt' : 'land_prompt') : capture ? 'capture_prompt' : 'select_prompt';
        label('phase', text(prompt), BOARD_X, 46);
      }
    } else {
      label('status', text('title'), BOARD_X, 8, 30);
    }

    const count = board.reduce((total, value) => {
      if (value) total[value > 2 ? 1 : 0]++;
      return total;
    }, [0, 0]);
    label('counts', `${sides[0]} ${count[0]}   ·   ${sides[1]} ${count[1]}`, BOARD_X, 76, 22);
    const recent = view.last?.path || [];
    if (recent.length) {
      const from = square(recent[0]), to = square(recent[recent.length - 1]);
      const route = `${from} → ${to}`;
      label('last', text(view.last.promoted ? 'last_crowned' : view.last.captures ? 'last_capture' : 'last_move',
        {route, count: view.last.captures}), BOARD_X, 105, 22);
    }
    for (let i = 0; i < 8; i++) {
      label(`file_${i}`, String.fromCharCode(97 + i), BOARD_X + position(i).x - 5, BOARD_Y + UNIT * 8 + 3, 18);
      label(`rank_${i}`, String(8 - i), BOARD_X - 17, BOARD_Y + position(i * 8).y - 10, 18);
    }

    for (const [point, value] of draft.entries()) {
      const destination = !makeMove && landings.has(point);
      const source = !makeMove && path.length < 2 && sources.has(point);
      if (!path.length && recent.includes(point)) {
        piece(`recent_${point}`, 'recent', point);
      }
      if (point === selected) piece(`selected_${point}`, 'selected', point);
      else if (source) piece(`source_${point}`, 'source', point);
      if (value) {
        piece(`man_${point}`, value > 2 ? 'dark_man' : 'light_man', point, {
          ...(value % 2 === 0 ? {text: '◆'} : {}),
          ...(point === selected && !makeMove && landings.size ? {
            actions: ['move'],
            move_targets: Array.from(landings, landing => `to_0_${landing}`)
          } : {})
        });
      }
      if (destination) piece(`landing_${point}`, capture ? 'jump' : 'hint', point);
      if (destination || source) {
        scene.targets.push({
          id: `${destination ? 'to' : 'from'}_0_${point}`, board: 'board_0', position: position(point),
          hit_area: {x: -UNIT / 2, y: -UNIT / 2, width: UNIT, height: UNIT},
          color: '#00000000',
          aria_label: text(destination ? (capture ? 'jump_target' : 'chess_destination') : 'chess_origin', {square: square(point)})
        });
      }
    }
    if (path.length > 1 && !makeMove) {
      scene.paths.push({id: 'route', color: '#fce5a8', width: 4, points: path.map(point => {
        const pos = position(point);
        return {x: BOARD_X + pos.x, y: BOARD_Y + pos.y};
      })});
    }
    if (path.length && !makeMove) scene.controls.push({id: 'reset', label: text('chess_reset'), kind: 'button'});
    return {scene, local_state: {count: state.move_count, actor: actor ?? null, path},
      ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view, scene) {
    const path = view.last?.path;
    if (!path) return null;
    const pieceId = `man_${path[path.length - 1]}`;
    if (!scene.pieces.some(piece => piece.id === pieceId)) return [];
    return [{
      piece_id: pieceId,
      path: path.map(point => ({board: 'board_0', position: position(point)})),
      duration_ms: Math.min(1600, 240 * (path.length - 1)),
    }];
  }
};
