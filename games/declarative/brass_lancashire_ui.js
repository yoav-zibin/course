const INDUSTRY_MARKS = ['⛏', '⚒', '▧', '⚓'];

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    if (!v) return {scene};

    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, arg) => args[arg] ?? '');
    const names = state.players.map(p => Array.from(p.name).slice(0, 15).join(''));
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      turn != null && state.acting_for_player_index === turn;
    const tap = event?.type === 'tap' ? event.id : null;
    const key = v.moves + ':' + turn;
    const options = active ? v.board_options ?? [] : [];
    const builds = options.filter(move => move.action === 'build');
    const linkMoves = new Map(options.filter(move => move.action === 'link').map(move => [move.edge, move]));
    const townTap = /^market_select_(\d+)$/.exec(tap ?? '');
    let selected = active && previous?.key === key ? previous.selected : null;
    if (townTap) {
      const town = Number(townTap[1]);
      if (builds.some(move => move.town === town)) selected = selected === town ? null : town;
    }
    if (!builds.some(move => move.town === selected)) selected = null;

    const towns = BOARD.nodes.map(key => t(key));
    const industries = BOARD.industry.map(key => t(key));
    const edgeName = edge => {
      const [a, b] = BOARD.edges[edge];
      return t('edge_label', {a: towns[a], b: towns[b]});
    };
    const moves = new Map();
    const label = (id, text, x, y, font_size, color = '#f7ead4') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text) =>
      scene.pieces.push({id, type, board: 'main', position: {x, y}, text, actions: []});
    const hit = (id, x, y, width, height, aria_label, move) => {
      scene.targets.push({id, board: 'main', position: {x, y}, aria_label, color: '#00000000',
        hit_area: {x: -width / 2, y: -height / 2, width, height}});
      if (move) moves.set(id, move);
    };
    const button = (id, label, move) => {
      scene.controls.push({id, label, kind: 'button'});
      moves.set(id, move);
    };

    const over = state.status === 'over';
    const winners = v.winners ?? [];
    const drawn = winners.length > 1;
    const status = state.replay ? t('replay', state.replay) :
      over ? winners.length === 1 ? t('wins', {name: names[winners[0]]}) : t(drawn ? 'tie' : 'over') :
      turn == null ? t('waiting_platform') :
      active ? t('your_move', {name: names[turn]}) : t('waiting_for', {names: names[turn]});
    label('status', status, 22, 14, 26, '#f1d396');
    label('progress', t('round_of', {round: Math.min(12, Math.floor(v.moves / names.length) + 1)}), 495, 18, 21);
    names.forEach((name, seat) => {
      const x = 24 + (seat % 2) * 328;
      const y = 52 + Math.floor(seat / 2) * 48;
      const marked = over ? winners.includes(seat) : seat === turn;
      piece('seat_' + seat, 'player_' + seat, x + 14, y + 12, String(seat + 1));
      label('name_' + seat, (marked ? (over ? '★ ' : '▶ ') : '') + name, x + 35, y, 21, BOARD.colors[seat]);
      label('score_' + seat, t('score_line', {coins: v.coins[seat], income: Math.min(v.income[seat], BOARD.incomeCap),
        points: v.points[seat]}), x + 35, y + 24, 18);
    });

    const last = v.lastMove;
    if (last) {
      const args = {name: names[(v.moves - 1) % names.length]};
      if (last.action === 'build') Object.assign(args, {industry: industries[last.industry], town: towns[last.town]});
      if (last.action === 'link') args.edge = edgeName(last.edge);
      if (last.action === 'income') args.amount = Math.min(v.income[(v.moves - 1) % names.length], BOARD.incomeCap);
      label('last_move', t('last_' + last.action, args), 22, 153, 20);
    }

    for (const [edge, [a, b]] of BOARD.edges.entries()) {
      const [x1, y1] = BOARD.coords[a];
      const [x2, y2] = BOARD.coords[b];
      // Keep Blackburn–Bolton's badge above the crossing with Manchester–Burnley.
      const fraction = edge === 4 ? .23 : .5;
      const x = x1 + (x2 - x1) * fraction;
      const y = y1 + (y2 - y1) * fraction;
      const owner = v.links[edge];
      const move = linkMoves.get(edge);
      const latest = last?.action === 'link' && last.edge === edge;
      scene.paths.push({id: 'route_' + edge, points: [{x: x1, y: y1}, {x: x2, y: y2}],
        color: owner >= 0 ? BOARD.colors[owner] : move ? '#d8e6b1' : '#b9afa1',
        width: owner >= 0 ? latest ? 11 : 7 : move ? 4 : 2});
      if (owner >= 0) piece('link_owner_' + edge, 'player_' + owner, x, y, String(owner + 1));
      if (move) {
        const text = t('link_button', {edge: edgeName(edge), cost: BOARD.linkCost});
        piece('rail_button_' + edge, 'edge_hot', x, y, '£' + BOARD.linkCost);
        hit('route_edge_' + edge, x, y, 46, 50, text, move);
      }
    }

    for (const [town, [x, y]] of BOARD.coords.entries()) {
      const canBuild = builds.some(move => move.town === town);
      const latest = last?.action === 'build' && last.town === town;
      const type = town === selected ? 'town_selected' : canBuild ? 'town_hot' : 'town';
      piece('city_' + town, type, x, y);
      for (let slot = 0; slot < 2; slot++) {
        const index = town * 2 + slot;
        const owner = v.slotOwner[index];
        const markerX = x - 23 + slot * 46;
        if (owner >= 0) {
          piece('industry_' + index, 'player_' + owner, markerX, y,
            INDUSTRY_MARKS[v.slotKind[index]] + (owner + 1));
        } else {
          piece('slot_' + index, 'empty_slot', markerX, y, String(slot + 1));
        }
      }
      label('town_' + town, (latest ? '• ' : '') + towns[town], x - 50, y + 31, 20);
      if (canBuild) hit('market_select_' + town, x, y, 102, 62, towns[town]);
    }

    if (active) {
      const hint = selected != null ? t('building_in', {town: towns[selected]}) :
        builds.length ? t('choose_town') : linkMoves.size ? t('choose_link') : t('only_income_pass');
      label('hint', hint, 22, 547, 22, '#f1d396');
      for (const move of builds.filter(move => move.town === selected)) {
        const {town, slot, industry} = move;
        const text = t('build_at_slot', {industry: industries[industry], slot: slot + 1,
          cost: BOARD.costs[industry], supply: v.supply[industry]});
        button('build_' + town + '_' + slot + '_' + industry, text, move);
      }
      for (const move of options) {
        if (move.action === 'income') button('income', t('income_button',
          {amount: Math.min(v.income[turn], BOARD.incomeCap)}), move);
        if (move.action === 'pass') button('pass', t('pass_button'), move);
      }
    }

    const move = moves.get(tap);
    return {scene, local_state: {key, selected}, ...(move ? {make_move: move} : {})};
  },
};
