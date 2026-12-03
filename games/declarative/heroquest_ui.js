const WALLS = new Set([8, 14, 15, 21, 27]);
const TREASURE = {4: 10, 11: 15, 17: 10, 24: 15, 29: 10, 34: 20};
const EXIT = 35;

const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      turn != null && state.acting_for_player_index === turn;
    const over = state.status === 'over';
    const names = state.players.map(player => Array.from(player.name).slice(0, 12).join(''));
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#fff5e1') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text, extra = {}) =>
      scene.pieces.push({id, type, board: 'main', position: {x, y}, text, actions: [], ...extra});
    const moves = new Map();
    const source = view.pos[turn];
    const legal = new Set(active ? view.options.map(move => move.to) : []);
    const destinations = [...legal].filter(room => room !== source).map(room => 'to_' + room);
    const last = view.last_move;

    const status = over
      ? t(view.winner == null ? 'draw' : last?.to === EXIT && view.gold[view.winner] >= 20 && last.seat === view.winner
        ? 'escaped' : 'wins', {name: names[view.winner]})
      : state.replay ? t('replay') : t('turn_label', {n: turn + 1, name: names[turn]});
    label('status', status, 12, 10, 25, '#fce39b');
    label('instruction', active ? t('allowance', {n: view.allow}) : t('goal'), 12, 43, 20);
    if (active) label('goal', t('goal'), 12, 70, 17);

    for (let room = 0; room <= EXIT; room++) {
      const x = 37 + room % 6 * 70;
      const y = 146 + Math.floor(room / 6) * 63;
      const wall = WALLS.has(room);
      const open = legal.has(room) && room !== source;
      const type = wall ? 'stone' : open ? 'path_active' : room % 2 ? 'path_light' : 'path_dark';
      if (last?.to === room) piece('last_room', 'last_room', x, y);
      piece('floor_' + room, type, x, y);
      if (wall) continue;

      const gold = view.gone.includes(room) ? 0 : (TREASURE[room] ?? 0);
      const monster = view.monster === room;
      const special = room === 0 || room === EXIT;
      const ink = '#1d2533';
      label('room_' + room, special ? t(room === 0 ? 'start' : 'exit') : String(room),
        x - 27, y - 26, special ? 15 : 13, ink);
      if (gold) piece('gold_' + room, 'loot', x + 19, y - 13, String(gold));
      if (monster) piece('monster', 'monster', x + (gold ? -4 : 17), y - 16, '✦');

      const heroes = view.pos.flatMap((position, seat) => position === room ? [seat] : []);
      for (const [index, seat] of heroes.entries()) {
        const draggable = active && seat === turn && destinations.length > 0;
        const heroX = heroes.length === 1 ? x : x + (index % 2 ? 14 : -14);
        const heroY = heroes.length <= 2 ? y + 13 : y + (index < 2 ? 3 : 21);
        piece('hero_' + seat, 'team_' + seat, heroX, heroY, String(seat + 1), {
          z: seat === turn ? 2 : 1,
          ...(draggable ? {actions: ['move'], move_targets: destinations} : {}),
        });
      }

      if (open) {
        const id = 'to_' + room;
        const args = {n: room, gold};
        const aria = room === EXIT ? t('enter_exit') : monster && gold ? t('enter_both', args)
          : monster ? t('enter_monster', args) : gold ? t('enter_gold', args) : t('go_label', args);
        scene.targets.push({id, board: 'main', position: {x, y}, aria_label: aria,
          color: '#00000000', hit_area: {x: -33, y: -29, width: 66, height: 58}});
        moves.set(id, {to: room});
      }
    }

    names.forEach((name, seat) => {
      const x = 12 + seat % 2 * 210;
      const y = 505 + Math.floor(seat / 2) * 30;
      piece('score_hero_' + seat, 'team_' + seat, x + 12, y + 12, String(seat + 1));
      label('score_' + seat, t('gold_label', {name, n: view.gold[seat]}), x + 29, y, 16,
        !over && seat === turn ? '#fce39b' : '#fff5e1');
    });
    if (last) {
      const moveText = t(last.from === last.to ? 'held_room' : 'entered_room',
        {name: names[last.seat], n: last.to});
      label('last_move', moveText, 12, 96, 17);
      const effects = [];
      if (last.treasure) effects.push(t('took_gold', {n: last.treasure}));
      if (last.fight === 'win') effects.push(t('beat_monster'));
      if (last.fight === 'loss') effects.push(t('lost_fight', {n: last.lost_gold}));
      if (effects.length) label('last_effect', effects.join(' · '), 12, 475, 17, '#fce39b');
    } else {
      label('legend', t('monster_legend'), 12, 96, 17);
    }
    if (active && legal.has(source)) {
      scene.controls.push({id: 'stay', kind: 'button', label: t('stay')});
      moves.set('stay', {to: source});
    }

    const target = event?.type === 'tap' ? event.id :
      event?.type === 'drop' && event.piece_id === 'hero_' + turn && destinations.includes(event.target_id)
        ? event.target_id : null;
    const move = moves.get(target);
    return {scene, ...(move ? {make_move: move} : {})};
  },
};
