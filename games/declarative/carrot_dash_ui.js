const UNIT = 56;
const COLUMNS = 9;
const LEFT = 14;
const TOP = 119;
const SPECIAL = {B: '▶', F: '⚑', C: '✦', H: '✶', T: '↶', S: '❧'};
const tilePoint = square => {
  const row = Math.floor(square / COLUMNS);
  const cell = square % COLUMNS;
  const col = row % 2 === 0 ? cell : COLUMNS - 1 - cell;
  return {x: (col + .5) * UNIT, y: (row + .5) * UNIT};
};

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || '';
    const pos = view.pos || [];
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const winner = view.winner;
    const active = state.status === 'ongoing' && !state.replay && turn != null && turn === seat;
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const scene = {pieces: [], labels: [], targets: [], controls: [], paths: []};
    const label = (id, value, x, y, size, color = '#f7ead3', width = 504) =>
      scene.labels.push({id, text: value, x, y, font_size: Math.min(size, 2 * width / (Array.from(value).length || 1)), color});
    const piece = (id, type, position, text, z = 0) =>
      scene.pieces.push({id, type, board: 'track', position, text, z, actions: []});
    const moves = active ? view.moves || [] : [];
    const destinations = new Map(moves.filter(move => move.to !== undefined).map(move => [move.to, move]));
    const nameOf = index => state.players?.[index]?.name || text('hare_name', {n: index + 1});
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    let makeMove;

    let status;
    if (winner != null) status = text('player_wins', {name: nameOf(winner)});
    else if (state.replay) status = text('history');
    else if (state.status === 'over') status = text('race_ended');
    else if (turn != null) status = active ? text('your_hare_turn', {name: nameOf(turn)}) : text('waiting', {name: nameOf(turn)});
    else status = text('watching');
    label('status', status, LEFT, 8, 25, '#ffe69c');
    if (view.my_seat != null && state.status !== 'over' && view.carrots?.[view.my_seat] != null) {
      label('stock', text('my_stock', {carrots: view.carrots[view.my_seat], salads: view.salads[view.my_seat]}),
        LEFT, 38, 19);
      label('finish_hint', text('finish_hint', {max: 10}), LEFT, 62, 16);
    }
    if (destinations.size) label('move_hint', text('move_hint'), LEFT, 89, 17);

    if (board.length > 1) {
      const points = Array.from(board, (_, index) => {
        const {x, y} = tilePoint(index);
        return {x: LEFT + x, y: TOP + y};
      });
      scene.paths.push({id: 'route', color: '#bea66d', width: 5, points});
    }
    for (let index = 0; index < board.length; index++) {
      const type = board[index];
      const position = tilePoint(index);
      const move = destinations.get(index);
      const tile = SPECIAL[type] ? type : 'N';
      const marker = SPECIAL[type] || type;
      const kind = type === 'B' ? text('start') : type === 'F' ? text('finish') :
        text(SPECIAL[type] ? 'sq_' + type : 'sq_N', {number: type});
      const square = text('square_label', {number: index, kind});
      piece('tile_' + index, 'tile_' + tile + (move ? '_legal' : ''), position, move ? '' : marker);
      if (move) {
        const here = pos[seat];
        const steps = Math.abs(index - here);
        const forward = index > here;
        const n = forward ? steps * (steps + 1) / 2 : steps * 10;
        const delta = text(forward ? 'price' : 'reward', {n});
        piece('kind_' + index, 'kind', {x: position.x, y: position.y - 12}, marker, 1);
        piece('cost_' + index, 'cost', {x: position.x, y: position.y + 10}, delta, 1);
        const id = 'to_' + index;
        scene.targets.push({id, board: 'track', position, color: '#00000000',
          hit_area: {x: -26, y: -26, width: 52, height: 52},
          aria_label: text(forward ? 'pay_to' : 'earn_to', {square, n})});
        if (event === id) makeMove = move;
      }
      const occupants = pos.flatMap((square, i) => square === index ? [i] : []);
      for (const [i, player] of occupants.entries()) {
        const x = occupants.length === 1 ? -12 : 16 * (i % 3 - 1);
        const y = occupants.length > 3 ? 16 * (Math.floor(i / 3) - .5) : 0;
        const at = {x: position.x + x, y: position.y + y};
        if (player === (winner ?? turn)) piece('turn_ring', 'turn_ring', at, '', 2);
        piece('hare_' + player, 'hare_' + player, at, String(player + 1), 3);
      }
    }

    for (const [i, player] of (state.players || []).entries()) {
      if (pos[i] === undefined) continue;
      const x = LEFT + 255 * (i % 2), y = 615 + 25 * Math.floor(i / 2);
      const args = {name: player.name, square: pos[i], place: view.places?.[i]};
      const color = i === (winner ?? turn) ? '#ffe69c' : '#f7ead3';
      piece('roster_' + i, 'hare_' + i, {x: x - LEFT + 9, y: y - TOP + 9}, String(i + 1), 3);
      label('player_' + i, text(i === winner ? 'player_finished' : 'player_chip', args), x + 23, y, 15, color, 226);
    }
    const kindKeys = ['C', 'H', 'T', 'S'];
    for (const [i, key] of kindKeys.entries()) {
      label('legend_' + key, SPECIAL[key] + ' ' + text('sq_' + key), LEFT + 255 * (i % 2),
        569 + 20 * Math.floor(i / 2), 15, '#eccc91', 235);
    }

    const log = view.log || [];
    const feedback = log.length > 4 ? [...log.slice(0, 2), ...log.slice(-2)] : log;
    feedback.forEach((item, index) => {
      const name = nameOf(item.seat);
      const carrots = Math.abs(item.carrots || 0);
      const stayed = (item.card === 'ahead' || item.card === 'behind') && pos[item.seat] === log[0]?.to;
      const key = item.event === 'card' ? (stayed ? 'card_no_shift' : 'card_' + item.card) :
        item.event === 'stay' ? (item.carrots > 0 ? 'ev_take' : 'ev_give') : 'ev_' + item.event;
      if (strings[key]) label('event_' + index, text(key, {...item, name, carrots}),
        LEFT, 698 + 21 * index, 16, '#b9d6bd');
    });
    for (const move of moves.filter(move => move.to === undefined)) {
      const id = move.stay || 'pass';
      scene.controls.push({id, label: text(id), kind: 'button'});
      if (event === id) makeMove = move;
    }
    return {scene, ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view, scene) {
    const hop = view.log?.find(item => item.event === 'forward' || item.event === 'back');
    if (!hop || view.pos[hop.seat] === hop.to) return null;
    const piece = scene.pieces.find(item => item.id === 'hare_' + hop.seat);
    if (!piece) return [];
    const path = [tilePoint(hop.from), tilePoint(hop.to), piece.position];
    return [{piece_id: piece.id, path: path.map(position => ({board: 'track', position})), duration_ms: 360}];
  }
};
