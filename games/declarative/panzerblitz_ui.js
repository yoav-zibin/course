// The rules expose a public grid and the acting seat's authorized moves.
const BOARD = 'table';
const SIDES = ['A', 'B'];
const COLORS = ['#9cdbfc', '#ffbd91'];
const STEP = 88;
const coord = index => `${'ABCD'[index % 4]}${4 - Math.floor(index / 4)}`;
const position = index => ({x: 88 + (index % 4) * STEP, y: 192 + Math.floor(index / 4) * STEP});
const destinationId = index => 'to_' + index;
const unitId = item => 'unit_' + item.t;
const grid = view => view.panels?.find(panel => panel.id === 'board')?.items || [];
const occupied = item => item?.c === 1 || item?.c === 2;

const gameUI = {
  getLastMoveAnimations(view, scene) {
    const last = view.last;
    if (!last || last.pass || last.result === 'both' || last.result === 'held') return [];
    const unit = grid(view)[last.to];
    if (!occupied(unit) || unit.t[0] !== SIDES[last.seat]) return [];
    const piece_id = unitId(unit);
    if (!scene.pieces.some(piece => piece.id === piece_id)) return [];
    return [{piece_id, path: [last.from, last.to].map(index => ({board: BOARD, position: position(index)}))}];
  },

  reduce(message, previous) {
    const state = message.state_changed || message;
    const event = message.event;
    const view = state.view || {};
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, field) => values[field]);
    const name = seat => {
      const full = state.players?.[seat]?.name || SIDES[seat];
      const letters = Array.from(full);
      return letters.length > 14 ? letters.slice(0, 13).join('') + '…' : full;
    };
    const cells = grid(view);
    const active = state.status === 'ongoing' && !state.replay && !view.over &&
      Number.isInteger(view.cur) && state.acting_for_player_index === view.cur &&
      state.turn_of_player_indices?.includes(view.cur);
    const moves = new Map();
    let pass;
    for (const {move} of active ? view.legal || [] : []) {
      if (move.pass) {
        pass = move;
      } else {
        const id = unitId(cells[move.from]);
        if (!moves.has(id)) moves.set(id, []);
        moves.get(id).push(move);
      }
    }
    const key = `${state.match_id ?? ''}:${state.move_count ?? 0}:${view.cur}`;
    let selected = event && previous?.key === key && moves.has(previous.selected) ? previous.selected : null;
    let accepted;
    if (event?.type === 'drop') {
      accepted = moves.get(event.piece_id)?.find(move => destinationId(move.to) === event.target_id);
    } else if (event?.type === 'tap') {
      if (event.id === 'pass') accepted = pass;
      else if (moves.has(event.id)) selected = selected === event.id ? null : event.id;
      else accepted = moves.get(selected)?.find(move => destinationId(move.to) === event.id);
    }
    if (accepted) selected = null;

    const scene = {pieces: [], targets: [], labels: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#eef5f4') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, at, extra = {}) =>
      scene.pieces.push({id, board: BOARD, type, position: position(at), actions: [], ...extra});
    const over = view.over || state.status === 'over';
    const winners = view.winners || [];
    const seat = view.cur;
    const last = view.last;
    let status = t('waiting_platform');
    if (state.replay && !over) status = t('replay', state.replay);
    else if (over) status = winners.length === 1 ? t('over_wins', {name: name(winners[0])}) :
      t(winners.length === 2 ? 'over_draw' : 'over_none');
    else if (Number.isInteger(seat)) status = active ? t('your_turn') : t('waiting_for', {names: name(seat)});

    label('status', status, 28, 13, 27, COLORS[seat] || '#f4dd9e');
    SIDES.forEach((side, index) => {
      const y = 54 + index * 31;
      label('side_' + index, t('army_strength', {side, name: name(index), score: view.scores?.[index] ?? '–'}),
        28, y, 24, COLORS[index]);
      if (!over && index === seat) label('turn_marker', '▶', 7, y + 4, 15, COLORS[index]);
    });
    const hint = over ? (view.scores?.includes(0) ? 'end_elimination' : 'end_limit') :
      state.replay ? null : active ? (pass ? 'no_step' : selected ? 'select_destination' : 'select_unit') : null;
    if (hint) label('hint', t(hint), 28, 113, 21, '#f4dd9e');

    for (let i = 0; i < 4; i++) {
      label('column_' + i, 'ABCD'[i], position(i).x - 6, 139, 16, '#b6cccb');
      label('row_' + i, String(4 - i), 18, position(i * 4).y - 9, 17, '#b6cccb');
    }
    cells.forEach((cell, index) => {
      const recent = index === last?.from || index === last?.to;
      const light = (Math.floor(index / 4) + index % 4) % 2 === 0;
      piece('square_' + index, recent ? 'recent' : light ? 'light' : 'dark', index);
      if (!occupied(cell)) return;
      const id = unitId(cell);
      const available = moves.get(id);
      const side = cell.c === 2 ? 0 : 1;
      piece(id, side === 0 ? 'army_a' : 'army_b', index, {
        text: cell.t,
        selected: selected === id,
        aria_label: t(available ? 'movable_unit' : 'unit', {unit: cell.t, square: coord(index)}),
        ...(available ? {actions: ['tap', 'move'], move_targets: available.map(move => destinationId(move.to))} : {}),
      });
    });

    const destinations = new Set([...moves.values()].flatMap(options => options.map(move => move.to)));
    for (const index of destinations) {
      const cell = cells[index];
      const attack = occupied(cell);
      scene.targets.push({id: destinationId(index), board: BOARD, position: position(index),
        color: attack ? '#9d503c' : '#487955',
        aria_label: t(attack ? 'attack_destination' : 'empty_destination', {square: coord(index), unit: cell.t}),
        hit_area: {x: -40, y: -40, width: 80, height: 80}});
    }
    if (pass) scene.controls.push({id: 'pass', kind: 'button', label: t('pass')});

    if (last) {
      const feedback = last.pass ? 'last_pass' : ({moved: 'last_move', won: 'last_win',
        both: 'last_both', held: 'last_held'})[last.result] || 'last_move';
      label('feedback', t(feedback, last.pass ? {side: SIDES[last.seat]} :
        {side: SIDES[last.seat], from: coord(last.from), to: coord(last.to)}), 28, 506, 20, '#d5e9e6');
    }
    if (state.replay && over) {
      label('replay', t('replay', state.replay), 28, 536, 18, '#b6cbca');
    } else if (view.status?.p?.count != null) {
      label('actions_left', t('actions_left', {count: view.status.p.count}), 28, 536, 18, '#b6cbca');
    }

    return {scene, local_state: {key, selected}, ...(accepted ? {make_move: accepted} : {})};
  },
};
