const GROUPS = {
  S: 'setup', H: 'sell_cards', B: 'place_borders', N: 'place_knights',
  X: 'expand_domain', A: 'option_alliance', R: 'option_deserter',
  b: 'place_borders', n: 'place_knights', x: 'expand_domain',
  C: 'market', D: 'draw', F: 'finish',
};
const FACTIONS = ['A', 'B', 'C', 'D'];
const LETTERS = 'ABCDEFGHIJKL';
const LAND = {M: ['field', ''], F: ['forest', '✣'], V: ['village', '⌂'],
  R: ['royal', '♛'], G: ['gold', 'G'], S: ['silver', 'S'], C: ['copper', 'C'], D: ['diamond', 'D']};
const CELL = 46;
const PAGE = 18;

function cellName(cell) {
  return LETTERS[cell % 12] + (1 + Math.floor(cell / 12));
}
function cardName(card) {
  return 'ABCD'[Math.floor(card / 15)] + (1 + card % 15);
}
function edgeCells(edge) {
  const cell = edge < 132 ? Math.floor(edge / 11) * 12 + edge % 11 : edge - 132;
  return [cell, cell + (edge < 132 ? 1 : 12)];
}
function cellPosition(cell) {
  return {x: 47 + cell % 12 * CELL, y: 238 + Math.floor(cell / 12) * CELL};
}
function edgePosition(edge) {
  const [a, b] = edgeCells(edge).map(cellPosition);
  return {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2};
}

function readChoices(view, t) {
  const castle = slot => t('domain_name', {cell: cellName(view.castles[slot])});
  const edge = index => edgeCells(index).map(cellName).join(' ↔ ');
  return view.choices.split('|').filter(Boolean).map((raw, index) => {
    const [group, ...args] = raw.split(':');
    const [a, b, c] = args.map(Number);
    const card = BOARD.cards[a];
    const price = {card: card ? cardName(a) : '', cost: card?.cost};
    let location = null;
    let kind = null;
    let label;
    switch (group) {
      case 'S':
        location = a;
        kind = 'cell';
        label = t('setup_move', {color: FACTIONS[view.placingColor], castle: cellName(a), knight: cellName(b)});
        break;
      case 'H':
        label = t('sell_move', {...price, value: card.sell});
        break;
      case 'B':
      case 'b':
        location = group === 'B' ? b : a;
        kind = 'edge';
        label = t(group === 'B' ? 'border_move' : 'extra_border', {...price, edge: edge(location)});
        break;
      case 'N':
      case 'n': {
        location = group === 'N' ? b : a;
        kind = 'cell';
        const fee = view.terrain[location] === 'F' ? 1 : 0;
        label = t(group === 'N' ? 'knight_move' : 'extra_knight',
          {...price, cell: cellName(location), cost: (group === 'N' ? card.cost : 0) + fee});
        break;
      }
      case 'X':
      case 'x':
        location = group === 'X' ? c : a;
        kind = 'cell';
        label = t(group === 'X' ? 'expand_move' : 'extra_expand',
          {...price, domain: castle(group === 'X' ? b : view.anchor), cell: cellName(location)});
        break;
      case 'A':
        label = t('alliance_move', {...price, domain: castle(b), other: castle(c)});
        break;
      case 'R':
        location = c;
        kind = 'cell';
        label = t('deserter_move', {...price, domain: castle(b), cell: cellName(c)});
        break;
      case 'C':
        label = t('draw_market', price);
        break;
      case 'D':
        label = t('draw_deck', {group: 'ABCD'[view.nextGroup], count: view.deckCount});
        break;
      case 'F':
        label = t('finish');
        break;
    }
    const cardIndex = 'HBNXAR'.includes(group) ? a : null;
    return {index, group, kind, location, label, cardIndex, knight: group === 'S' ? b : null};
  });
}

