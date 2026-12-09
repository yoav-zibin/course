const FILES = 9;
const RANKS = 8;
const CELL_WIDTH = 66;
const CELL_HEIGHT = 60;
const BOARD_X = 9;
const BOARD_Y = 104;

const file = square => square % FILES;
const rank = square => Math.floor(square / FILES);
const row = square => RANKS - 1 - rank(square);
const squareName = square => String.fromCharCode(65 + file(square)) + (rank(square) + 1);
const cell = square => ({cell: String(row(square) * FILES + file(square))});
const waypoint = square => ({board: 'main', position: cell(square)});
const center = square => ({
  x: BOARD_X + (file(square) + 0.5) * CELL_WIDTH,
  y: BOARD_Y + (row(square) + 0.5) * CELL_HEIGHT,
});
const route = move => move.bend === undefined ? [move.from, move.to] : [move.from, move.bend, move.to];

// The view supplies top and north. Recover east from the same die chirality
// as the rules (top 1, north 2, east 3), then roll each leg in order.
const EAST = new Map();
function recordOrientation(top, north, east) {
  const key = top * 7 + north;
  if (EAST.has(key)) return;
  EAST.set(key, east);
  recordOrientation(7 - north, top, east);
  recordOrientation(7 - east, north, top);
}
recordOrientation(1, 2, 3);

function faceAfter(die, move) {
  if (die.king) return 1;
  let {top, north} = die;
  let east = EAST.get(top * 7 + north);
  const squares = route(move);
  for (let i = 1; i < squares.length; i++) {
    const from = squares[i - 1], to = squares[i];
    const dx = file(to) - file(from), dy = rank(to) - rank(from);
    for (let step = 0; step < Math.abs(dx || dy); step++) {
      if (dx > 0) [top, east] = [7 - east, top];
      else if (dx < 0) [top, east] = [east, 7 - top];
      else if (dy > 0) [top, north] = [7 - north, top];
      else [top, north] = [north, 7 - top];
    }
  }
  return top;
}

