const WORDS = {
  "waiting_platform": "Waiting for the platform…",
  "replay": "Viewing move {index} of {total} · read only",
  "over_wins": "{name} wins!",
  "over_none": "The match is over.",
  "player_plain": "{name}",
  "player_you": "{name} (you)",
  "pass": "Pass",
  "board_title": "Board",
  "actions_left": "Your turn ({count} actions left in the match): tap a move.",
  "server_it_is_not_your_turn": "it is not your turn",
  "server_that_move_is_not_allowed": "that move is not allowed",
  "server_the_game_is_over": "the game is over",
  "turn": "{name} to act",
  "draw": "Draw",
  "strength": "Strength {score}",
  "remaining": "Actions left: {count}",
  "elimination": "An army was eliminated.",
  "limit_reached": "30-action limit reached.",
  "unit": "Army {side}, strength {score}, square {cell}",
  "attack_to": "Attack {cell}",
  "step_to": "Move to {cell}",
  "source_hint": "Tap or drag a highlighted unit.",
  "destination_hint": "Choose a highlighted square.",
  "pass_hint": "No legal move. Pass.",
  "last_step": "Army {side} moved {from} → {to}.",
  "last_capture": "Army {side} captured the unit on {to} from {from}.",
  "last_trade": "{from} → {to}: both units were removed.",
  "last_repelled": "{from} → {to}: the defender held.",
  "last_pass": "Army {side} passed.",
  "mutual_elimination": "Both armies were eliminated."
};

const BOARD = 'battlefield';
const SIZE = 86;
const LEFT = 28;
const TOP = 144;
const SIDES = ['A', 'B'];
const COLORS = ['#9bd9ff', '#ffc177'];

function square(cell) {
  return {cell: String(cell)};
}

function coordinate(cell) {
  return 'ABCD'[cell % 4] + (1 + Math.floor(cell / 4));
}

