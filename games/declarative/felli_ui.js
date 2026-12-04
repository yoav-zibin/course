const points = BOARD.positions.map(([x, y]) => ({
  x: BOARD.left + x * BOARD.unit,
  y: BOARD.top + y * BOARD.unit
}));
const stoneId = point => `stone_${point}`;
const targetId = point => `to_${point}`;
const edgeIds = new Set(BOARD.edges.flatMap(([a, b]) => [`${a}:${b}`, `${b}:${a}`]));
const isJump = ({from, to}) => !edgeIds.has(`${from}:${to}`);

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const turn = state.turn_of_player_indices?.[0] ?? view.to_move;
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && seat != null && seat === turn;
    const actions = active ? view.actions || [] : [];
    const moves = actions.filter(move => move.from != null);
    const sources = new Set(moves.map(move => move.from));
    const canPass = actions.some(move => move.pass);
    const canStop = actions.some(move => move.stop);
    const local = {moveCount: state.move_count, seat, source: null};
    if (canStop && sources.has(view.chain)) local.source = view.chain;
    else if (previous && previous.moveCount === local.moveCount && previous.seat === seat && sources.has(previous.source)) {
      local.source = previous.source;
    }

    const event = message.event;
    let makeMove;
    if (active && event?.type === 'tap') {
      const from = [...sources].find(point => stoneId(point) === event.id);
      if (from != null && !canStop) local.source = from;
      else if (event.id === 'pass' && canPass) makeMove = {pass: true};
      else if (event.id === 'stop' && canStop) makeMove = {stop: true};
      else makeMove = moves.find(move => move.from === local.source && targetId(move.to) === event.id);
    } else if (active && event?.type === 'drop') {
      makeMove = moves.find(move => stoneId(move.from) === event.piece_id && targetId(move.to) === event.target_id);
    }
    const selected = moves.filter(move => move.from === local.source);
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const side = index => text(index === 0 ? 'ivory' : 'ebony');
    const mark = index => index === 0 ? '●' : '◆';
    const scene = {labels: [], paths: [], pieces: [], targets: [], controls: []};
    const label = (id, value, y, size, color = '#fff3df') => scene.labels.push({
      id, text: value, x: 16, y, color,
      font_size: Math.min(size, (BOARD.width - 32) / Math.max(1, Array.from(value).length * 0.64)),
    });
    const piece = (id, type, position, props = {}) =>
      scene.pieces.push({id, type, board: 'board', position, actions: [], ...props});

    let status = 'board_finished';
    let hint;
    let name;
    if (view.winner != null) {
      status = 'board_wins';
      name = side(view.winner);
      hint = 'all_taken';
    } else if (view.draw) {
      status = 'board_draw';
      hint = 'move_limit';
    } else if (state.replay) {
      status = 'history';
      hint = 'side_turn';
      name = side(turn);
    } else if (state.status !== 'over' && turn != null) {
      status = 'side_turn';
      name = side(turn);
      if (canPass) hint = 'blocked_hint';
      else if (canStop) hint = 'chain_hint';
      else if (active && local.source === null) hint = 'source_hint';
      else if (active) {
        hint = selected.every(isJump) ? 'jump_hint' : selected.some(isJump) ? 'mixed_hint' : 'step_hint';
      } else hint = 'waiting_hint';
    }
    label('status', text(status, {name}), 11, 28);
    if (hint) label('hint', text(hint, {name}), 45, 20);

    if (view.captured) {
      for (const [index, y] of [[1, 70], [0, 442]]) {
        const count = view.captured[index];
        label(`score_${index}`, text('capture_count', {mark: mark(index), name: side(index), count}),
          y, 20, '#f2d9ae');
      }
    }
    for (const [a, b] of BOARD.edges) {
      scene.paths.push({id: `line_${a}_${b}`, points: [points[a], points[b]], color: '#c6a985', width: 3});
    }

    points.forEach((position, point) => {
      const value = view.board?.[point];
      const options = moves.filter(move => move.from === point);
      const landing = selected.find(move => move.to === point);
      const incoming = moves.filter(move => move.to === point);
      if (value) {
        if (value === 2) piece(`rim_${point}`, 'ebony_rim', position);
        if (options.length) piece(`ring_${point}`, local.source === point ? 'selected' : 'source', position);
        piece(stoneId(point), value === 1 ? 'ivory' : 'ebony', position, {
          text: mark(value - 1),
          aria_label: text('stone_at', {name: side(value - 1), n: point + 1}),
          ...(options.length ? {actions: ['tap', 'move'], move_targets: options.map(move => targetId(move.to))} : {}),
        });
      } else if (landing) {
        const jump = isJump(landing);
        piece(`landing_${point}`, jump ? 'jump' : 'step', position, jump ? {text: '×'} : {});
      } else piece(`socket_${point}`, 'socket', position);

      if (incoming.length) {
        const kind = landing ? (isJump(landing) ? 'jump_to' : 'step_to') : 'board_position';
        scene.targets.push({
          id: targetId(point), board: 'board', position, color: '#00000000',
          hit_area: {x: -34, y: -34, width: 68, height: 68},
          aria_label: text(kind, {n: point + 1}),
        });
      }
    });

    if (canPass) scene.controls.push({id: 'pass', kind: 'button', label: text('pass_button')});
    if (canStop) scene.controls.push({id: 'stop', kind: 'button', label: text('stop_button')});
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  },
};
