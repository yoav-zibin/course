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
  "attack_to": "Move to {cell}",
  "step_to": "Attack {cell}",
  "source_hint": "Tap or drag a highlighted unit.",
  "destination_hint": "Choose a highlighted square.",
  "pass_hint": "No legal move. Pass.",
  "last_step": "Army {side} moved {from} → {to}.",
  "last_capture": "Army {side} captured the unit on {to} from {from}.",
  "last_trade": "{from} → {to}: both units were removed.",
  "last_repelled": "{from} → {to}: the defender held.",
  "last_pass": "Army {side} passed."
};

const BOARD = 'battlefield';
const SIDE = ['A', 'B'];
const SIDE_COLOR = ['#9dd5ff', '#ffb987'];
const CELL_SIZE = 96;
const BOARD_X = 24;
const BOARD_Y = 146;

function square(cell) {
  return {cell: String(cell)};
}

function coordinate(cell) {
  return 'ABCD'[cell % 4] + (1 + Math.floor(cell / 4));
}

function outline(cell) {
  const x = BOARD_X + cell % 4 * CELL_SIZE + 4;
  const y = BOARD_Y + Math.floor(cell / 4) * CELL_SIZE + 4;
  const edge = CELL_SIZE - 8;
  return [{x, y}, {x: x + edge, y}, {x: x + edge, y: y + edge},
    {x, y: y + edge}, {x, y}];
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const t = (key, args = {}) => (state.strings?.[key] ?? WORDS[key])
      .replace(/\{(\w+)\}/g, (_, arg) => String(args[arg]));
    const players = SIDE.map((side, seat) => {
      const name = Array.from(state.players[seat]?.name ?? side);
      return name.length > 16 ? name.slice(0, 15).join('') + '…' : name.join('');
    });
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
    }
    if (event?.type === 'drop') {
      move = routes.get(event.piece_id)?.find(action => 'square-' + action.to === event.target_id);
      selected = null;
    }
    if (move) selected = null;

    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    const label = (id, text, x, y, font_size, color = '#e9f2f6') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const wrap = (id, text, y, size, color) => {
      const lineLimit = Math.floor(708 / size);
      let line = '';
      let row = 0;
      for (const word of text.split(/\s+/u)) {
        if (line && Array.from(line + ' ' + word).length > lineLimit) {
          label(id + '-' + row, line, 24, y + row * (size + 3), size, color);
          line = '';
          row++;
        }
        line = line ? line + ' ' + word : word;
      }
      label(id + '-' + row, line, 24, y + row * (size + 3), size, color);
    };

    const winners = view?.winners ?? [];
    const status = done ? winners.length === 1 ? t('over_wins', {name: players[winners[0]]})
      : winners.length > 1 ? t('draw') : t('over_none')
      : ongoing ? t('turn', {name: players[view.cur]}) : t('waiting_platform');
    wrap('status', status, 12, 24, ongoing ? SIDE_COLOR[view.cur] : '#f6deae');
    if (view?.scores) players.forEach((name, seat) => {
      const x = seat === 0 ? 24 : 222;
      const you = state.my_player_index === seat;
      const short = Array.from(name).slice(0, 12).join('');
      const player = t(you ? 'player_you' : 'player_plain', {name: short === name ? name : short + '…'});
      label('player-' + seat, SIDE[seat] + ' · ' + player, x, 68,
        Array.from(player).length > 21 ? 14 : 16, SIDE_COLOR[seat]);
      label('strength-' + seat, t('strength', {score: view.scores[seat]}), x, 89, 17);
    });
    const remaining = view?.status?.p?.count;
    const detail = state.replay ? t('replay', state.replay) : view?.over
      ? t(view.scores.includes(0) ? 'elimination' : 'limit_reached')
      : remaining != null ? t('remaining', {count: remaining}) : '';
    if (detail) wrap('detail', detail, 112, 16, '#c4d6da');

    for (let index = 0; index < 4; index++) {
      label('file-' + index, 'ABCD'[index], BOARD_X + (index + 0.43) * CELL_SIZE, 131, 13, '#c4d6da');
      label('rank-' + index, String(index + 1), 8, BOARD_Y + (index + 0.43) * CELL_SIZE, 13, '#c4d6da');
    }

    const last = view?.last;
    if (last?.from != null) {
      for (const cell of [last.from, last.to]) {
        scene.paths.push({id: 'last-' + cell, points: outline(cell), width: 3, color: '#c7dce6'});
      }
    }
    units.forEach((unit, cell) => {
      if (unit.unit == null) return;
      const id = 'unit-' + unit.unit;
      const seat = unit.c === 2 ? 0 : 1;
      const reachable = routes.get(id);
      scene.pieces.push({id, type: 'army_' + seat, text: unit.t, board: BOARD, position: square(cell),
        aria_label: t('unit', {side: SIDE[seat], score: unit.t.slice(1), cell: coordinate(cell)}),
        actions: reachable ? ['tap', 'move'] : [], selected: selected === id,
        ...(reachable ? {move_targets: reachable.map(action => 'square-' + action.to)} : {})});
    });

    const destinations = new Set(legal.flatMap(action => action.pass ? [] : [action.to]));
    const selectedTargets = new Set(routes.get(selected)?.map(action => action.to));
    for (const cell of destinations) {
      const attack = units[cell].unit != null;
      const emphasized = !selected || selectedTargets.has(cell);
      scene.targets.push({id: 'square-' + cell, board: BOARD, position: square(cell),
        aria_label: t(attack ? 'attack_to' : 'step_to', {cell: coordinate(cell)}),
        color: emphasized ? attack ? '#ec926470' : '#a7dfb770' : '#c9d9d612',
        hit_area: {x: -42, y: -42, width: 84, height: 84}});
    }
    if (pass) scene.controls.push({id: 'pass', kind: 'button', label: t('pass')});

    if (active) wrap('hint', t(pass ? 'pass_hint' : selected ? 'destination_hint' : 'source_hint'),
      539, 19, '#f6deae');
    if (last?.result) wrap('recent', t('last_' + last.result, {
      side: SIDE[last.seat],
      ...(last.pass ? {} : {from: coordinate(last.from), to: coordinate(last.to)}),
    }), 590, 18, '#dbe9ed');
    return {scene, local_state: {key, selected}, ...(move ? {make_move: move} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view.last;
    if (!last || !['step', 'capture'].includes(last.result)) return [];
    return [{piece_id: 'unit-' + last.unit, path: [last.from, last.to].map(cell =>
      ({board: BOARD, position: square(cell)}))}];
  },
};
