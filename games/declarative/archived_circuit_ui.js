const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const slot = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && state.turn_of_player_indices?.includes(slot);
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const scene = {pieces: [], labels: [], controls: [], targets: []};
    const label = (id, value, x, y, font_size, color = '#f6e7ce') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, position, text) => scene.pieces.push({id, type, position, board: 'circuit',
      ...(text === undefined ? {} : {text})});
    const control = (id, label) => scene.controls.push({id, label, kind: 'button'});
    const pawns = view.pieces || view.pawns || [];
    const dice = BOARD.roll ? view.dice || [] : view.die == null ? [] : [view.die];
    const steps = active ? view.choices || view.options || [] : [];
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const {length, home, unit, span, safe, starts} = BOARD;
    const position = index => {
      const edge = Math.floor(index / span), offset = index % span;
      const [col, row] = [[offset,0], [span,offset], [span-offset,span], [0,span-offset]][edge];
      return {x: (col + .5) * unit, y: (row + .5) * unit};
    };
    const physical = (seat, progress) => (starts[seat] + progress) % length;
    const ordered = pawns.flatMap((row, seat) => row.map((progress, index) => ({seat, index, progress})));
    const spot = pawn => {
      if (pawn.progress >= 0 && pawn.progress < length) return position(physical(pawn.seat, pawn.progress));
      const blockX = 89 + 244 * (pawn.seat % 2), blockY = 116 + 206 * Math.floor(pawn.seat / 2);
      const offsetY = pawn.progress < 0 ? 0 : pawn.progress >= home ? 84 : 42;
      return {x: blockX + 38 * pawn.index, y: blockY + offsetY};
    };
    const name = i => state.players?.[i]?.name;
    const currentName = name(state.turn_of_player_indices?.[0]);
    const winner = name(view.winner ?? (view.winners?.length === 1 ? view.winners[0] : undefined));
    label('title', text('title'), 25, 14, 31);
    label('status', state.status === 'over' ? winner ? text('board_wins', {name: winner}) : text('board_draw') :
      active ? text('board_turn') : currentName ? text('board_wait', {name: currentName}) : '', 25, 58, 21);
    if (dice.length) {
      const diceText = dice.join(' · ');
      label('dice', text('circuit_throw', {dice: diceText}), 25, 93, 18, '#f0ce8d');
    }
    for (let index = 0; index < length; index++) {
      const type = safe.includes(index) ? 'safe' : index % 2 ? 'track_a' : 'track_b';
      piece('tile_' + index, type, position(index), starts.includes(index) ? '✦' : undefined);
    }
    for (const [i, row] of pawns.entries()) {
      const base = spot({index: 0, seat: i, progress: -1});
      const count = row.filter(progress => progress >= home).length;
      label('player_' + i, text('circuit_home', {name: name(i), count}), 24 + base.x - 15,
        126 + base.y - 53, 16, BOARD.colors[i]);
    }
    const stacks = new Map();
    for (const pawn of ordered) {
      const position = spot(pawn);
      const key = position.x + ':' + position.y;
      const count = stacks.get(key) || 0;
      stacks.set(key, count + 1);
      const lane = pawn.progress >= length && pawn.progress < home;
      const type = lane ? 'lane_' : pawn.progress >= 0 && pawn.progress < length && count > 0 ? 'stack_' : 'pawn_';
      const caption = lane ? `${pawn.index + 1}·${home - pawn.progress}` : String(pawn.index + 1);
      const offset = count ? Math.min(3, count) * 3 : 0;
      piece(`pawn_${pawn.seat}_${pawn.index}`, type + pawn.seat,
        {x: position.x + offset, y: position.y - offset}, caption);
    }
    let makeMove;
    for (const [index, move] of steps.entries()) {
      const id = 'option_' + index;
      let title;
      if (move.roll) title = text('circuit_roll');
      else if (move.pass) title = text('circuit_pass');
      else {
        const pawn = move.piece ?? Math.floor(move.step / 2);
        const die = move.piece !== undefined ? dice[0] : dice[move.step % 2];
        title = text('circuit_advance', {pawn: pawn + 1, die});
      }
      control(id, title);
      if (event === id) makeMove = move;
    }
    return {scene, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
