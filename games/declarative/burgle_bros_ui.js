const floorOf = room => Math.floor(room / 16);
const permutations = cards => cards.length < 2 ? [cards] : cards.flatMap((card, index) =>
  permutations(cards.filter((_, other) => other !== index)).map(rest => [card, ...rest]));

function choiceTitle(move, v, t, name, spot, card) {
  const {kind, data} = v.choice;
  switch (kind) {
    case 'laser': return t(move.index === 1 ? 'quiet' : 'laser_alarm', {pos: spot(data[0])});
    case 'rigger': return t(move.index === 0 ? 'draw_one' : 'draw_two');
    case 'tool': return t('choose', {card: card('tool', data[move.index])});
    case 'alarm': return move.to < 0 ? t('allow') : t('cancel', {pos: spot(move.to)});
    case 'consent': return t(move.index === 1 ? 'accept' : 'decline');
    case 'buddy': return t('pick_player', {name: name(move.index)});
    case 'spot': return t(move.index === 1 ? 'bottom' : 'keep');
    case 'crystal': return t('sequence', {cards: permutations(data)[move.index].map(id => card('event', id)).join(' → ')});
    case 'stereo': return move.index < 0 ? t('keep_dice') : t('change', {die: move.index + 1, value: move.value});
    default: return move.to < 0 ? t('decline') : t('pick_room', {pos: spot(move.to)});
  }
}