function outline(cell, inset) {
  const x = LEFT + cell % 4 * SIZE + inset;
  const y = TOP + Math.floor(cell / 4) * SIZE + inset;
  const edge = SIZE - 2 * inset;
  return [{x, y}, {x: x + edge, y}, {x: x + edge, y: y + edge}, {x, y: y + edge}, {x, y}];
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const t = (key, values = {}) => (state.strings?.[key] ?? WORDS[key])
      .replace(/\{(\w+)\}/g, (token, arg) => String(values[arg] ?? token));
    const units = view?.panels.find(panel => panel.id === 'board')?.items ?? [];
    const done = view?.over || state.status === 'over';
    const ongoing = !done && state.status === 'ongoing' && view?.cur != null;
    const active = ongoing && !state.replay && state.acting_for_player_index === view.cur &&
      (state.turn_of_player_indices ?? []).includes(view.cur);
    const legal = active ? view.legal.map(entry => entry.move) : [];
    const pass = legal.find(move => move.pass);
    const routes = new Map();
    for (const move of legal) {
      if (move.pass) continue;
      const id = 'unit-' + units[move.from].unit;
      if (!routes.has(id)) routes.set(id, []);
      routes.get(id).push(move);
    }

    const key = (state.move_count ?? 0) + ':' + view?.cur;
    let selected = previous?.key === key && routes.has(previous.selected) ? previous.selected : null;
    let move;
    if (event?.type === 'tap') {
      if (routes.has(event.id)) selected = selected === event.id ? null : event.id;
      else if (event.id === 'pass') move = pass;
      else move = routes.get(selected)?.find(action => 'square-' + action.to === event.id);
    } else if (event?.type === 'drop') {
      move = routes.get(event.piece_id)?.find(action => 'square-' + action.to === event.target_id);
      selected = null;
    }
    if (move) selected = null;

    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    const label = (id, text, x, y, font_size, color = '#eff6f5') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const line = (id, text, y, size, color) => {
      const maxLength = Math.floor(650 / size);
      let rest = text.trim().split(/\s+/u);
      let row = 0;
      while (rest.length) {
        let part = rest.shift();
        while (rest.length && Array.from(part + ' ' + rest[0]).length <= maxLength) {
          part += ' ' + rest.shift();
        }
        label(id + '-' + row, part, LEFT, y + row * (size + 3), size, color);
        row++;
      }
    };

    const names = SIDES.map((side, seat) => {
      const name = Array.from(state.players[seat]?.name ?? side);
      return name.length > 12 ? name.slice(0, 11).join('') + '…' : name.join('');
    });
    const winners = view?.winners ?? [];
    const status = done ? winners.length === 1 ? t('over_wins', {name: SIDES[winners[0]] + ' · ' + names[winners[0]]})
      : winners.length > 1 ? t('draw') : t('over_none')
      : ongoing ? t('turn', {name: SIDES[view.cur] + ' · ' + names[view.cur]}) : t('waiting_platform');
    line('status', status, 12, 23, ongoing ? COLORS[view.cur] : '#ffe1a3');
    if (view?.scores) names.forEach((name, seat) => {
      const x = LEFT + seat * 180;
      const player = t(state.my_player_index === seat ? 'player_you' : 'player_plain', {name});
      label('player-' + seat, SIDES[seat] + ' · ' + player, x, 66,
        Array.from(player).length > 20 ? 13 : 16, COLORS[seat]);
      label('strength-' + seat, t('strength', {score: view.scores[seat]}), x, 87, 16);
    });
    const remaining = view?.status?.p?.count;
    const detail = state.replay ? t('replay', state.replay) : view?.over
      ? t(view.scores.every(score => score === 0) ? 'mutual_elimination'
        : view.scores.includes(0) ? 'elimination' : 'limit_reached')
      : remaining != null ? t('remaining', {count: remaining}) : '';
    if (detail) line('detail', detail, 112, 15, '#ccdfdc');

    const last = view?.last;
    if (last?.from != null) {
      for (const cell of [last.from, last.to]) {
        scene.paths.push({id: 'last-' + cell, points: outline(cell, 5), width: 3, color: '#acc5cc'});
      }
    }

    for (let index = 0; index < 4; index++) {
      label('file-' + index, 'ABCD'[index], LEFT + (index + 0.45) * SIZE, 131, 12, '#ccdfdc');
      label('rank-' + index, String(index + 1), 10, TOP + (index + 0.43) * SIZE, 13, '#ccdfdc');
    }
    units.forEach((unit, cell) => {
      if (unit.unit == null) return;
      const id = 'unit-' + unit.unit;
      const seat = unit.c === 2 ? 0 : 1;
      const reachable = routes.get(id);
      const chosen = selected === id;
      let type = 'army_' + seat;
      if (chosen) type += '_selected';
      else if (reachable) type += '_ready';
      scene.pieces.push({id, type, text: unit.t, board: BOARD, position: square(cell),
        aria_label: t('unit', {side: SIDES[seat], score: unit.t.slice(1), cell: coordinate(cell)}),
        actions: reachable ? ['tap', 'move'] : [], selected: chosen,
        ...(reachable ? {move_targets: reachable.map(action => 'square-' + action.to)} : {})});
    });

    const destinations = new Set(legal.filter(action => !action.pass).map(action => action.to));
    const selectedTargets = new Set(routes.get(selected)?.map(action => action.to));
    for (const cell of destinations) {
      const attack = units[cell].unit != null;
      const target = selectedTargets.has(cell);
      scene.targets.push({id: 'square-' + cell, board: BOARD, position: square(cell),
        aria_label: t(attack ? 'attack_to' : 'step_to', {cell: coordinate(cell)}),
        color: attack ? '#ffaf78a0' : '#a5e5bc85',
        hit_area: {x: -38, y: -38, width: 76, height: 76}});
      if (target) scene.paths.push({id: 'option-' + cell, points: outline(cell, 8),
        width: 4, color: attack ? '#ffc177' : '#a5e5bc'});
    }
    if (pass) scene.controls.push({id: 'pass', kind: 'button', label: t('pass')});
    if (active) line('hint', t(pass ? 'pass_hint' : selected ? 'destination_hint' : 'source_hint'),
      499, 18, '#ffe1a3');
    if (last) {
      const survivor = units[last.to]?.unit;
      const result = !last.attack ? 'last_step' : survivor == null ? 'last_trade'
        : survivor === last.unit ? 'last_capture' : 'last_repelled';
      const recent = last.pass ? t('last_pass', {side: SIDES[last.seat]})
        : t(result, {side: SIDES[last.seat], from: coordinate(last.from), to: coordinate(last.to)});
      line('recent', recent, 545, 17, '#eff6f5');
    }
    return {scene, local_state: {key, selected}, ...(move ? {make_move: move} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view.last;
    if (!last || last.unit == null) return [];
    const board = view.panels.find(panel => panel.id === 'board');
    if (board?.items[last.to]?.unit !== last.unit) return [];
    return [{piece_id: 'unit-' + last.unit, path: [last.from, last.to].map(cell =>
      ({board: BOARD, position: square(cell)}))}];
  },
};
