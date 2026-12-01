const UNIT = 55;
const COLUMNS = 10;
const LEFT = 25;
const TOP = 162;
const SPECIAL = {B: '▶', F: '⚑', C: '✦', H: '✶', T: '↶', S: '❧'};

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && state.turn_of_player_indices?.includes(seat);
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const scene = {pieces: [], labels: [], targets: [], controls: [], paths: []};
    const label = (id, value, x, y, font_size, color = '#f7ead3') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, position, text) =>
      scene.pieces.push({id, type, board: 'track', position, ...(text === undefined ? {} : {text})});
    const control = (id, label) => scene.controls.push({id, label, kind: 'button'});
    const point = square => {
      const row = Math.floor(square / COLUMNS);
      const cell = square % COLUMNS;
      const col = row % 2 === 0 ? cell : COLUMNS - 1 - cell;
      return {x: (col + .5) * UNIT, y: (row + .5) * UNIT};
    };
    const moves = active ? view.moves || [] : [];
    const destinations = new Map(moves.filter(move => move.to !== undefined).map(move => [move.to, move]));
    const nameOf = index => state.players?.[index]?.name;
    const turn = nameOf(state.turn_of_player_indices?.[0]);
    const winner = nameOf(view.winner);
    label('title', text('title'), 24, 15, 31);
    label('status', winner ? text('player_wins', {name: winner}) :
      active ? text('your_turn') : turn ? text('waiting', {name: turn}) : text('watching'), 24, 58, 18);
    if (view.my_seat != null && state.status !== 'over') {
      label('stock', text('my_stock', {carrots: view.carrots[view.my_seat], salads: view.salads[view.my_seat]}),
        24, 91, 18, '#eccc91');
    }
    const last = (view.log || []).slice().reverse().find(item => strings['ev_' + item.event]);
    if (last) label('event', text('ev_' + last.event, {...last, carrots: Math.abs(last.carrots || 0), name: nameOf(last.seat)}),
      24, 120, 15, '#b9d6bd');

    const board = view.board || '';
    const pos = view.pos || [];
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    let makeMove;
    if (board.length) {
      const points = Array.from({length: board.length}, (_, index) => {
        const {x, y} = point(index);
        return {x: LEFT + x, y: TOP + y};
      });
      scene.paths.push({id: 'route', color: '#bea66d', width: 5, points});
    }
    for (let index = 0; index < board.length; index++) {
      const type = board[index];
      const position = point(index);
      piece('tile_' + index, 'tile_' + (SPECIAL[type] ? type : 'N'), position, SPECIAL[type] || type);
      const move = destinations.get(index);
      if (move) {
        const here = pos[seat];
        const steps = Math.abs(index - here);
        const delta = index > here ? text('price', {n: steps * (steps + 1) / 2}) : text('reward', {n: steps * 10});
        piece('cost_' + index, 'cost', {x: position.x, y: position.y + 13}, delta);
        const kind = type === 'B' ? text('start') : type === 'F' ? text('finish') :
          text(SPECIAL[type] ? 'sq_' + type : 'sq_N', {number: type});
        const id = 'to_' + index;
        scene.targets.push({id, board: 'track', position, color: '#00000000',
          hit_area: {x: 0, y: 0, width: UNIT - 2, height: UNIT - 2},
          aria_label: text('square_label', {number: index, kind}) + ', ' + delta});
        if (event === id) makeMove = move;
      }
      const occupants = pos.flatMap((square, i) => square === index ? [i] : []);
      for (const [i, player] of occupants.entries()) {
        const x = occupants.length === 1 ? 0 : 17 * (i % 3 - 1);
        const y = occupants.length > 3 ? 17 * (Math.floor(i / 3) - .5) : 0;
        piece('hare_' + player, 'hare_' + player, {x: position.x + x, y: position.y + y}, String(player + 1));
      }
    }
    for (const [i, player] of (state.players || []).entries()) {
      const x = 24 + 286 * (i % 2), y = 571 + 28 * Math.floor(i / 2);
      const args = {name: `${i + 1}. ${player.name}`, square: pos[i], place: view.places?.[i]};
      if (pos[i] !== undefined) label('player_' + i, text(pos[i] === board.length - 1 ? 'player_finished' : 'player_chip',
        args), x, y, 15, '#ebdfc8');
    }
    for (const move of moves.filter(move => move.to === undefined)) {
      const id = move.stay || 'pass';
      control(id, text(id));
      if (event === id) makeMove = move;
    }
    return {scene, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