function actionsFor(v, t, name, spot, card, rooms) {
  const agent = v.agents[v.seat];
  return v.moves.map((move, index) => {
    const {kind, to, who, mode} = move;
    const tool = kind === 'tool' ? agent.tools[move.index] : null;
    let loc = to >= 0 && tool !== 3 ? to : null;
    let label;
    if (kind === 'choose') {
      label = choiceTitle(move, v, t, name, spot, card);
      if (v.choice.kind === 'alarm') loc = null;
    } else if (kind === 'tool') {
      const title = card('tool', tool);
      if (tool === 11) label = t(mode === 1 ? 'tool_up' : 'tool_down', {card: title});
      else if (to < 0) label = t('tool_here', {card: title});
      else label = t('tool', {card: title, pos: tool === 3 ? t('floor', {floor: to + 1}) : spot(to)});
    } else if (kind === 'move' && mode === 1) {
      label = t('quiet', {pos: spot(to)});
    } else if (kind === 'move' && rooms[to].kind === 9 && v.moves.some(other =>
      other.kind === 'move' && other.to === to && other.mode === 1)) {
      label = t('laser_alarm', {pos: spot(to)});
    } else {
      const item = kind === 'take' ? card('loot', move.index) : kind === 'trade'
        ? card(mode === 1 ? 'loot' : 'tool', (mode === 1 ? agent.loot : agent.tools)[move.index]) : '';
      label = t(kind, {pos: spot(to), name: name(who), card: item});
    }
    return {move, index, group: kind, loc, label};
  });
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const tap = event?.type === 'tap' ? event.id : '';
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => (strings[key] ?? key).replace(/\{(\w+)\}/g, (_, arg) => values[arg] ?? '');
    const title = key => t(key).split(' · ')[0];
    const name = index => Array.from(state.players.find(p => p.player_index === index)?.name ??
      String((index ?? 0) + 1)).slice(0, 18).join('');
    const spot = room => room >= 0 ? t('coordinate', {
      floor: floorOf(room) + 1, row: 'ABCD'[room % 4], col: Math.floor((room % 16) / 4) + 1,
    }) : '—';
    const card = (type, index) => title(type + '_' + index);
    const turn = state.turn_of_player_indices?.[0] ?? v.choice?.actor ?? v.seat;
    const actor = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && actor != null && actor === turn;
    const over = state.status === 'over';
    const anchor = Math.max(0, v.agents[v.seat].pos);
    const key = state.move_count + ':' + actor + ':' + over + ':' + !!state.replay;
    const local = previous?.key === key ? {...previous} : {
      key, anchor, floor: previous?.anchor === anchor ? previous.floor : floorOf(anchor),
      group: null, room: null, page: 0, crew: false,
    };
    const rooms = v.rooms.match(/.{8}/g).map(record => ({
      kind: record[0] === '?' ? -1 : parseInt(record[0], 36),
      number: record[1], flags: parseInt(record.slice(2, 4), 16),
      hacks: record[4], hiding: record[5], dice: record[6],
    }));
    const options = active ? actionsFor(v, t, name, spot, card, rooms) : [];
    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    const intents = new Map();
    const button = (id, label, move) => {
      scene.controls.push({id, label, kind: 'button'});
      if (move) intents.set(id, move);
    };
    const label = (id, text, x, y, size, color = '#f3f6f8', width = 464) => {
      const glyphs = Array.from(text).reduce((count, char) =>
        count + (/[\u2e80-\u9fff]/.test(char) ? 1.7 : 1), 0);
      scene.labels.push({id, text, x, y, color, font_size: Math.min(size, width / Math.max(1, glyphs * 0.58))});
    };
    const piece = (id, type, x, y, text) => {
      scene.pieces.push({id, type, board: 'main', position: {x, y}, text, actions: []});
    };
    const hit = (id, x, y, width, height, text) => scene.targets.push({
      id, board: 'main', position: {x, y}, aria_label: text, color: '#00000000',
      hit_area: {x: -width / 2, y: -height / 2, width, height},
    });
    const path = (id, points, color, width) => scene.paths.push({
      id, points: points.map(([x, y]) => ({x, y})), color, width,
    });

    const floorTap = /^floor_([0-2])$/.exec(tap);
    const roomTap = /^room_hit_(\d+)$/.exec(tap);
    const groupTap = /^campaign_group_(\w+)$/.exec(tap);
    let entry;
    if (floorTap) {
      local.floor = +floorTap[1];
      local.room = null;
    } else if (roomTap && floorOf(+roomTap[1]) === local.floor) {
      const room = +roomTap[1];
      entry = options.find(item => item.move.kind === 'entry' && item.loc === room)?.move;
      local.room = local.room === room ? null : room;
      local.group = null;
      local.page = 0;
    } else if (groupTap && options.some(item => item.group === groupTap[1])) {
      local.group = groupTap[1];
      local.room = null;
      local.page = 0;
    } else if (tap === 'campaign_clear') {
      local.group = null;
      local.room = null;
      local.page = 0;
    } else if (tap === 'crew_details') {
      local.crew = !local.crew;
    }

    const roomOptions = options.filter(item => item.loc === local.room);
    const filterRoom = local.room != null && roomOptions.length > 0;
    const list = filterRoom ? roomOptions : options.filter(item => !local.group || item.group === local.group);
    const maxPage = Math.max(0, Math.ceil(list.length / 18) - 1);
    local.page = Math.min(maxPage, Math.max(0, local.page +
      (tap === 'campaign_next' ? 1 : tap === 'campaign_previous' ? -1 : 0)));
    const showList = options.length <= 18 || local.group || filterRoom;

    if (state.replay) label('replay', t('replay'), 16, 11, 20, '#bbd0de');
    const status = v.status === 'win' ? t('win') : v.status === 'caught' ? t('caught') : over
      ? t('heist_finished') : v.choice ? t('deciding', {name: name(turn)}) : t('turn', {name: name(turn)});
    label('status', status, 16, 36, 32, '#f7d990');
    const prompt = over ? '' : v.choice ? t('choice_prompt') :
      v.phase === 'entry' ? t('entry_prompt') : t('actions_left', {count: v.ap});
    if (prompt) label('prompt', prompt, 16, 74, 25);

    const count = rooms.filter(room => room.kind === 18 && room.flags & 2).length;
    const escaped = v.agents.filter(agent => agent.escaped).length;
    label('progress', t('heist_progress', {count, escaped, total: v.agents.length}), 16, 108, 22, '#bbd0de');
    for (let floor = 0; floor < 3; floor++) {
      const x = 86 + floor * 158;
      const text = t('floor', {floor: floor + 1});
      piece('floor_tab_' + floor, floor === local.floor ? 'tab_on' : 'tab', x, 159, text);
      hit('floor_' + floor, x, 159, 148, 40, text);
    }

    const xy = room => [68 + (room % 4) * 116, 239 + Math.floor((room % 16) / 4) * 94];
    const base = local.floor * 16;
    const guard = v.guards[local.floor];
    const activeRooms = new Set(options.map(item => item.loc));
    const shownSafe = rooms.findIndex((room, index) => floorOf(index) === local.floor && room.kind === 18);
    for (let room = base; room < base + 16; room++) {
      const [x, y] = xy(room);
      const {kind, flags, number} = rooms[room];
      const roomTitle = kind < 0 ? t('unknown') : title('room_' + kind);
      const type = kind < 0 ? 'sealed' : kind === 18 ? 'safe' : kind === 19 ? 'stairs' : 'room';
      piece('room_' + room, type, x, y, '');
      const marked = activeRooms.has(room) || local.room === room;
      if (marked) path('outline_' + room, [[x-53,y-41],[x+53,y-41],[x+53,y+41],[x-53,y+41],[x-53,y-41]],
        local.room === room ? '#f9d481' : '#79e8d3', 3);
      const sameLine = shownSafe >= 0 && room !== shownSafe &&
        (room % 4 === shownSafe % 4 || Math.floor(room / 4) === Math.floor(shownSafe / 4));
      const code = kind < 0 ? '◇' : kind === 18 ? flags & 2 ? '✓' : '▣' :
        (flags & 64 ? '✓ ' : sameLine ? '• ' : '') + number;
      label('number_' + room, code, x - 46, y - 36, 20, '#f3f6f8', 50);
      if (kind >= 0) label('room_name_' + room, roomTitle, x - 46, y - 3, 18, '#f3f6f8', 94);
      if (guard.target === room) piece('patrol_' + local.floor, 'patrol', x + 40, y - 28, '◇');
      if (v.alarms.includes(room)) piece('alarm_' + room, 'danger', x + 13, y - 28, '!');
      if (guard.pos === room) piece('guard_' + local.floor, 'danger', x + 39, y + 25, '▲');
      if (flags & 32) label('down_' + room, '↓', x + 20, y - 36, 20);
      if (flags & 16) label('up_' + room, '↑', x - 2, y - 36, 20);
      if (v.kitty === room) label('kitty', '🐾', x + 18, y + 15, 17);
      if (v.crow === room) label('crow', '✦', x - 46, y - 35, 18);
      const residents = v.agents.flatMap((agent, seat) => agent.pos === room && !agent.escaped ? [seat] : []);
      residents.forEach((seat, index) => piece('agent_' + seat, 'crew_' + seat, x - 41 + index * 20, y + 25, String(seat + 1)));
      hit('room_hit_' + room, x, y, 110, 86, spot(room) + ' · ' + roomTitle);
    }
    for (const [a, b] of v.walls[local.floor]) {
      const [[x, y], [u, w]] = [xy(base + a), xy(base + b)];
      const cx = (x + u) / 2, cy = (y + w) / 2;
      path('wall_' + a + '_' + b, x === u ? [[cx-47,cy],[cx+47,cy]] : [[cx,cy-37],[cx,cy+37]], '#e1bb8f', 5);
    }

    const chosen = local.room == null ? null : rooms[local.room];
    const focused = chosen ?? rooms[v.agents[v.seat].pos];
    if (chosen) label('room_focus', spot(local.room) + ' · ' +
      (chosen.kind < 0 ? t('unknown') : title('room_' + chosen.kind)), 16, 574, 24);
    else if (guard.pos >= 0) label('patrol', t('guard_line', {
      pos: spot(guard.pos), target: spot(guard.target), speed: guard.speed, cards: guard.remaining,
    }), 16, 574, 23);
    if (focused && focused.kind >= 0) label('tokens', t('room_tokens', focused), 16, 602, 21, '#bbd0de');
    if (v.lastRoll.length) label('dice', t('last_roll', {roll: v.lastRoll.join(' · ')}), 16, 631, 23);
    if (v.lastEvent >= 0) label('event', t('last_event', {event: card('event', v.lastEvent)}), 16, 658, 22);
    v.agents.forEach((agent, seat) => {
      const where = agent.escaped ? t('roof') : spot(agent.pos);
      piece('crew_badge_' + seat, 'crew_' + seat, 25, 700 + seat * 25, String(seat + 1));
      label('crew_line_' + seat, t('crew_line', {name: name(seat), pos: where, stealth: agent.stealth}) +
        ' · ' + card('char', agent.character), 44, 687 + seat * 25, 21, '#f3f6f8', 434);
    });

    if (active && v.choice?.kind === 'consent') {
      const [type, to, who, index, mode] = v.choice.data;
      const agent = v.agents[v.seat];
      const request = type === 0 ? t('trade', {name: name(who), card: card(mode ? 'loot' : 'tool',
        (mode ? agent.loot : agent.tools)[index])}) : t('order', {name: name(who), pos: spot(to)});
      label('choice_detail', request, 16, 11, 22);
    } else if (active && v.choice?.kind === 'spot') {
      label('choice_detail', t('next_patrol', {pos: spot(v.choice.data[0])}), 16, 11, 22);
    }

    if (options.length > 18 && !showList) {
      for (const group of new Set(options.map(item => item.group))) {
        const count = options.filter(item => item.group === group).length;
        const action = t('group_' + group) === 'group_' + group ? options.find(item => item.group === group).label :
          t('group_' + group);
        button('campaign_group_' + group, action + ' (' + count + ')');
      }
    }
    if (local.group || filterRoom) button('campaign_clear', t('campaign_all'));
    if (showList) {
      for (const item of list.slice(local.page * 18, (local.page + 1) * 18)) {
        button('campaign_pick_' + item.index, item.label, item.move);
      }
      if (local.page > 0) button('campaign_previous', '‹');
      if (local.page < maxPage) button('campaign_next', '›');
    }
    button('crew_details', t(local.crew ? 'close_details' : 'crew'));
    if (local.crew) v.agents.forEach((agent, seat) => {
      const details = [t('char_' + agent.character), ...agent.tools.map(id => t('tool_' + id)),
        ...agent.loot.map(id => t('loot_' + id))];
      details.forEach((text, index) => scene.controls.push({
        id: 'crew_card_' + seat + '_' + index, kind: 'button', label: name(seat) + ' · ' + text, disabled: true,
      }));
    });
    if (chosen?.kind >= 0) scene.controls.push({
      id: 'room_detail', kind: 'button', label: t('room_' + chosen.kind), disabled: true,
    });

    return {scene, local_state: local, ...(entry || intents.has(tap) ? {make_move: entry ?? intents.get(tap)} : {})};
  },
};
