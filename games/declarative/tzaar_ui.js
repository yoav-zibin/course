const KINDS = ['name_tott', 'name_tzarra', 'name_tzaar'];
const MARKS = ['', '○', '◎'];
const COLORS = ['#f8ecd5', '#91bddd'];
const BOARD_OFFSET = 90;
const DESTINATION_SHAPE = {
  kind: 'polygon',
  points: [[-10, -24], [10, -24], [24, -10], [24, 10], [10, 24], [-10, 24],
    [-24, 10], [-24, -10]].map(([x, y]) => ({x, y})),
};
const cell = index => ({cell: String(index)});
const top = stack => stack[stack.length - 1];

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const view = state.view;
    const over = state.status === 'over' || view.winner != null;
    const active = !over && state.status === 'ongoing' && !state.replay &&
      view.turn === state.acting_for_player_index;
    const key = state.move_count + ':' + view.turn;
    const w = {...WORDS, ...state.strings};
    const t = (name, args = {}) => w[name].replace(/\{(\w+)\}/g, (_, slot) => args[slot] ?? '');
    const names = state.players.map(player => {
      const letters = Array.from(player.name);
      return letters.length <= 14 ? player.name : letters.slice(0, 13).join('') + '…';
    });
    const scene = {labels: [], pieces: [], targets: [], controls: [], paths: []};
    const label = (id, text, x, y, size, width, color = '#f8ecd5') => {
      const font_size = Math.min(size, width / Math.max(1, Array.from(text).length * .68));
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const piece = (id, type, position, extra = {}) =>
      scene.pieces.push({id, type, position, board: 'main', actions: [], ...extra});
    const kind = stack => t(KINDS[top(stack) % 3]);
    const options = new Map();
    if (active) {
      for (const [from, to] of view.legal_moves) {
        if (!options.has(from)) options.set(from, []);
        options.get(from).push(to);
      }
    }
    let from = key === previous?.key && options.has(previous.from) ? previous.from : null;
    const priorDestinations = options.get(from) || [];
    const target = /^to_(\d+)$/.exec(event);
    const source = /^stack_(\d+)$/.exec(event);
    let move;
    if (active && target && priorDestinations.includes(Number(target[1]))) {
      move = {type: 'move', from, to: Number(target[1])};
    } else if (active && event === 'pass' && view.can_pass) {
      move = {type: 'pass'};
    } else if (source && options.has(Number(source[1])) && !priorDestinations.includes(Number(source[1]))) {
      from = from === Number(source[1]) ? null : Number(source[1]);
    } else if (event === 'cancel') {
      from = null;
    }
    if (move) from = null;
    const destinations = options.get(from) || [];

    const winner = view.winner;
    const turn = view.turn;
    const status = over ? (winner == null ? t('over') : t('wins', {name: names[winner]})) :
      t(active ? 'your_turn' : 'waiting', {name: names[turn]});
    label('status', status, 16, 11, 29, 488, COLORS[over ? winner : turn]);
    const phase = view.opening ? 'opening' : view.phase === 'choice' ? 'choice_phase' : 'capture_phase';
    if (over && winner != null) {
      const missing = view.top_counts[1 - winner].indexOf(0);
      const reason = view.reason === 'blocked' ? 'no_capture' :
        view.last?.kind === 'stack' ? 'last_buried' : 'last_taken';
      label('reason', t(reason, {kind: t(KINDS[missing] || 'name_tott')}), 16, 51, 22, 488);
    } else if (!over) {
      const instruction = state.replay ? t('review_board') : t(phase);
      label('phase', instruction, 16, 48, 23, 488);
      if (active) {
        const prompt = from === null ? 'pick_source' :
          view.phase === 'choice' ? 'pick_target' : 'pick_capture';
        label('prompt', t(prompt), 16, 76, 21, 488, '#c1d9cf');
      }
    }

    const last = view.last;
    if (last && last.kind !== 'pass') {
      const pathPoints = [last.from, last.to].map(index => {
        const [x, y] = POINTS[index];
        return {x, y: y + BOARD_OFFSET};
      });
      scene.paths.push({id: 'last_path', points: pathPoints, width: 6, color: '#e9b769'});
      piece('last_origin', 'last_origin', cell(last.from));
    }
    view.board.forEach((stack, index) => {
      if (!stack.length) return;
      const id = 'stack_' + index;
      const owner = Math.floor(top(stack) / 3);
      const legalSource = options.has(index) && !destinations.includes(index);
      const position = cell(index);
      piece(id, 'stone_' + owner, position, {
        text: MARKS[top(stack) % 3], selected: from === index,
        actions: legalSource ? ['tap'] : [],
        aria_label: t('piece', {cell: index + 1, kind: kind(stack), height: stack.length}),
      });
      if (stack.length > 1) piece('height_' + index, 'height', {x: 13, y: 13}, {
        parent: id, text: String(stack.length), z: 1,
      });
    });
    for (const to of destinations) {
      const stack = view.board[to];
      const capture = Math.floor(top(stack) / 3) !== turn;
      scene.targets.push({
        id: 'to_' + to, board: 'main', position: cell(to),
        aria_label: t(capture ? 'capture_move' : 'stack_move',
          {from: from + 1, to: to + 1, height: view.board[from].length + stack.length}),
        color: capture ? '#ff8a7b65' : '#77e5bd65',
        hit_shape: DESTINATION_SHAPE,
      });
      piece('action_' + to, capture ? 'capture' : 'combine', {x: 0, y: -16}, {
        parent: 'stack_' + to, text: capture ? '×' : '+', z: 2,
      });
    }

    for (const [seat, counts] of view.top_counts.entries()) {
      const x = 16 + seat * 258;
      const color = COLORS[seat];
      label('player_' + seat, '●  ' + names[seat], x, 565, 25, 238, color);
      for (const [column, type] of [2, 1, 0].entries()) {
        label('type_' + seat + '_' + type, t(KINDS[type]), x + 80 * column, 594, 18, 75, color);
        label('count_' + seat + '_' + type, String(counts[type]), x + 80 * column, 616, 23, 75, color);
      }
    }
    if (last) {
      const lastText = last.kind === 'pass' ? t('passed') :
        t(last.kind === 'capture' ? 'capture_move' : 'stack_move',
          {from: last.from + 1, to: last.to + 1, height: view.board[last.to].length});
      label('last', lastText, 16, 649, 20, 488, '#e9b769');
    }
    if (active && view.can_pass) scene.controls.push({id: 'pass', kind: 'button', label: t('pass')});
    if (from !== null) scene.controls.push({id: 'cancel', kind: 'button', label: t('clear_selection')});
    return {scene, local_state: {key, from}, ...(move ? {make_move: move} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view.last;
    if (!last || last.kind === 'pass') return [];
    return [{
      piece_id: 'stack_' + last.to,
      path: [last.from, last.to].map(index => ({board: 'main', position: cell(index)})),
    }];
  },
};
