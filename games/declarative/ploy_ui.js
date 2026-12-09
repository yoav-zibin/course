const UNIT = 61;
const BOARD_X = 25;
const BOARD_Y = 78;
const DIRECTIONS = {
  C: [[0, 2, 4, 6]], L: [[0, 1, 7], [0, 2, 6], [1, 4, 7]],
  P: [[0, 1], [1, 7], [0, 4]], S: [[0]],
};
const PIECES = {C: 'piece_commander', L: 'piece_lance', P: 'piece_probe', S: 'piece_shield'};
const RANGE = {C: 1, L: 3, P: 2, S: 1};

function position(square) {
  return {x: (square % 9 + .5) * UNIT, y: (8.5 - Math.floor(square / 9)) * UNIT};
}

function coordinate(square) {
  return String.fromCharCode(97 + square % 9) + (Math.floor(square / 9) + 1);
}

function degrees(steps) {
  return (steps <= 4 ? steps : steps - 8) * 45;
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const board = view.board || [];
    const turn = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const over = state.status === 'over' || view.draw || view.winner != null;
    const active = !over && state.status === 'ongoing' && !state.replay && turn != null && seat === turn;
    const moves = active ? view.options || [] : [];
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const owner = index => text(index === 0 ? 'owner_green' : 'owner_red');
    const playerName = index => {
      const name = Array.from(state.players?.[index]?.name || '');
      return name.length > 24 ? name.slice(0, 23).join('') + '…' : name.join('') || owner(index);
    };
    const pieceName = piece => text(PIECES[piece.k]);
    const sources = new Set(moves.map(move => move.from ?? move.rotate));
    const retained = previous?.count === state.move_count && previous?.seat === seat && sources.has(previous.from);
    const local = {count: state.move_count, seat, from: retained ? previous.from : null,
      to: retained ? previous.to : null, steps: retained ? previous.steps : 0};
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const target = /^(from|to)_0_(\d+)$/.exec(event);
    let makeMove;

    if (target?.[1] === 'from' && sources.has(Number(target[2]))) {
      local.from = local.from === Number(target[2]) ? null : Number(target[2]);
      local.to = null;
      local.steps = 0;
    } else if (event === 'reset') {
      if (local.to == null) local.from = null;
      local.to = null;
      local.steps = 0;
    }

    const selected = board[local.from];
    const slides = moves.filter(move => move.from === local.from);
    const destinations = new Set(slides.map(move => move.to));
    if (target?.[1] === 'to' && destinations.has(Number(target[2])) && local.to == null && !local.steps) {
      const to = Number(target[2]);
      if (selected.k === 'S') {
        local.to = to;
        local.steps = 0;
      } else {
        makeMove = slides.find(move => move.to === to);
      }
    }
    const rotations = local.to == null
      ? moves.filter(move => move.rotate === local.from)
      : slides.filter(move => move.to === local.to);
    const stepsFor = move => move.steps ?? move.rot ?? 0;
    const choices = new Set([0, ...rotations.map(stepsFor)]);
    if (choices.size > 1 && (event === 'rotate_left' || event === 'rotate_right')) {
      const step = event === 'rotate_left' ? 7 : 1;
      do {
        local.steps = (local.steps + step) % 8;
      } while (!choices.has(local.steps));
    }
    const confirmation = rotations.find(move => stepsFor(move) === local.steps);
    if (event === 'confirm' && confirmation) makeMove = confirmation;

    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, value, x, y, font_size = 22, color = '#f5eddc') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const mark = (id, type, square, extra = {}) =>
      scene.pieces.push({id, type, board: 'board_0', position: position(square), ...extra});
    const control = (id, value) => scene.controls.push({id, label: value, kind: 'button'});
    const last = view.last;
    let headline = text('waiting');
    if (over) {
      headline = view.winner != null ? text('board_wins', {name: playerName(view.winner)})
        : text(view.draw ? 'board_draw' : 'board_finished');
    } else if (turn != null) {
      headline = text('turn_of', {name: playerName(turn)}) + ' · ' + owner(turn);
    }
    const turnColor = (over ? view.winner : turn) === 0 ? '#a1dfc4'
      : (over ? view.winner : turn) === 1 ? '#ffb8ad' : '#f5eddc';
    label('status', headline, BOARD_X, 15, 27, turnColor);

    if (last) {
      mark('last_from', 'last', last.from);
      if (last.to !== last.from) mark('last_to', 'last', last.to);
      const route = last.from === last.to ? coordinate(last.from)
        : coordinate(last.from) + ' → ' + coordinate(last.to);
      const detail = last.captured ? ' · ' + text('captured_piece', {piece: text(PIECES[last.captured])}) : '';
      const rotation = last.steps ? ' · ' + text('ploy_turn', {degrees: degrees(last.steps)}) : '';
      label('last_move', route + detail + rotation, BOARD_X, 47, 21);
    }

    for (let i = 0; i < 9; i++) {
      label('file_' + i, String.fromCharCode(97 + i), BOARD_X + (i + .5) * UNIT - 5, 630, 17);
      label('rank_' + i, String(9 - i), 8, BOARD_Y + (i + .5) * UNIT - 9, 17);
    }

    for (const [square, original] of board.entries()) {
      const pending = local.to === square;
      const piece = pending ? selected : local.to != null && local.from === square ? null : original;
      const destination = local.to == null && !local.steps && destinations.has(square);
      const source = sources.has(square);
      if (piece) {
        const steps = pending || local.from === square ? local.steps : 0;
        const color = piece.o === 0 ? 'green' : 'red';
        const type = piece.k === 'C' ? color + '_commander' : color;
        mark('disc_' + square, type, square, {text: piece.k});
        const center = position(square);
        for (const base of DIRECTIONS[piece.k][piece.v]) {
          const facing = (base + piece.f + steps) % 8;
          const angle = facing * Math.PI / 4;
          scene.pieces.push({id: 'ray_' + square + '_' + base, type: 'ray', board: 'board_0',
            position: {x: center.x + 15 * Math.sin(angle), y: center.y - 15 * Math.cos(angle)},
            rotation: facing * 45});
        }
      }
      if (pending || local.from === square) mark('selection_' + square, 'selected', square);
      if (destination) mark('destination_' + square, original ? 'capture' : 'hint', square);
      if ((!destination && !source) || pending) continue;
      const id = (destination ? 'to' : 'from') + '_0_' + square;
      const args = {square: coordinate(square)};
      const ariaLabel = destination
        ? (original ? text('capture_at', {...args, piece: pieceName(original)}) : text('chess_destination', args))
        : text('square_piece', {...args, owner: owner(original.o), piece: pieceName(original)});
      scene.targets.push({id, board: 'board_0', position: position(square), color: '#00000000',
        hit_area: {x: -(UNIT - 1) / 2, y: -(UNIT - 1) / 2, width: UNIT - 1, height: UNIT - 1}, aria_label: ariaLabel});
    }

    if (over) {
      if (view.draw) label('outcome_reason', text('move_limit'), BOARD_X, 661);
      else if (view.winner != null && board.length) {
        const commander = board.some(piece => piece?.o === 1 - view.winner && piece.k === 'C');
        label('outcome_reason', text(commander ? 'commander_alone' : 'commander_captured'), BOARD_X, 661);
      }
    } else if (active) {
      if (!selected) {
        label('guide', text('select_hint'), BOARD_X, 661);
      } else {
        label('selection', coordinate(local.from) + ' · ' +
          text('piece_range', {piece: pieceName(selected), count: RANGE[selected.k]}), BOARD_X, 655);
        label('guide', text(local.to != null ? 'shield_preview' : destinations.size && !local.steps ? 'choose_action' : 'rotation_only'),
          BOARD_X, 683, 20);
        if (choices.size > 1) {
          control('rotate_left', text('rotate_left'));
          control('rotate_right', text('rotate_right'));
        }
        if (confirmation) {
          control('confirm', local.steps ? text(local.to == null ? 'ploy_turn' : 'ploy_move_turn',
            {degrees: degrees(local.steps)}) : text(board[local.to] ? 'capture_piece' : 'chess_play'));
        }
        control('reset', text(local.to == null ? 'chess_reset' : 'back_to_piece'));
      }
    }
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  },
};
