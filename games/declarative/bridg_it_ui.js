function winningChain(edges, seat) {
  const alongGoal = point => point[seat];
  const key = point => point.join(',');
  const neighbors = new Map();
  for (const {edge, ends: [a, b]} of edges) {
    for (const [from, to] of [[a, b], [b, a]]) {
      const id = key(from);
      if (!neighbors.has(id)) neighbors.set(id, {point: from, links: []});
      neighbors.get(id).links.push({to: key(to), edge});
    }
  }
  const queue = [...neighbors.keys()].filter(id => alongGoal(neighbors.get(id).point) === 0);
  const previous = new Map(queue.map(id => [id, null]));
  for (let i = 0; i < queue.length; i++) {
    let id = queue[i];
    const node = neighbors.get(id);
    if (alongGoal(node.point) === 5) {
      const chain = new Set();
      while (previous.get(id)) {
        const link = previous.get(id);
        chain.add(link.edge);
        id = link.from;
      }
      return chain;
    }
    for (const {to, edge} of node.links) {
      if (previous.has(to)) continue;
      previous.set(to, {from: id, edge});
      queue.push(to);
    }
  }
  return new Set();
}

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && seat != null && seat === turn;
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const team = ['red', 'blue'];
    const colors = ['#ffac99', '#a7deff'];
    const name = i => {
      const player = state.players?.[i]?.name;
      return player ? text(team[i] + '_player', {name: player}) : text(team[i] + '_side');
    };
    const scene = {pieces: [], labels: [], paths: [], targets: []};
    const label = (id, value, y, font_size, color = '#f6f3eb', x = 22) =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, position) =>
      scene.pieces.push({id, type, position, board: 'field', actions: []});
    const point = (x, y) => ({x: BOARD.margin + x * BOARD.unit, y: BOARD.margin + y * BOARD.unit});
    const path = (id, a, b, color, width) => scene.paths.push({
      id, points: [a, b].map(({x, y}) => ({x: BOARD.left + x, y: BOARD.top + y})), color, width,
    });

    const legal = new Set(active ? view.options || [] : []);
    const placed = [];
    const slots = [];
    BOARD.edges.forEach(([ax, ay, bx, by], edge) => {
      const owner = edge < 49 ? 0 : 1;
      const bridge = {edge, owner, ends: [[ax, ay], [bx, by]]};
      if ((owner ? view.blue : view.red)?.[edge % 49] === '1') placed.push(bridge);
      else if (legal.has(edge)) slots.push(bridge);
    });
    const winner = team[view.winner] ? view.winner : null;
    const chain = winner === null ? new Set() : winningChain(placed.filter(bridge => bridge.owner === winner), winner);

    label('red_goal', text('red_goal'), 14, 19, colors[0]);
    label('blue_goal', text('blue_goal'), 14, 19, colors[1], 278);
    let status = text('waiting_platform');
    if (winner !== null) status = text('wins', {name: name(winner)});
    else if (view.draw) status = text('draw');
    else if (state.status === 'over') status = text('over');
    else if (turn != null) status = text(active ? 'your_move' : 'waiting_for', {name: name(turn), names: name(turn)});
    const length = Array.from(status).length;
    label('status', status, 47, Math.min(26, 800 / Math.max(length, 1)), colors[winner ?? turn]);

    let detail = '';
    if (state.replay) detail = text('replay', state.replay);
    else if (chain.size) detail = text(team[winner] + '_connected');
    else if (active) detail = text('place_hint');
    else if (state.status === 'ongoing' && state.my_player_index === null) detail = text('spectating');
    if (detail) label('hint', detail, 80, 21);

    path('west', point(0, .28), point(0, 4.72), colors[0], 5);
    path('east', point(5, .28), point(5, 4.72), colors[0], 5);
    path('north', point(.28, 0), point(4.72, 0), colors[1], 5);
    path('south', point(.28, 5), point(4.72, 5), colors[1], 5);

    const coordinate = ([x, y]) => String.fromCharCode(65 + x * 2) + (1 + y * 2);
    const event = message.event?.type === 'tap' ? message.event.id : null;
    let makeMove;
    for (const {edge, owner, ends: [a, b]} of slots) {
      const segment = [point(...a), point(...b)];
      const midpoint = {x: (segment[0].x + segment[1].x) / 2, y: (segment[0].y + segment[1].y) / 2};
      const id = 'edge_' + edge;
      path('guide_' + edge, ...segment, owner ? '#577c96' : '#96665f', 3);
      piece('slot_' + edge, team[owner] + '_slot', midpoint);
      scene.targets.push({
        id, board: 'field', position: midpoint, color: '#00000000',
        hit_area: {x: -23, y: -23, width: 46, height: 46},
        aria_label: text('place_on_slot', {from: coordinate(a), to: coordinate(b)}),
      });
      if (event === id) makeMove = {edge};
    }

    for (const {edge, owner, ends} of placed) {
      const segment = ends.map(p => point(...p));
      const highlighted = chain.has(edge) || edge === view.last;
      if (highlighted) path('highlight_' + edge, ...segment, '#ffdc81', 15);
      path('bridge_' + edge, ...segment, colors[owner], chain.size && !highlighted ? 5 : 8);
    }
    for (let i = 0; i < 30; i++) {
      piece('red_' + i, 'red', point(i % 6, Math.floor(i / 6) + .5));
      piece('blue_' + i, 'blue', point(i % 5 + .5, Math.floor(i / 5)));
    }

    if (Number.isInteger(view.last) && placed.some(bridge => bridge.edge === view.last)) {
      const owner = view.last < 49 ? 0 : 1;
      label('last', text(team[owner] + '_last', {count: view.moves}), 665, 20, '#ffdc81');
    }
    return {scene, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
