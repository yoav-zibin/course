const COLS = 12;
const ROTATIONS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const TILE_COLORS = [[0, 0], [1, 1], [2, 2], [0, 1], [0, 2], [1, 2]];
const TILE_KEYS = ['rr', 'yy', 'bb', 'ry', 'rb', 'yb'];
const COLOR_KEYS = ['red', 'yellow', 'blue'];
const COLOR_MARKS = ['●', '╱', '◆'];
const REGION_COLORS = ['#dc897b', '#edca72', '#91c4d3'];
const START = new Set([53, 54, 65]);
const VILLAGES = new Set([14, 21, 17, 18, 49, 70, 98, 101, 102, 105]);
const center = cell => ({x: 36 + cell % COLS * 48, y: 155 + Math.floor(cell / COLS) * 48});

const gameUI = {
  reduce(message, local) {
    const state = message.type === 'ui_event' ? message.state_changed : message;
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    if (!state?.view?.cells) return {scene};

    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = view.players.map(player => Array.from(player.display_name).slice(0, 15).join(''));
    const over = state.status === 'over' || view.winner !== null || view.draw;
    const active = state.status === 'ongoing' && !over && !state.replay
      && state.acting_for_player_index === view.to_move;
    const hand = view.my_hand ?? [];
    const key = JSON.stringify([view.moves, view.to_move, state.acting_for_player_index, state.replay?.index, hand]);
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const optionsByTile = hand.map(type => active
      ? view.options.filter(move => move.tile === hand.indexOf(type)) : []);
    let selected = active && local?.key === key ? local.selected : null;
    let rot = selected == null ? 0 : local.rot;
    const picked = /^select_([0-2])$/.exec(event);
    if (picked && optionsByTile[Number(picked[1])]?.length) {
      const index = Number(picked[1]);
      selected = selected === index ? null : index;
      rot = selected == null ? 0 : Math.min(...optionsByTile[selected].map(move => move.rot));
    }
    if (event === 'clear') selected = null;
    const rotations = selected == null ? [] : [...new Set(optionsByTile[selected].map(move => move.rot))].sort();
    if (event === 'turn_tile' && rotations.length > 1) rot = rotations[(rotations.indexOf(rot) + 1) % rotations.length];
    const options = selected == null ? [] : optionsByTile[selected].filter(move => move.rot === rot);

    const label = (id, text, x, y, font_size = 21, color = '#f7eed7') => {
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const piece = (id, type, position, extra = {}) => {
      scene.pieces.push({id, type, board: 'main', position, actions: [], ...extra});
    };
    const target = (id, position, aria_label, width, height, extra = {}) => {
      scene.targets.push({id, board: 'main', position, aria_label, color: '#ffe9a89e',
        hit_area: {x: -width / 2, y: -height / 2, width, height}, ...extra});
    };

    let status = t(active ? 'qin_your_turn' : 'qin_turn', {name: names[view.to_move]});
    if (over) {
      status = view.draw ? t('board_draw') : view.winner == null ? t('over') : t('wins', {name: names[view.winner]});
    }
    label('status', status, 14, 8, 27);
    for (const [i, name] of names.entries()) {
      const x = 14 + i * 292;
      piece('seat_' + i, 'pagoda_' + i, {x: x + 11, y: 56});
      label('name_' + i, name, x + 30, 42, 22);
      label('stock_' + i, t('qin_reserve', {n: view.left[i]}), x, 69, 20);
      label('count_' + i, t('qin_tiles', {n: view.hand_counts[i]}), x, 93, 19, '#c1ded2');
    }

    for (const [i, color] of view.cells.entries()) {
      const pos = center(i);
      const {x, y} = pos;
      const owner = view.own[i];
      const town = VILLAGES.has(i);
      const n = i + 1;
      if (view.last?.includes(i) || owner >= 0 || START.has(i)) {
        piece('rim_' + i, view.last?.includes(i) ? 'last' : owner >= 0 ? 'rim_' + owner : 'start', pos);
      }
      const key = town ? (owner < 0 ? 'cell_village_free' : 'cell_village_held')
        : color < 0 ? 'cell_grass' : (view.pg[i] === 2 ? 'double_' : view.pg[i] ? 'pagoda_' :
          START.has(i) ? 'start_' : owner >= 0 ? 'province_' : 'tile_') + COLOR_KEYS[color];
      piece('cell_' + i, color >= 0 ? 'region_' + color : town ? 'village' : 'field', pos, {
        text: town ? '⌂' : COLOR_MARKS[color] ?? '',
        aria_label: t(key, {n, name: names[owner]}),
      });
      if (view.pg[i] && owner >= 0) {
        piece('pagoda_' + i, 'pagoda_' + owner, {x: x + 11, y: y - 11},
          {text: String(view.pg[i]), z: 1});
      }
    }

    for (const option of options) {
      const a = center(option.at);
      const b = center(option.at + [1, COLS, -1, -COLS][rot]);
      const colors = TILE_COLORS[hand[selected]];
      target('place_' + option.at, a, t('qin_place', {a: option.at + 1,
        b: option.at + [1, COLS, -1, -COLS][rot] + 1}), 46, 46, {
        preview: [a, b].map((position, i) => ({
          position, color: REGION_COLORS[colors[i]], text: COLOR_MARKS[colors[i]],
        })),
      });
    }

    label('deck', t('qin_deck', {n: view.deck}), 14, 615, 20, '#c1ded2');
    if (view.last) {
      const mover = over ? view.to_move : 1 - view.to_move;
      label('last_move', t('qin_last', {name: names[mover]}), 292, 615, 20, '#ffe9a8');
    }
    if (active || (!over && hand.length)) {
      label('hint', t(active ? selected == null ? 'hint_select' : 'qin_hint_place' : 'your_tiles'), 14, 647, 23);
      for (const [i, type] of hand.entries()) {
        const x = 104 + 195 * i, y = 723;
        const [dx, dy] = ROTATIONS[selected === i ? rot : 0];
        const available = optionsByTile[i].length > 0;
        if (selected === i) piece('selected_' + i, dx ? 'selection_h' : 'selection_v', {x, y});
        TILE_COLORS[type].forEach((color, half) => {
          const offset = half === 0 ? -21 : 21;
          piece('hand_' + i + '_' + half, 'region_' + color, {x: x + dx * offset, y: y + dy * offset},
            {scale: 0.95, opacity: active && !available ? 0.5 : 1, text: COLOR_MARKS[color]});
        });
        if (available) target('select_' + i, {x, y}, t('tile_' + TILE_KEYS[type]), 122, 88,
          {color: '#ffe9a84d'});
      }
    }
    if (rotations.length > 1) scene.controls.push({id: 'turn_tile', label: t('turn_button'), kind: 'button'});
    if (selected != null) scene.controls.push({id: 'clear', label: t('back_button'), kind: 'button'});
    const placement = options.find(option => event === 'place_' + option.at);
    return {
      scene, local_state: {key, selected, rot},
      ...(placement ? {make_move: {...placement, tile: selected}} : {}),
    };
  },
};
