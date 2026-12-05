const FILES = 'abcd';
const LEFT = 28;
const TOP = 140;
const UNIT = 80;
const FACES = ['', 'K', 'S', 'G', 'B', 'P', 'L', 'R', '+P', 'N'];
const REVERSE = {2: 6, 3: 7, 4: 8, 5: 9};
const squareName = point => FILES[point % 4] + (5 - Math.floor(point / 4));
const position = point => ({
  x: (point % 4 + 0.5) * UNIT,
  y: (Math.floor(point / 4) + 0.5) * UNIT
});
const sourceId = move => move.from === -1 ? 'drop_' + move.piece : 'from_0_' + move.from;
const destinationId = point => 'to_0_' + point;

const gameUI = {
  reduce(message, previous) {
    const frame = message.state_changed || message;
    const view = frame.view || frame.state || {};
    const turn = frame.turn_of_player_indices?.[0];
    const seat = frame.acting_for_player_index;
    const active = frame.status === 'ongoing' && !frame.replay && Number.isInteger(seat) && seat === turn;
    const strings = {...WORDS, ...frame.strings};
    const text = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, field) => values[field]);
    const playerName = owner => {
      const name = frame.players?.[owner]?.name?.trim();
      if (!name) return text(owner === 0 ? 'bottom_player' : 'top_player');
      const letters = Array.from(name);
      return letters.length > 17 ? letters.slice(0, 16).join('') + '…' : name;
    };

    const movesBySource = new Map();
    for (const move of active ? view.legal || [] : []) {
      const id = sourceId(move);
      if (!movesBySource.has(id)) movesBySource.set(id, []);
      movesBySource.get(id).push(move);
    }
    const canKeep = previous?.turn === frame.move_count && previous?.seat === seat;
    let selected = canKeep && movesBySource.has(previous?.selected) ? previous.selected : null;
    const event = active ? message.event : null;
    const tap = event?.type === 'tap' ? event.id : '';
    let makeMove;
    if (movesBySource.has(tap)) {
      selected = selected === tap ? null : tap;
    } else if (tap === 'clear') {
      selected = null;
    } else {
      const source = event?.type === 'drop' ? event.piece_id : selected;
      const destination = event?.type === 'drop' ? event.target_id : tap;
      makeMove = movesBySource.get(source)?.find(move => destinationId(move.to) === destination);
    }
    const selectedMoves = movesBySource.get(selected) || [];
    const destinations = new Set(selectedMoves.map(move => move.to));

    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, value, y, size, color = '#f7efdc', x = LEFT) =>
      scene.labels.push({id, text: value, x, y, font_size: size, color});
    const marker = (id, type, board, position) =>
      scene.pieces.push({id, type, board, position, actions: []});
    const addPiece = (id, type, board, position, face, aria_label) => {
      const available = movesBySource.get(id);
      const move_targets = id === selected ? selectedMoves.map(move => destinationId(move.to)) : [];
      scene.pieces.push({id, type, board, position, text: face, aria_label, z: 1,
        actions: move_targets.length ? ['tap', 'move'] : available ? ['tap'] : [],
        move_targets, selected: id === selected});
    };

    if (frame.status === 'over') {
      const winner = view.winners?.[0];
      const key = Number.isInteger(winner) ? 'board_wins' : view.finished ? 'board_draw' : 'board_finished';
      label('status', text(key, {name: playerName(winner)}), 12, 25);
      if (Number.isInteger(winner)) {
        label('phase', text(view.check ? 'checkmate' : 'no_moves'), 44, 19);
      }
    } else {
      if (frame.replay) label('status', text('replay'), 12, 25);
      else if (Number.isInteger(turn)) label('status', text('turn_name', {name: playerName(turn)}), 12, 25);
      if (view.check) label('phase', text('in_check'), 44, 19, '#ffd2bd');
      else if (active) label('phase', text(selected ? 'choose_destination' : 'choose_piece'), 44, 19);
    }

    const last = view.last;
    if (last) {
      if (last.from >= 0) marker('last_from', 'last_square', 'board_0', position(last.from));
      marker('last_to', 'last_square', 'board_0', position(last.to));
      const key = last.from < 0 ? 'last_drop' : last.flipped ? 'last_flip' : 'last_move';
      label('last', text(key, {
        from: squareName(last.from), to: squareName(last.to), face: FACES[Math.abs(view.board[last.to])]
      }), 632, 17, '#ffdd99');
    }

    for (const [point, value] of (view.board || []).entries()) {
      const pos = position(point);
      const id = 'from_0_' + point;
      if (id === selected) marker('selected_' + point, 'selected', 'board_0', pos);
      else if (Math.abs(value) === 1 && view.check && (value > 0 ? 0 : 1) === view.seat) {
        marker('check_' + point, 'check', 'board_0', pos);
      } else if (movesBySource.has(id)) marker('legal_' + point, 'legal', 'board_0', pos);

      if (destinations.has(point)) {
        marker('hint_' + point, value ? 'capture' : 'hint', 'board_0', pos);
        scene.targets.push({id: destinationId(point), board: 'board_0', position: pos,
          hit_area: {x: -40, y: -40, width: 80, height: 80}, color: '#00000000',
          aria_label: text(value ? 'capture_at' : 'move_at', {square: squareName(point)})});
      }
      if (value) {
        const face = FACES[Math.abs(value)];
        const owner = value > 0 ? 0 : 1;
        addPiece(id, owner === 0 ? 'bottom' : 'top', 'board_0', pos, (owner === 0 ? '↑ ' : '↓ ') + face,
          text('piece_at', {name: playerName(owner), piece: face, square: squareName(point)}));
      }
    }
    for (let file = 0; file < 4; file++) label('file_' + file, FILES[file], 542, 15, '#f7efdc', LEFT + file * UNIT + 36);
    for (let rank = 0; rank < 5; rank++) label('rank_' + rank, String(5 - rank), TOP + rank * UNIT + 32, 15, '#f7efdc', 11);

    for (const owner of [1, 0]) {
      const y = owner === 1 ? 112 : 606;
      const hand = view.hands?.[owner] || [];
      label('reserve_' + owner,
        text(hand.length ? 'reserve' : 'reserve_empty', {name: playerName(owner)}), y - 44, 17);
      const counts = new Map();
      for (const value of hand) counts.set(value, (counts.get(value) || 0) + 1);
      const groups = [...counts.entries()].sort(([a], [b]) => a - b);
      groups.forEach(([value, count], index) => {
        const x = LEFT + 40 + index * 80;
        marker('pair_' + owner + '_' + value, 'pair', 'background', {x, y});
        [value, REVERSE[value]].forEach((face, side) => {
          const id = owner === seat ? 'drop_' + face : 'held_' + owner + '_' + face;
          const type = id === selected ? 'hand_selected' : movesBySource.has(id) ? 'hand_legal' : 'hand';
          addPiece(id, type, 'background', {x: x + (side ? 18 : -18), y},
            FACES[face] + (count > 1 ? '×' + count : ''), text('drop_face', {piece: FACES[face]}));
        });
      });
    }
    if (selected) scene.controls.push({id: 'clear', label: text('shogi_clear'), kind: 'button'});
    return {scene, local_state: {turn: frame.move_count, seat, selected}, ...(makeMove ? {make_move: makeMove} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view.last;
    if (!last || last.from < 0) return [];
    return [{piece_id: 'from_0_' + last.to, path: [last.from, last.to].map(point =>
      ({board: 'board_0', position: position(point)}))}];
  }
};
