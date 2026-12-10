const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const {columns, rows, unit, width, height, left, top, names, countedHands} = BOARD;
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay &&
      state.turn_of_player_indices?.includes(seat);
    const strings = {...WORDS, ...state.strings};
    const text = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token);
    const options = active ? (view.choices || view.legal || view.options || []) : [];
    const drop = choice => choice.type === 'drop' || choice.from === -1;
    const code = choice => choice.piece ?? choice.drop;
    const keyFor = choice => drop(choice) ? `drop_${code(choice)}` : `from_0_${choice.from}`;
    const slides = options.filter(choice => Number.isInteger(choice.to));
    const sources = new Set(slides.map(keyFor));
    const prior = previous?.turn === state.move_count && previous?.seat === seat ? previous : null;
    const local = {turn: state.move_count, seat,
      source: sources.has(prior?.source) ? prior.source : null,
      destination: sources.has(prior?.source) ? prior.destination : null, resign: prior?.resign === true};
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    let makeMove;
    if (sources.has(event)) {
      local.source = local.source === event ? null : event;
      local.destination = null;
      local.resign = false;
    }
    const sourceMoves = slides.filter(choice => keyFor(choice) === local.source);
    const destination = /^to_0_(\d+)$/.exec(event);
    if (destination) {
      const choices = sourceMoves.filter(choice => choice.to === Number(destination[1]));
      if (choices.length) {
        local.destination = Number(destination[1]);
        if (choices.length === 1) makeMove = choices[0];
      }
    }
    if (event === 'clear') {
      local.source = null;
      local.destination = null;
      local.resign = false;
    }
    const choices = sourceMoves.filter(choice => choice.to === local.destination);
    if (/^choose_\d+$/.test(event)) makeMove = choices[Number(event.slice(7))];

    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size = 20, color = '#f3ead9') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const control = (id, label) => scene.controls.push({id, label, kind: 'button'});
    const piece = (id, type, board, position, text, rotation) =>
      scene.pieces.push({id, type, board, position, ...(text ? {text} : {}),
        ...(rotation ? {rotation} : {})});
    const target = (id, board, position, size, aria_label) =>
      scene.targets.push({id, board, position, hit_area: {x: 0, y: 0, width: size, height: size},
        color: '#00000000', aria_label});
    const position = point => ({x: (point % columns + 0.5) * unit,
      y: (Math.floor(point / columns) + 0.5) * unit});
    const coordinate = point => String.fromCharCode(97 + point % columns) + (rows - Math.floor(point / columns));
    const valueName = value => typeof value === 'string' ? value : names[Math.abs(value)] || String(value);
    label('title', text('title'), 22, 18, 30);
    const name = state.players?.[state.turn_of_player_indices?.[0]]?.name;
    const winner = view.winner ?? (view.winners?.length === 1 ? view.winners[0] : null);
    const winnerName = state.players?.[winner]?.name;
    if (state.status === 'over') {
      label('status', winnerName ? text('board_wins', {name: winnerName}) :
        text(view.draw || winner === -1 || view.winners?.length === 0 ? 'board_draw' : 'board_finished'), 22, 56);
    } else if (active || name) {
      label('status', active ? text('board_turn') : text('board_wait', {name}), 22, 56);
    }
    const destinations = new Set(sourceMoves.map(choice => choice.to));
    for (const [point, raw] of (view.cells || view.board || []).entries()) {
      const pos = position(point);
      const source = `from_0_${point}`;
      const landing = destinations.has(point);
      if (local.source === source || local.destination === point) piece('selected_' + point, 'selected', 'board_0', pos);
      if (landing) piece('hint_' + point, 'hint', 'board_0', pos);
      if (raw) {
        const owner = typeof raw === 'string' ? Number(raw[0]) : raw > 0 ? 0 : 1;
        const value = typeof raw === 'string' ? raw.slice(1) : raw;
        piece('piece_' + point, owner ? 'opponent' : 'piece', 'board_0', pos, valueName(value), owner ? 180 : 0);
      }
      if (landing || sources.has(source)) {
        target(landing ? `to_0_${point}` : source, 'board_0', pos, unit - 1,
          text(landing ? 'shogi_to' : 'shogi_from', {square: coordinate(point)}));
      }
    }
    for (let i = 0; i < columns; i++) {
      label('file_' + i, String.fromCharCode(97 + i), left + (i + 0.5) * unit - 3, top + rows * unit + 5, 13);
    }
    const hands = (view.hands || []).map(values => {
      const types = new Map();
      for (const [i, value] of values.entries()) {
        if (countedHands) {
          if (value > 0) types.set(i + 2, value);
        } else types.set(value, (types.get(value) || 0) + 1);
      }
      return [...types.entries()];
    });
    for (const [owner, hand] of hands.entries()) {
      const belongs = owner === seat;
      const y = owner ? 109 : height - 44;
      const faces = hand.flatMap(([value, count]) => BOARD.reverseFaces?.[value] === undefined ?
        [[value, count]] : [[value, count], [BOARD.reverseFaces[value], count]]);
      faces.forEach(([value, count], index) => {
        const pos = {x: 25 + 22 + (index % 11) * ((width - 55) / 11),
          y: y + (owner ? 1 : -1) * Math.floor(index / 11) * 36};
        const source = `drop_${value}`;
        const signedSource = typeof value === 'number' && owner === 1 ? `drop_${-value}` : source;
        const action = sources.has(source) ? source : signedSource;
        const chosen = local.source === action && belongs;
        piece(`hand_${owner}_${index}`, chosen ? 'hand_selected' : 'hand', 'background', pos,
          valueName(value) + (count > 1 ? `·${count}` : ''));
        if (belongs && sources.has(action)) target(action, 'background', pos, 36,
          text('shogi_drop', {piece: valueName(value)}));
      });
    }
    if (choices.length > 1) choices.forEach((choice, i) =>
      control('choose_' + i, text(choice.promote ? 'shogi_promote' : 'shogi_plain')));
    if (local.source || local.resign) control('clear', text('shogi_clear'));
    for (const choice of options.filter(choice => !Number.isInteger(choice.to))) {
      if (!strings[choice.type]) continue;
      if (choice.type === 'resign') {
        if (event === 'resign') local.resign = true;
        if (event === 'confirm' && local.resign) makeMove = choice;
        control(local.resign ? 'confirm' : 'resign', text(local.resign ? 'confirm' : 'resign'));
      } else {
        control(choice.type, text(choice.type));
        if (event === choice.type) makeMove = choice;
      }
    }
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
