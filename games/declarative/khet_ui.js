const BOARD = 'board_0';
const CELL = 54;
const LEFT = 24;
const TOP = 86;
const KINDS = ['', 'pyramid', 'scarab', 'anubis', 'pharaoh', 'sphinx'];
const COLORS = ['silver', 'red'];
const DIRECTIONS = ['north', 'east', 'south', 'west'];
const position = point => ({x: (point % 10 + .5) * CELL, y: (Math.floor(point / 10) + .5) * CELL});
const square = point => String.fromCharCode(65 + point % 10) + (8 - Math.floor(point / 10));
const pieceId = point => 'khet_piece_' + point;
const targetId = point => 'khet_target_' + point;
const rotationId = dir => dir < 0 ? 'rotate_left' : 'rotate_right';
const pieceColor = code => COLORS[+(code >= 10)];
const pointFrom = (id, prefix) => {
  const match = new RegExp('^' + prefix + '_(\\d+)$').exec(id || '');
  return match ? Number(match[1]) : null;
};

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || [];
    const turn = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && seat != null && turn === seat;
    const moves = active ? view.options || [] : [];
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const colorName = index => text('color_' + COLORS[index]);
    const player = index => {
      const name = state.players?.find(row => row.player_index === index)?.name || state.players?.[index]?.name;
      return name ? text(COLORS[index] + '_player', {name}) : colorName(index);
    };
    const describe = point => {
      const code = board[point];
      return text('piece_on', {color: text('color_' + pieceColor(code)), piece: text('piece_' + KINDS[code % 10]),
        point: square(point), facing: text('facing_' + DIRECTIONS[view.rot[point]])});
    };

    const bySource = new Map();
    for (const move of moves) {
      const point = move.from ?? move.rotate;
      if (!bySource.has(point)) bySource.set(point, []);
      bySource.get(point).push(move);
    }
    let selected = previous?.ply === view.moves && previous?.seat === seat && bySource.has(previous?.selected)
      ? previous.selected : null;
    const event = active ? message.event : null;
    let makeMove;
    if (event?.type === 'drop') {
      const from = pointFrom(event.piece_id || event.id, 'khet_piece');
      const to = pointFrom(event.target_id, 'khet_target');
      makeMove = bySource.get(from)?.find(move => move.to === to);
    } else if (event?.type === 'tap') {
      const from = pointFrom(event.id, 'khet_piece');
      const to = pointFrom(event.id, 'khet_target');
      if (bySource.has(from)) selected = selected === from ? null : from;
      else if (event.id === 'clear_selection') selected = null;
      else if (selected !== null) {
        makeMove = bySource.get(selected).find(move =>
          move.to !== undefined ? move.to === to : rotationId(move.dir) === event.id);
      }
    }
    if (makeMove) selected = null;
    const choices = bySource.get(selected) || [];
    const highlighted = new Set(choices.map(move => move.to).filter(Number.isInteger));
    const scene = {pieces: [], labels: [], paths: [], targets: [], controls: []};
    const label = (id, value, y, size, color = '#ffeccd', x = LEFT) =>
      scene.labels.push({id, text: value, x, y, font_size: Math.min(size, 875 / Math.max(1, Array.from(value).length)), color});
    const decoration = (id, type, point, options = {}) =>
      scene.pieces.push({id, type, board: BOARD, position: position(point), actions: [], ...options});

    const won = view.winner === 0 || view.winner === 1;
    const finished = state.status === 'over' || view.draw || won;
    if (won) label('status', text('board_wins', {name: player(view.winner)}), 11, 29);
    else if (view.draw) label('status', text('move_cap_draw'), 11, 29);
    else if (finished) label('status', text('board_finished'), 11, 29);
    else if (turn === 0 || turn === 1) label('status', text('turn_color', {name: player(turn)}), 11, 29);
    else label('status', text('waiting_platform'), 11, 29);

    if (state.replay) label('prompt', text('replay_read_only'), 51, 21);
    else if (active && selected === null) label('prompt', text('select_piece'), 51, 21);
    else if (selected !== null) {
      const args = {piece: text('piece_' + KINDS[board[selected] % 10]), point: square(selected)};
      label('prompt', text(highlighted.size ? 'selected_actions' : 'selected_rotate', args), 51, 21, '#ffd589');
    } else if (!finished && state.status === 'ongoing') {
      label('prompt', text(state.my_player_index == null ? 'spectating' : 'waiting_for', {names: player(turn ?? 0)}), 51, 21);
    }

    for (let i = 0; i < 10; i++) label('file_' + i, String.fromCharCode(65 + i), 522, 16,
      '#f6ddb2', LEFT + (i + .5) * CELL - 5);
    for (let i = 0; i < 8; i++) label('rank_' + i, String(8 - i), TOP + (i + .5) * CELL - 9, 16, '#f6ddb2', 7);

    for (let point = 0; point < 80; point++) {
      if (bySource.has(point)) decoration('ready_' + point, point === selected ? 'selected_tile' : 'source_tile', point);
      const code = board[point];
      if (highlighted.has(point)) {
        scene.targets.push({id: targetId(point), board: BOARD, position: position(point),
          color: '#00000000', hit_area: {x: 0, y: 0, width: CELL - 2, height: CELL - 2},
          aria_label: text(code ? 'swap_target' : 'move_to_point', {point: square(point)})});
        decoration('destination_' + point, code ? 'swap_tile' : 'move_dot', point);
      }
      if (!code) continue;
      const type = KINDS[code % 10];
      scene.pieces.push({id: pieceId(point), type: 'carved', asset: pieceColor(code) + '_' + type,
        board: BOARD, position: position(point), rotation: type === 'pharaoh' ? 0 : view.rot[point] * 90,
        z: 10, aria_label: describe(point), actions: bySource.has(point) ? ['tap'] : [],
        selected: point === selected,
        move_targets: point === selected ? [...highlighted].map(targetId) : []});
    }

    const shot = view.last;
    if (shot) {
      const points = shot.path.map(point => {
        const pos = position(point);
        return {x: LEFT + pos.x, y: TOP + pos.y};
      });
      if (points.length > 1) scene.paths.push(
        {id: 'beam_glow', points, color: '#b63729', width: 10},
        {id: 'beam_core', points, color: '#fff6b8', width: 4},
      );
      if (shot.hit >= 0) decoration('last_hit', shot.destroyed ? 'destroyed_tile' : 'blocked_tile', shot.hit, {z: 20});
      const point = shot.hit >= 0 ? square(shot.hit) : '';
      label('shot', text('shot_number', {count: view.moves, color: colorName(shot.shooter)}), 548, 17, '#f6ddb2');
      if (shot.destroyed) {
        label('detail', text('shot_destroyed', {point, color: text('color_' + pieceColor(shot.destroyed)),
          piece: text('piece_' + KINDS[shot.destroyed % 10])}), 569, 21);
      } else {
        label('detail', text(shot.hit >= 0 ? 'last_shot_hit' : 'last_shot_missed', {point}), 569, 21);
      }
    } else label('detail', text('laser_automatic'), 551, 21);

    for (const move of choices) {
      if (move.rotate === undefined) continue;
      const id = rotationId(move.dir);
      scene.controls.push({id, label: text(id), kind: 'button'});
    }
    if (selected !== null) scene.controls.push({id: 'clear_selection', label: text('chess_reset'), kind: 'button'});
    return {scene, local_state: {selected, ply: view.moves, seat}, ...(makeMove ? {make_move: makeMove} : {})};
  },
};
