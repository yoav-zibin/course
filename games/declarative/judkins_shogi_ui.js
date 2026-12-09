const FILES = 6;
const UNIT = 64;
const LEFT = 24;
const TOP = 144;
const PIECES = ['', 'K', 'G', 'S', 'N', 'B', 'R', 'P', '', '', '', '', '', '+S', '+N', '+B', '+R', '+P'];

const boardPoint = square => ({
  x: (square % FILES + 0.5) * UNIT,
  y: (Math.floor(square / FILES) + 0.5) * UNIT
});
const squareName = square => String.fromCharCode(97 + square % FILES) + (FILES - Math.floor(square / FILES));
const targetId = square => 'to_' + square;
const sourceId = move => move.type === 'drop' ? 'hand_' + move.piece : 'piece_' + move.from;
const lastOnBoard = last => Number.isInteger(last?.to) && last.to >= 0 && last.to < FILES * FILES;

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && view.phase !== 'over' &&
      Number.isInteger(seat) && state.turn_of_player_indices?.includes(seat);
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
    const options = active ? view.choices || [] : [];
    const from = new Map();
    const actions = new Map();
    for (const move of options) {
      if (Number.isInteger(move.to)) {
        const id = sourceId(move);
        if (!from.has(id)) from.set(id, []);
        from.get(id).push(move);
      } else actions.set(move.type, move);
    }

    const prior = active && previous && previous.turn === state.move_count && previous.seat === seat ? previous : null;
    const local = {
      turn: state.move_count, seat,
      source: from.has(prior?.source) ? prior.source : null,
      destination: from.has(prior?.source) ? prior.destination : null,
      resign: actions.has('resign') && prior?.resign === true
    };
    const event = active ? message.event : null;
    const tap = event?.type === 'tap' ? event.id : '';
    let move;
    if (tap === 'clear') {
      local.source = local.destination = null;
      local.resign = false;
    } else if (local.resign) {
      if (tap === 'confirm') move = actions.get('resign');
    } else if (local.destination != null) {
      if (tap === 'promote' || tap === 'keep') {
        move = from.get(local.source)?.find(option => option.to === local.destination && option.promote === (tap === 'promote'));
      }
    } else if (tap === 'resign' && actions.has(tap)) {
      local.source = null;
      local.resign = true;
    } else if (actions.has(tap)) {
      move = actions.get(tap);
    } else if (from.has(tap)) {
      local.source = local.source === tap ? null : tap;
    } else if (event) {
      const source = local.source;
      const dragging = event.type === 'drop' && event.piece_id === source;
      const target = dragging ? event.target_id : tap;
      const candidates = from.get(source)?.filter(option => targetId(option.to) === target) || [];
      if (candidates.length === 1) move = candidates[0];
      if (candidates.length > 1) {
        local.source = source;
        local.destination = candidates[0].to;
      }
    }
    if (move) {
      local.source = local.destination = null;
      local.resign = false;
    }

    const locked = local.resign || local.destination != null || !!move;
    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, text, y, size = 21, x = LEFT, color = '#f7efde') =>
      scene.labels.push({id, text, x, y, font_size: size, color});
    const control = (id, key) => scene.controls.push({id, label: t(key), kind: 'button'});
    const marker = (id, type, position) => scene.pieces.push({id, type, board: 'board_0', position, actions: []});
    const side = index => t(index === 0 ? 'side_black' : 'side_white');
    const turn = state.turn_of_player_indices?.[0] ?? view.active;
    const ended = state.status === 'over' || view.phase === 'over';
    const playerName = (index, limit) => {
      const name = state.players?.[index]?.name?.trim();
      if (!name) return side(index);
      const chars = Array.from(name);
      return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : name;
    };

    const winner = view.phase === 'over' ? view.winner : null;
    if (ended) {
      label('status', winner === -1 ? t('board_draw') :
        winner == null ? t('board_finished') : t('board_wins', {name: playerName(winner, 20)}), 12, 25);
      const reason = view.reason === 'mate' ? (view.checks?.[view.active] ? 'end_mate' : 'end_blocked') :
        {resign: 'end_resign', repetition: 'end_repeat', perpetual: 'end_perpetual', impasse: 'end_impasse'}[view.reason];
      if (reason) label('phase', t(reason), 43);
    } else {
      const status = state.replay ? t('history') :
        Number.isInteger(turn) ? t(view.checks?.[turn] ? 'in_check' : 'side_turn', {side: side(turn)}) : t('board_finished');
      label('status', status, 12, 25, LEFT, view.checks?.[turn] ? '#ffc0ac' : '#f7efde');
      if (view.phase === 'impasse') label('phase', t('impasse_prompt'), 43);
      else if (active && !move) label('phase', t(local.resign ? 'confirm' :
        local.destination != null ? 'choose_promotion' : local.source ? 'choose_square' : 'choose_piece'), 43);
    }

    const last = view.last;
    if (lastOnBoard(last)) {
      const details = {piece: PIECES[last.piece] || '', from: squareName(last.from), to: squareName(last.to)};
      const key = last.from < 0 ? 'last_drop' : last.promote ? 'last_promote' : 'last_move';
      label('last', t(key, details), 71, 18, LEFT, '#e3d4a8');
      if (last.from >= 0) marker('last_from', 'last_square', boardPoint(last.from));
      marker('last_to', 'last_square', boardPoint(last.to));
    }
    if (local.destination != null) marker('promotion_to', 'selected', boardPoint(local.destination));

    const destinations = new Map();
    const addPiece = (id, type, board, position, pieceText, aria_label, owner) => {
      const available = !locked && owner === seat ? from.get(id) || [] : [];
      const selectedMoves = local.source === id ? available : [];
      const move_targets = [...new Set(selectedMoves.map(option => {
        destinations.set(option.to, option.type);
        return targetId(option.to);
      }))];
      scene.pieces.push({id, type, board, position, text: pieceText, aria_label,
        actions: move_targets.length ? ['tap', 'move'] : available.length ? ['tap'] : [], move_targets,
        selected: local.source === id, z: 1});
    };
    for (const [square, value] of (view.board || []).entries()) {
      if (!value) continue;
      const owner = value > 0 ? 0 : 1;
      const id = 'piece_' + square;
      const pos = boardPoint(square);
      const available = !locked && from.has(id);
      if (Math.abs(value) === 1 && view.checks?.[owner]) marker('check_' + square, 'check', pos);
      else if (local.source === id) marker('selected_' + square, 'selected', pos);
      else if (available) marker('legal_' + square, 'legal', pos);
      const name = PIECES[Math.abs(value)];
      addPiece(id, owner === 0 ? 'black_piece' : 'white_piece', 'board_0', pos, name,
        t('piece_at', {side: side(owner), piece: name, square: squareName(square)}), owner);
    }
    for (const owner of [1, 0]) {
      const y = owner === 1 ? 116 : 578;
      const name = state.players?.[owner]?.name ? ' · ' + playerName(owner, 19) : '';
      label('hand_label_' + owner, t('hand_label', {side: side(owner)}) + name, y - 26, 17);
      for (const [index, count] of (view.hands?.[owner] || []).entries()) {
        if (!count) continue;
        const value = index + 2;
        const id = owner === seat ? 'hand_' + value : 'held_' + owner + '_' + value;
        const text = PIECES[value] + (count > 1 ? '×' + count : '');
        const type = local.source === id ? 'hand_selected' : !locked && from.has(id) ? 'hand_legal' : 'hand_piece';
        addPiece(id, type, 'background', {x: 49 + UNIT * index, y: y + 4}, text,
          t('hand_piece', {side: side(owner), piece: PIECES[value], count}), owner);
      }
    }
    for (const [square, type] of destinations) {
      marker('hint_' + square, view.board[square] ? 'capture' : 'hint', boardPoint(square));
      scene.targets.push({id: targetId(square), board: 'board_0', position: boardPoint(square),
        hit_area: {x: -UNIT / 2, y: -UNIT / 2, width: UNIT, height: UNIT},
        color: '#00000000', aria_label: t(type === 'drop' ? 'drop_at' : 'shogi_to', {square: squareName(square)})});
    }
    for (let i = 0; i < FILES; i++) {
      label('file_' + i, String.fromCharCode(97 + i), TOP + FILES * UNIT + 2, 15, LEFT + (i + 0.5) * UNIT - 4);
      label('rank_' + i, String(FILES - i), TOP + (i + 0.5) * UNIT - 8, 15, 7);
    }
    if (!move && local.resign) {
      control('confirm', 'confirm');
      control('clear', 'shogi_clear');
    } else if (!move && local.destination != null) {
      control('promote', 'shogi_promote');
      control('keep', 'shogi_plain');
      control('clear', 'shogi_clear');
    } else if (!move) {
      if (local.source) control('clear', 'shogi_clear');
      for (const id of actions.keys()) control(id, id);
    }
    return {scene, local_state: local, ...(move ? {make_move: move} : {})};
  },

  getLastMoveAnimations(view, scene) {
    const last = view.last;
    if (!lastOnBoard(last) || last.from < 0) return [];
    const piece = scene.pieces.find(item => item.id === 'piece_' + last.to);
    if (!piece) return [];
    return [{piece_id: piece.id, path: [
      {board: 'board_0', position: boardPoint(last.from)},
      {board: 'board_0', position: piece.position}
    ]}];
  }
};
