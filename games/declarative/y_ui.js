const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const names = state.players || [];
    const color = seat => text(seat === 0 ? 'gold' : 'blue');
    const name = seat => names[seat]?.name || color(seat);
    const turn = state.turn_of_player_indices?.[0] ?? view.seat ?? 0;
    const active = state.status === 'ongoing' && !state.replay && !view.over && state.acting_for_player_index === turn;
    const options = new Map((active ? view.options || [] : []).map(move => [move.cell, move]));
    const winning = new Set(view.connection || []);
    const scene = {
      labels: [], pieces: [], targets: [],
      paths: [
        {id: 'left_edge', points: [{x: 241, y: 153}, {x: 16, y: 543}], color: '#e8ba62', width: 5},
        {id: 'right_edge', points: [{x: 347, y: 153}, {x: 572, y: 543}], color: '#e8ba62', width: 5},
        {id: 'base_edge', points: [{x: 26, y: 605}, {x: 562, y: 605}], color: '#e8ba62', width: 5},
      ],
    };
    const label = (id, value, y, font_size, ink = '#f2f6fa') =>
      scene.labels.push({id, text: value, x: 20, y, font_size, color: ink});
    const piece = (id, type, position) => scene.pieces.push({id, type, board: 'play', position, actions: []});

    const won = Number.isInteger(view.winner) && view.winner >= 0;
    const finished = view.over || state.status === 'over';
    const status = won ? text('wins', {name: name(view.winner)})
      : finished ? text(view.draw ? 'draw' : 'ended')
      : state.replay ? text('replay')
      : active ? text('place', {color: color(turn)}) : text('waiting_for', {name: name(turn)});
    label('status', status, 14, 30);
    const latest = view.cells?.[view.last];
    if (won) label('goal', text('connected'), 53, 26, '#f4cd84');
    else if (!finished) label('goal', text('goal'), 53, 26, '#f4cd84');
    if (latest) label('last_move', text('placed', {color: color(latest - 1), n: view.last + 1}), 88, 24, '#cbd9e1');

    let makeMove;
    for (const [index, position] of CELLS.entries()) {
      const stone = view.cells?.[index];
      const move = options.get(index);
      piece('tile_' + index, move ? 'legal' : 'tile', position);
      if (winning.has(index)) piece('connected_' + index, 'connection', position);
      if (stone) piece('stone_' + index, stone === 1 ? 'gold_stone' : 'blue_stone', position);
      if (stone && index === view.last) piece('last_' + index, 'last', position);
      if (!move) continue;
      const id = 'at_' + index;
      scene.targets.push({id, board: 'play', position, color: '#00000000',
        aria_label: text('cell_label', {n: index + 1}), hit_shape: {kind: 'polygon', points: HIT_HEX}});
      if (message.event?.type === 'tap' && message.event.id === id) makeMove = move;
    }
    return {scene, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