const SEAT_INK = ['#c0e6ff', '#ffd0c7'];
const GOLD = '#ffdf8c';
const CAPTURE = '#ffac92';
const QUIET = '#98e6ce';

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view;
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const seat = view.to_move;
    const won = view.winner != null;
    const over = state.status === 'over' || won || view.draw;
    const active = !over && state.status === 'ongoing' && !state.replay && state.acting_for_player_index === seat;
    const names = state.players.map(player => Array.from(player.name).slice(0, 16).join(''));
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');

    const origins = new Map();
    for (const move of active ? view.options : []) {
      if (!origins.has(move.from)) origins.set(move.from, []);
      origins.get(move.from).push(move);
    }
    const key = state.move_count + ':' + seat;
    let from = active && previous?.key === key && origins.has(previous.from) ? previous.from : null;
    let to = from === null ? null : (previous.to ?? null);
    let makeMove;
    const origin = /^origin_(\d+)$/.exec(event);
    if (origin) {
      const square = Number(origin[1]);
      if (origins.has(square) && (to === null || from === square)) {
        from = from === square ? null : square;
        to = null;
      }
    }
    if (event === 'cancel') from = to = null;

    const dice = new Map(view.pieces.map(die => [die.sq, die]));
    const routes = new Map();
    for (const move of origins.get(from) ?? []) {
      if (!routes.has(move.to)) routes.set(move.to, []);
      routes.get(move.to).push(move);
    }
    const landing = /^land_(\d+)$/.exec(event);
    if (landing && to === null) {
      const square = Number(landing[1]);
      const options = routes.get(square);
      if (options?.length === 1) makeMove = options[0];
      else if (options?.length > 1) to = square;
    } else if (to !== null) {
      const bend = /^bend_(\d+)$/.exec(event);
      if (bend) makeMove = routes.get(to)?.find(move => move.bend === Number(bend[1]));
    }

    const scene = {labels: [], pieces: [], targets: [], paths: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#fbf5e9') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    // Artwork shares cells with the buttons below. Disable the renderer's
    // legacy default tap action so only the announced target handles input.
    const piece = (id, type, square, extra = {}) =>
      scene.pieces.push({id, type, ...waypoint(square), actions: [], ...extra});
    const path = (id, move, color, width) =>
      scene.paths.push({id, points: route(move).map(center), color, width});
    const target = (id, square, aria_label) => {
      scene.targets.push({id, ...waypoint(square), aria_label, color: '#00000000',
        hit_area: {x: -33, y: -30, width: 66, height: 60}});
    };

    const last = view.last_move;
    const status = won ? text('wins', {name: names[view.winner]}) :
      view.draw ? text('draw') :
      over ? text('ended') :
      text('turn_of', {name: names[seat]});
    label('status', status, 15, 7, 32, won || view.draw ? GOLD : SEAT_INK[seat]);
    if (won) {
      const losingKeyExists = view.pieces.some(die => die.king && die.seat !== view.winner);
      const winnerKey = view.pieces.find(die => die.king && die.seat === view.winner);
      label('hint', text(!losingKeyExists ? 'key_captured' :
        winnerKey?.sq === view.key_spaces[view.winner] ? 'key_arrived' : 'blocked'), 15, 46, 25);
    } else if (view.draw) {
      label('hint', text('move_limit'), 15, 46, 25);
    } else if (active) {
      label('hint', text(to !== null ? 'route_choice' : from === null ? 'choose_die' : 'choose_landing'), 15, 46, 25);
    } else if (!over) {
      label('hint', text(state.replay ? 'replay' : state.my_player_index == null ? 'spectating' : 'waiting'), 15, 46, 25);
    }

    for (const side of [1, 0]) {
      const y = side === 1 ? 80 : 590;
      const isTurn = !over && seat === side;
      const isWinner = won && view.winner === side;
      const marker = isTurn || isWinner ? '● ' : '';
      label('seat_' + side, marker + text(side === 1 ? 'north_player' : 'south_player', {name: names[side]}),
        15, y, 22, isWinner ? GOLD : SEAT_INK[side]);
      label('captures_' + side, text('captured', {count: view.captured[side]}), 404, y, 22, SEAT_INK[side]);
    }
    if (last) {
      const args = {from: squareName(last.from), to: squareName(last.to), top: dice.get(last.to)?.top ?? ''};
      label('last_roll', text(last.captured ? 'last_capture' : 'last_roll', args), 15, 622, 23, GOLD);
      if (from === null) path('last_route', last, '#e8c16bb0', 5);
    } else if (!over) {
      label('objective', text('objective'), 15, 622, 23, GOLD);
    }

    for (const square of view.key_spaces) piece('goal_' + square, 'goal', square, {z: -2});
    for (const die of view.pieces) {
      const owner = die.seat === 0 ? 'south' : 'north';
      const aria = text(owner + (die.king ? '_key_on_square' : '_die_on_square'),
        {square: squareName(die.sq), top: die.top});
      const selectable = origins.has(die.sq) && (to === null || from === die.sq);
      if (selectable) {
        piece('origin_ring_' + die.sq, die.sq === from ? 'chosen' : 'available', die.sq, {z: -1});
        target('origin_' + die.sq, die.sq, aria);
      }
      piece('die_' + die.sq, (die.king ? 'key_' : 'die_') + die.seat, die.sq,
        {die_value: die.top, aria_label: aria, selected: die.sq === from});
      if (die.king) scene.pieces.push({id: 'crown_' + die.sq, type: 'crown', board: 'main',
        parent: 'die_' + die.sq, position: {x: 15, y: -15}, actions: [], text: '♛', z: 1});
    }
    if (to === null) {
      for (const [square, options] of routes) {
        const capture = dice.has(square);
        const preview = options.length === 1 ? faceAfter(dice.get(from), options[0]) : '↱';
        piece('preview_' + square, capture ? 'capture' : 'landing', square,
          {text: String(preview), z: 3});
        target('land_' + square, square, text(options.length > 1 ?
          (capture ? 'capture_routes' : 'landing_routes') :
          (capture ? 'capture_face' : 'landing_face'), {square: squareName(square), top: preview}));
      }
    } else {
      const options = routes.get(to);
      if (options) {
        piece('chosen_landing', 'chosen', to, {z: -1});
        for (const [i, move] of options.entries()) {
          const color = i === 0 ? QUIET : GOLD;
          const preview = faceAfter(dice.get(from), move);
          path('route_' + move.bend, move, color, 5);
          piece('preview_' + move.bend, i === 0 ? 'landing' : 'bend_alt', move.bend,
            {text: String(preview), z: 3});
          target('bend_' + move.bend, move.bend,
            text('bend_face', {square: squareName(move.bend), top: preview}));
        }
      }
    }
    if (from !== null) scene.controls.push({id: 'cancel', kind: 'button', label: text('board_cancel')});
    return {scene, local_state: {key, from, to}, ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view) {
    const move = view.last_move;
    if (!move) return [];
    return [{piece_id: 'die_' + move.to, path: route(move).map(waypoint), duration_ms: 600}];
  }
};
