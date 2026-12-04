const MARKS = {A:'⚓', C:'✥', L:'◈', S:'◓', T:'★', W:'≋'};
const CAVE = -1, BOAT = 36;
const COLORS = ['#a7bbeb', '#e09f94', '#eac979', '#a0ccb0', '#d1b2da'];

function trackPosition(square) {
  if (square === CAVE) return {x:55, y:186};
  if (square === BOAT) return {x:55, y:641};
  const row = Math.floor(square / 6), col = square % 6;
  return {x:55 + (row % 2 ? 5 - col : col) * 98, y:249 + row * 66};
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const turn = state.turn_of_player_indices?.[0];
    const actor = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && actor != null && actor === turn;
    const names = state.players.map(p => Array.from(p.name).slice(0, 18).join(''));
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, arg) => args[arg] ?? '');
    const place = square => square === CAVE ? t('cave') : square === BOAT ? t('boat') : '#' + (square + 1);
    const tap = event?.type === 'tap' ? event.id : '';
    const key = state.move_count + ':' + (active ? actor : '-');
    const local = previous?.key === key ? {...previous} : {key, from:null, card:null};
    const choices = active ? v.moves : [];
    const origins = new Set(choices.flatMap(move => move.from == null ? [] : [move.from]));
    const pickedOrigin = /^smuggle_from_(-?\d+)$/.exec(tap);
    if (pickedOrigin && origins.has(+pickedOrigin[1])) {
      local.from = +pickedOrigin[1];
      local.card = null;
    }
    if (!origins.has(local.from)) local.from = origins.values().next().value ?? null;
    const moves = choices.filter(move => move.from === local.from);
    const forwards = moves.filter(move => move.kind === 'forward');
    const back = moves.find(move => move.kind === 'back');
    const pickedCard = /^smuggle_card_([ACLSTW])$/.exec(tap);
    if (pickedCard && forwards.some(move => move.card === pickedCard[1])) {
      local.card = local.card === pickedCard[1] ? null : pickedCard[1];
    }
    const preview = forwards.filter(move => !local.card || move.card === local.card);
    const last = v.last[v.last.length - 1];

    const scene = {pieces:[], targets:[], controls:[], labels:[], paths:[]};
    const intents = new Map();
    const label = (id, text, x, y, font_size, color = '#f5eedf') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text, z) =>
      scene.pieces.push({id, type, board:'main', position:{x, y}, text, z, actions:[]});
    const hit = (id, x, y, width, height, aria_label, move) => {
      scene.targets.push({id, board:'main', position:{x, y}, aria_label, color:'#00000000',
        hit_area:{x:-width/2, y:-height/2, width, height}});
      if (move) intents.set(id, move);
    };
    const button = (id, label, move) => {
      scene.controls.push({id, kind:'button', label});
      intents.set(id, move);
    };

    const over = state.status === 'over';
    let status = t('watching');
    if (over) {
      status = v.winner == null ? t('match_ended') :
        v.winner === v.my_seat ? t('won') : t('winner', {name:names[v.winner]});
    } else if (turn != null) {
      status = t('turn_status', {name:names[turn], left:3-v.actions});
    }
    label('status', status, 15, 10, 22, COLORS[turn ?? v.winner] ?? '#f5eedf');
    if (over && v.winner != null) label('finish_reason', t('finish_reason'), 15, 43, 19);
    if (active) {
      const hint = origins.size === 0 ? (v.actions ? 'no_move' : 'no_move_pass') :
        forwards.length === 0 ? 'back_hint' : local.card ? 'destination_hint' : 'card_hint';
      label('hint', t(hint), 15, 43, 19);
    }
    if (last) {
      const action = last.kind === 'pass' ? t('last_pass', {draw:last.draw}) :
        last.kind === 'back' ? t('last_back', {draw:last.draw ?? 0}) : MARKS[last.card];
      const route = last.kind === 'pass' ? '' : ' · ' + place(last.from) + ' → ' + place(last.to);
      label('latest', t('latest', {name:names[last.seat], action}) + route, 15, 71, 18, '#ffc1ae');
    }
    v.pieces.forEach((list, seat) => {
      const x = 16 + seat % 3 * 195, y = 110 + Math.floor(seat / 3) * 29;
      const progress = list.filter(square => square === BOAT).length;
      const name = Array.from(names[seat]).slice(0, 8).join('');
      piece('crew_badge_' + seat, 'team_' + seat, x + 11, y + 10, String(seat + 1), 2);
      label('crew_' + seat, (seat === turn && !over ? '▸ ' : '') +
        name + '  ' + progress + '/6  ▤' + v.hand_counts[seat], x + 26, y, 17, COLORS[seat]);
    });
    label('stock', t('deck', {count:v.deck_count}), 335, 174, 18);

    scene.paths.push({id:'tunnel', points:Array.from({length:38}, (_, i) => trackPosition(i - 1)),
      color:'#779ba2', width:11});
    for (let square = CAVE; square <= BOAT; square++) {
      const {x, y} = trackPosition(square);
      const special = square === CAVE || square === BOAT;
      const symbol = v.track[square];
      const candidates = preview.filter(move => move.to === square);
      const retreat = !local.card && back?.to === square;
      const marked = square === local.from ? 'origin_selected' : candidates.length ? 'destination' :
        retreat ? 'retreat' : origins.has(square) ? 'origin' : null;
      const type = marked ?? (special ? 'harbor' : square % 2 ? 'track_light' : 'track_dark');
      piece('island_' + square, type, x, y, special ? undefined : MARKS[symbol], 1);
      if (special) label('harbor_' + square, place(square), x + 54, y - 12, 21);
      else label('number_' + square, String(square + 1), x - 34, y - 22, 13, '#203742');

      const counts = v.pieces.map(list => list.filter(p => p === square).length);
      const crews = counts.flatMap((count, seat) => count ? [{seat, count}] : []);
      crews.forEach(({seat, count}, i) => {
        const tokenX = special ? x - 40 + i * 20 : x + (i - (crews.length - 1) / 2) * 22;
        piece('token_' + square + '_' + seat, 'team_' + seat, tokenX,
          y + (special ? 0 : 20), String(count), 2);
      });
      if (last?.to === square) piece('last_landing', 'last_marker', x + 33, y - 16, '●', 3);
      if (origins.has(square)) {
        const name = special ? place(square) :
          t('square_label', {number:square+1, symbol:t('sym_' + symbol), count:counts.reduce((a,b) => a+b, 0)});
        hit('smuggle_from_' + square, x, y, 88, 58, name);
      }
      if (candidates.length === 1) {
        const move = candidates[0];
        hit('smuggle_to_' + square, x, y, 88, 58,
          t('forward_to', {symbol:t('sym_' + move.card), place:place(square)}),
          {kind:'forward', from:move.from, card:move.card});
      }
    }

    if (back) button('smuggle_back', t('back_to', {place:place(back.to), draw:back.draw}),
      {kind:'back', from:back.from});
    if (choices.some(move => move.kind === 'end')) {
      button('smuggle_end', t(v.actions ? 'end_turn' : 'pass_draw'), {kind:'end'});
    }
    if (v.hand.length) label('hand', t('your_hand'), 15, 689, 19);
    [...new Set(v.hand)].forEach((card, i) => {
      const x = 55 + i * 98, y = 747;
      const move = forwards.find(move => move.card === card);
      const count = v.hand.filter(value => value === card).length;
      piece('hand_' + card, move ? local.card === card ? 'card_selected' : 'card' : 'card_disabled',
        x, y, MARKS[card] + (count > 1 ? ' ×' + count : ''), 1);
      if (move) hit('smuggle_card_' + card, x, y, 88, 60,
        t('forward_to', {symbol:t('sym_' + card), place:place(move.to)}));
    });

    const move = intents.get(tap);
    return {scene, local_state:local, ...(move ? {make_move:move} : {})};
  },
};