function lastAction(view, t, names) {
  const last = [...view.log].reverse().find(entry => !entry.startsWith('I:') && !entry.startsWith('P:'));
  if (!last) return null;
  const [group, ...raw] = last.split(':');
  const [seat, a, b, c] = raw.map(Number);
  const castle = slot => t('domain_name', {cell: cellName(view.castles[slot])});
  let action;
  let cells = [];
  let edge = null;
  switch (group) {
    case 'S':
      action = t('setup_move', {color: FACTIONS[a], castle: cellName(b), knight: cellName(c)});
      cells = [b, c];
      break;
    case 'H':
      action = t('sell_move', {card: cardName(a), value: b});
      break;
    case 'B':
      edge = a;
      action = t('extra_border', {edge: edgeCells(a).map(cellName).join(' ↔ ')});
      break;
    case 'N':
      action = t('extra_knight', {cell: cellName(a), cost: b});
      cells = [a];
      break;
    case 'X':
      action = t('extra_expand', {domain: castle(a), cell: cellName(b)});
      cells = [b];
      break;
    case 'A':
      action = t('allied', {first: castle(a), second: castle(b)});
      cells = [view.castles[a], view.castles[b]];
      break;
    case 'R':
      action = t('deserter_feedback', {cell: cellName(b)});
      cells = [b];
      break;
    case 'D':
      action = a === 1 ? t('draw_market', {card: cardName(b)}) : t('draw');
      break;
    default:
      return null;
  }
  return {label: names[seat] + ' · ' + action, cells, edge};
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const actor = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && actor != null && actor === turn;
    const over = view.phase === 'over';
    const setup = view.phase === 'setup' || view.phase === 'neutral';
    const replay = Boolean(state.replay);
    const words = {...WORDS, ...state.strings};
    const t = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(player => Array.from(player.name).slice(0, 15).join(''));
    const key = [state.move_count, actor, view.phase, replay].join(':');
    const local = active && previous?.key === key ? {...previous} : {key, group: null, card: null, page: 0, castle: null, spot: null};
    const scene = {pieces: [], labels: [], targets: [], controls: [], paths: []};
    const options = active ? readChoices(view, t) : [];
    const tap = event?.type === 'tap' ? event.id : '';
    const moves = new Map();
    const uiEvents = new Map();
    const label = (id, text, x, y, font_size = 22, color = '#fff3db') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, position, text) =>
      scene.pieces.push({id, type, board: 'main', position, text, actions: []});
    const target = (id, position, width, height, aria_label) =>
      scene.targets.push({id, board: 'main', position, aria_label, color: '#00000000',
        hit_area: {x: -width / 2, y: -height / 2, width, height}});
    const button = (id, label) => scene.controls.push({id, kind: 'button', label});
    const action = (id, option) => moves.set(id, {choice: option.index});
    const selection = (id, patch) => uiEvents.set(id, patch);
    const pageFor = (group, card, castle, spot) => options.filter(option =>
      (group == null || group === option.group) && (card == null || card === option.cardIndex) &&
      (castle == null || castle === option.location) &&
      (spot == null || spot === option.kind + '_' + option.location));
    const groupTap = /^campaign_group_([A-Za-z])$/.exec(tap);
    const cardTap = /^card_filter_(\d+)$/.exec(tap);
    if (groupTap && options.some(option => option.group === groupTap[1])) {
      Object.assign(local, {group: groupTap[1], card: null, castle: null, spot: null, page: 0});
    } else if (cardTap && options.some(option => option.cardIndex === Number(cardTap[1]))) {
      Object.assign(local, {card: Number(cardTap[1]), group: null, castle: null, spot: null, page: 0});
    } else if (tap === 'campaign_clear') {
      Object.assign(local, {group: null, card: null, castle: null, spot: null, page: 0});
    }

    const last = lastAction(view, t, names);
    const phase = view.phase === 'neutral' ? 'neutral_setup' : view.phase;
    const winnerNames = view.winners.map(seat => names[seat]).join(' · ');
    label('turn', over ? t(view.winners.length === 1 ? 'winner' : 'shared_victory', {names: winnerNames}) :
      replay ? t('replay', {index: state.move_count}) :
        t(active ? 'your_turn' : 'waiting', {name: names[turn ?? view.seat]}), 24, 13, 28, '#ffe3a3');
    const hint = setup && local.castle != null ? t('choose_knight_square', {cell: cellName(local.castle)}) :
      setup && active ? t('choose_castle_square') :
        over ? t(view.reason === 'king' ? 'king_end' : 'cards_exhausted') : t(phase);
    label('phase', hint, 24, 48, 22);
    let detail = t('king_goal', {count: view.goal});
    if (setup) {
      const placed = view.phase === 'neutral' ? view.neutralPlaced : view.setupPlaced[view.seat];
      const count = state.players.length === 4 ? 3 : 4;
      detail = t('pair_progress', {phase: t(phase), placed, count});
    } else if (!over && view.remaining > 0) {
      detail = t('remaining_short', {count: view.remaining});
    }
    if (!over) label('progress', detail, 24, 75, 19);
    names.forEach((name, seat) => {
      const x = 24 + seat % 2 * 284;
      const y = 105 + Math.floor(seat / 2) * 35;
      piece('seat_' + seat, 'faction_' + seat, {x: x + 13, y: y + 12}, FACTIONS[seat]);
      const score = t('inventory', {vp: view.vp[seat], cash: view.cash[seat]});
      label('score_' + seat, name + (seat === turn && !over ? ' ▸' : '') + ' · ' + score,
        x + 29, y + 2, 17, seat === turn && !over ? '#ffe3a3' : '#fff3db');
      if (over && view.gold[seat]) {
        label('bonus_' + seat, t('gold_award', {count: view.gold[seat]}), x + 29, y + 18, 14);
      }
    });
    if (last) label('last_action', last.label, 24, 180, 19, '#ffe3a3');

    const filtered = pageFor(local.group, local.card, local.castle, local.spot);
    const boardChoices = setup || local.group != null || local.card != null || options.length <= PAGE
      ? filtered : [];
    const targetsByPosition = new Map();
    for (const option of boardChoices) {
      if (option.kind == null) continue;
      const location = local.castle != null && setup ? option.knight : option.location;
      const positionKey = option.kind + '_' + location;
      if (!targetsByPosition.has(positionKey)) targetsByPosition.set(positionKey, []);
      targetsByPosition.get(positionKey).push(option);
    }
    for (let i = 0; i < 12; i++) {
      label('column_' + i, LETTERS[i], cellPosition(i).x - 6, 198, 16);
      label('row_' + i, String(i + 1), 3, cellPosition(i * 12).y - 9, 16);
    }
    for (const [cell, terrain] of [...view.terrain].entries()) {
      const position = cellPosition(cell);
      const [type, symbol] = LAND[terrain];
      piece('land_' + cell, type, position, symbol);
      const owner = view.owners[cell];
      if (!setup && owner !== '.') {
        piece('domain_' + cell, 'faction_' + owner, {x: position.x + 14, y: position.y - 13}, FACTIONS[Number(owner)]);
      }
      if (last?.cells.includes(cell)) piece('last_' + cell, 'last', position);
      const figure = view.figures[cell];
      if (figure !== '.') {
        const seat = FACTIONS.indexOf(figure.toUpperCase());
        const castle = figure === figure.toUpperCase();
        piece('figure_' + cell, 'faction_' + seat + (castle ? '_castle' : '_knight'), position, castle ? '♜' : '♞');
      }
      if (local.castle === cell) piece('castle_preview', 'faction_' + view.placingColor + '_castle', position, '♜');
    }
    for (let edge = 0; edge < view.borders.length; edge++) {
      const positionKey = 'edge_' + edge;
      const choices = targetsByPosition.get(positionKey);
      const built = view.borders[edge] === '1';
      if (!built && !choices && last?.edge !== edge) continue;
      const position = edgePosition(edge);
      const vertical = edge < 132;
      piece('border_' + edge, (last?.edge === edge ? 'recent' : built ? 'wall' : 'legal') +
        (vertical ? '_vertical' : '_horizontal'), position);
      if (choices) {
        const id = 'edge_pick_' + edge;
        const aria = choices.length === 1 ? choices[0].label : t('extra_border', {edge: edgeCells(edge).map(cellName).join(' ↔ ')});
        target(id, position, vertical ? 12 : 34, vertical ? 34 : 12, aria);
        if (choices.length === 1) action(id, choices[0]);
        else selection(id, {spot: positionKey, page: 0});
      }
    }
    for (const [positionKey, choices] of targetsByPosition) {
      if (!positionKey.startsWith('cell_')) continue;
      const cell = Number(positionKey.slice(5));
      const position = cellPosition(cell);
      piece('legal_' + cell, 'legal_square', position);
      if (setup && local.castle == null) {
        const id = 'castle_pick_' + cell;
        target(id, position, 36, 36, t('domain_name', {cell: cellName(cell)}));
        selection(id, {castle: cell, page: 0});
      } else {
        const id = 'cell_pick_' + cell;
        target(id, position, 34, 34, choices.length === 1 ? choices[0].label : cellName(cell));
        if (choices.length === 1) action(id, choices[0]);
        else selection(id, {spot: positionKey, page: 0});
      }
    }

    if (view.ownHand && !setup && !over) {
      label('hand', t('hand'), 24, 773, 19);
      for (const [index, card] of [...view.ownHand].entries()) {
        const number = BOARD.alphabet.indexOf(card);
        const data = BOARD.cards[number];
        const ability = data.options.map(option => t('option_' + option.kind, {count: option.count})).join(' / ');
        const x = 24 + 188 * index;
        label('card_' + index, cardName(number), x, 797, 19);
        data.options.forEach((option, row) => label('ability_' + number + '_' + row,
          t('option_' + option.kind, {count: option.count}), x + 35, 797 + row * 17, 15));
        label('price_' + index, t('card_values', {cost: data.cost, sell: data.sell}), x, 832, 15);
        if (view.phase === 'choose' && active) button('card_filter_' + number, cardName(number) + ' · ' + ability);
      }
    }
    if (active && options.length > PAGE && local.group == null && local.card == null && local.castle == null) {
      for (const group of new Set(options.map(option => option.group))) {
        button('campaign_group_' + group, t(GROUPS[group]));
      }
    }
    if (local.group != null || local.card != null || local.castle != null) button('campaign_clear', t('campaign_all'));
    if (options.length <= PAGE || local.group != null || local.card != null || local.castle != null) {
      const max = Math.max(0, Math.ceil(filtered.length / PAGE) - 1);
      if (tap === 'campaign_previous') local.page = Math.max(0, local.page - 1);
      if (tap === 'campaign_next') local.page = Math.min(max, local.page + 1);
      for (const option of filtered.slice(local.page * PAGE, (local.page + 1) * PAGE)) {
        const id = 'campaign_pick_' + option.index;
        button(id, option.label);
        action(id, option);
      }
      if (local.page > 0) button('campaign_previous', t('previous'));
      if (local.page < max) button('campaign_next', t('more'));
    }
    const patch = uiEvents.get(tap);
    if (patch) return gameUI.reduce(state, {...local, ...patch});
    const move = moves.get(tap);
    return {scene, local_state: local, ...(move ? {make_move: move} : {})};
  },
};
