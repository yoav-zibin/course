const SYMBOLS = ['⌂', '●', '◆', '▲', '■', '✦'];
const TYPES = ['roof', 'city_0', 'city_1', 'city_2', 'city_3', 'market'];
const coord = cell => 'ABCDEF'[cell % 6] + (1 + Math.floor(cell / 6));
const location = cell => ({x: 35 + cell % 6 * 58, y: 176 + Math.floor(cell / 6) * 58});
const toolLocation = kind => ({x: 35 + kind * 58, y: 117});

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const {view} = state;
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const over = state.status === 'over' || view.winners.length > 0;
    const active = !over && state.status === 'ongoing' && !state.replay &&
      view.seat === state.acting_for_player_index && view.choices.length > 0;
    const w = {...WORDS, ...state.strings};
    const t = (key, args = {}) => w[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const number = seat => seat + 1;
    const name = (seat, limit = 18) => Array.from(state.players[seat]?.name ?? '').slice(0, limit).join('');
    const action = kind => kind === 0 ? t('claim_roof') : kind === 5 ? t('market') :
      t('block_tool', {symbol: SYMBOLS[kind]});
    const available = new Set(active ? view.choices.map(move => move.place % 6) : []);
    const key = state.move_count + ':' + view.seat + ':' + state.acting_for_player_index;
    const pick = /^choose_(\d+)$/.exec(event);
    const choice = pick ? Number(pick[1]) : key === previous?.key ? previous.tool : null;
    const tool = available.has(choice) ? choice : [1, 2, 3, 4, 5, 0].find(kind => available.has(kind));
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#fff2dc') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const pieces = (id, type, position, text, aria_label, props = {}) =>
      scene.pieces.push({id, type, board: 'main', position, text, aria_label, actions: [], ...props});

    const [winner] = view.winners;
    const status = over ? view.winners.length > 1 ? t('board_draw') :
      winner === undefined ? t('finished') : t('winners', {names: name(winner)}) :
      active ? t('your_turn', {seat: number(view.seat), name: name(view.seat)}) :
        t('turn', {name: name(view.seat)});
    label('status', status, 10, 9, 20);
    label('phase', over ? t('final_scores') : t('placement', {
      n: view.placements % 2 + 1, count: view.placements
    }), 10, 37, 17, '#f5d48f');

    if (active) {
      label('instruction', t('tap_square', {action: action(tool)}), 10, 65, 16);
      for (const kind of SYMBOLS.keys()) {
        const legal = available.has(kind);
        pieces('choose_' + kind, TYPES[kind], toolLocation(kind), SYMBOLS[kind],
          legal ? action(kind) : t('unavailable', {action: action(kind)}), {
            actions: legal ? ['tap'] : [], selected: tool === kind, opacity: legal ? 1 : 0.43,
          });
      }
    }
    if (view.lastMove) {
      const {seat, place} = view.lastMove;
      label('last', t('last_action', {
        seat: number(seat), symbol: SYMBOLS[place % 6], cell: coord(Math.floor(place / 6)),
      }), 10, 512, 17, '#f5d48f');
    }

    const lastCell = view.lastMove ? Math.floor(view.lastMove.place / 6) : -1;
    view.board.forEach((kind, cell) => {
      const owner = view.owners[cell];
      const roof = view.roof[cell] >= 0;
      const mark = roof ? SYMBOLS[0] : SYMBOLS[kind];
      const square = t('board_cell', {cell: coord(cell)});
      const info = owner >= 0 ? t('owned_square', {cell: coord(cell), seat: number(owner), symbol: mark}) :
        kind ? square + ' · ' + mark : square;
      pieces('tile_' + cell, kind ? TYPES[kind] : 'field', location(cell),
        kind ? mark + (owner >= 0 ? number(owner) : '') : coord(cell), info, {
          selected: cell === lastCell,
          ...(cell === lastCell ? {animation: {kind: 'pulse', key: String(view.placements)}} : {}),
        });
    });
    view.scores.forEach((points, seat) => {
      const leading = over && view.winners.includes(seat);
      label('score_' + seat, t('score_line', {seat: number(seat), name: name(seat, 10), points}),
        10 + seat % 2 * 174, 544 + Math.floor(seat / 2) * 24, 16,
        leading || !over && view.seat === seat ? '#f5d48f' : '#fff2dc');
    });

    let selectedMove;
    for (const move of active ? view.choices : []) {
      if (move.place % 6 !== tool) continue;
      const cell = Math.floor(move.place / 6);
      const id = 'place_' + move.place;
      scene.targets.push({
        id, board: 'main', position: location(cell),
        aria_label: t('action_square', {action: action(tool), cell: coord(cell)}),
        color: '#fff2b985', hit_area: {x: -25, y: -25, width: 50, height: 50},
      });
      if (event === id) selectedMove = move;
    }
    return {scene, local_state: {key, tool: tool ?? null}, ...(selectedMove ? {make_move: selectedMove} : {})};
  },
};
