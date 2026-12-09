const DIRECTIONS = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
const ARROWS = ['↖','↑','↗','←','→','↙','↓','↘'];
const COLORS = ['#ffcf9d', '#9ae8eb'];
const MARKS = ['●', '◆'];
const UNIT = 80;
const POT = 24;
const point = cell => ({x: (cell % 7 + .5) * UNIT, y: (Math.floor(cell / 7) + .5) * UNIT});
const coordinate = cell => String.fromCharCode(65 + cell % 7) + (7 - Math.floor(cell / 7));
const targetId = cell => 'land_' + cell;
const winkId = (cell, depth) => 'wink_' + cell + '_' + depth;

function destination(move) {
  const [row, column] = DIRECTIONS[move.dir];
  return move.cell + (row * 7 + column) * move.power;
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !view.over && !state.replay &&
      Number.isInteger(turn) && state.acting_for_player_index === turn;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const playerName = seat => state.players?.[seat]?.name || t('seat_name', {number: seat + 1});
    const shorten = (text, limit) => {
      const chars = Array.from(text);
      return chars.length <= limit ? text : chars.slice(0, limit - 1).join('') + '…';
    };
    const name = seat => shorten(playerName(seat), 17);
    const markedName = (seat, text) => MARKS[seat] + ' ' + text;
    const cells = view.cells || [];
    const fromId = cell => winkId(cell, cells[cell].length - 1);
    const sources = new Map();
    for (const move of active ? view.options || [] : []) {
      if (!sources.has(move.cell)) sources.set(move.cell, new Map());
      sources.get(move.cell).set(destination(move), move);
    }

    let selected = previous?.count === state.move_count && previous?.seat === turn &&
      sources.has(previous.selected) ? previous.selected : null;
    const event = active ? message.event : null;
    let move;
    if (event?.type === 'tap') {
      const source = [...sources.keys()].find(cell => event.id === fromId(cell));
      if (event.id === 'clear' || source === selected) selected = null;
      else if (selected === null && source !== undefined) selected = source;
      else if (selected !== null) {
        move = [...sources.get(selected)].find(([cell]) => event.id === targetId(cell))?.[1];
      }
    } else if (event?.type === 'drop') {
      const source = [...sources.keys()].find(cell => event.piece_id === fromId(cell));
      if (source !== undefined && selected === source) {
        move = [...sources.get(source)].find(([cell]) => event.target_id === targetId(cell))?.[1];
      }
    }
    if (move) selected = null;

    const scene = {pieces: [], targets: [], labels: [], controls: [], paths: []};
    const label = (id, text, x, y, font_size, color = '#fff2df') => {
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const piece = (id, type, position, extra = {}) => {
      scene.pieces.push({id, type, board: 'table', position, actions: [], ...extra});
    };

    let status = t('title');
    let hint = t('goal');
    let color;
    if (view.over && Number.isInteger(view.winner)) {
      status = markedName(view.winner, t('wins', {name: name(view.winner)}));
      hint = t(view.potted?.[view.winner] === 4 ? 'all_potted' : 'shot_limit');
      color = COLORS[view.winner];
    } else if (view.draw) {
      status = t('draw');
      hint = t('shot_limit');
    } else if (state.status === 'over') {
      const winnerId = state.outcome?.winner_ids?.[0];
      const winner = winnerId ? state.players?.findIndex(player => player.player_id === winnerId) : -1;
      status = winner >= 0 ? markedName(winner, t('wins', {name: name(winner)})) : t('match_ended');
      hint = '';
      color = COLORS[winner];
    } else if (state.replay) {
      status = t('history');
      hint = '';
    } else if (Number.isInteger(turn)) {
      status = markedName(turn, t('named_turn', {name: name(turn)}));
      hint = active ? t(selected === null ? 'select_wink' : 'select_landing') : t('goal');
      color = COLORS[turn];
    }
    label('status', status, 22, 12, 30, color);
    if (hint) label('hint', hint, 22, 52, 25);

    const last = view.last_shot;
    if (last) {
      const kind = last.to === POT ? 'last_pot' : last.covered ? 'last_cover' : 'last_land';
      label('last_shot', markedName(last.seat, t(kind, {name: shorten(playerName(last.seat), 13), cell: coordinate(last.to)})),
        22, 90, 23, COLORS[last.seat]);
      const first = point(last.from), end = point(last.to);
      const [start, finish] = [first, end].map(p => ({x: p.x + 20, y: p.y + 157}));
      scene.paths.push({id: 'last_path', points: [start, finish], color: COLORS[last.seat] + 'B0', width: 4});
      piece('last_origin', 'origin', first);
    } else if (active) {
      label('goal', t('goal'), 22, 90, 23, '#d6e4dd');
    }
    for (let i = 0; i < 7; i++) {
      label('file_' + i, String.fromCharCode(65 + i), 55 + i * UNIT, 136, 14, '#d6e4dd');
      label('rank_' + i, String(7 - i), 5, 188 + i * UNIT, 14, '#d6e4dd');
    }
    piece('cup', 'cup_rim', point(POT));
    piece('cup_inside', 'cup', point(POT), {aria_label: t('cup')});

    const landings = sources.get(selected);
    const destinations = landings ? [...landings.keys()].map(targetId) : [];
    for (const [cell, stack] of cells.entries()) {
      const position = point(cell);
      const source = selected === null ? sources.has(cell) : cell === selected;
      if (source) piece('source_' + cell, cell === selected ? 'selected' : 'source', position);
      for (let depth = Math.max(0, stack.length - 3); depth < stack.length; depth++) {
        const top = depth === stack.length - 1;
        const offset = (stack.length - depth - 1) * 5;
        const owner = stack[depth] === 'a' ? 0 : 1;
        const selectable = top && source;
        piece(winkId(cell, depth), owner === 0 ? 'first' : 'second',
          {x: position.x + offset, y: position.y + offset}, {
            text: MARKS[owner],
            aria_label: t(selectable ? 'choose_owned' : 'owned_wink',
              {name: playerName(owner), cell: coordinate(cell), count: stack.length}),
            ...(selectable ? {actions: ['tap']} : {}),
            ...(selectable && cell === selected ? {actions: ['tap', 'move'], move_targets: destinations} : {}),
          });
      }
      if (stack.length > 1) {
        piece('height_' + cell, 'badge', {x: position.x + 23, y: position.y + 23}, {text: String(stack.length)});
      }
      const shot = landings?.get(cell);
      if (shot) {
        piece('landing_' + cell, cell === POT ? 'pot_landing' : 'landing', position);
        scene.targets.push({
          id: targetId(cell), board: 'table', position, color: '#00000000',
          aria_label: cell === POT ? t('cup') :
            t('shot_label', {cell: coordinate(cell), arrow: ARROWS[shot.dir], power: shot.power}),
          hit_area: {x: -39, y: -39, width: 78, height: 78},
        });
      }
    }
    if (selected !== null) scene.controls.push({id: 'clear', kind: 'button', label: t('clear_aim')});
    for (const [seat, score] of (view.potted || []).entries()) {
      label('score_' + seat, markedName(seat, t('potted', {name: shorten(playerName(seat), 11), score})),
        22 + 286 * seat, 729, 24, COLORS[seat]);
    }
    if (!view.over && state.status !== 'over' && Number.isInteger(view.plies_left)) {
      label('shots_left', t('shots_left', {count: view.plies_left}), 22, 766, 21, '#d6e4dd');
    }
    return {scene, local_state: {count: state.move_count, seat: turn ?? null, selected},
      ...(move ? {make_move: move} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view.last_shot;
    if (!last || last.to === POT) return [];
    return [{
      piece_id: winkId(last.to, view.cells[last.to].length - 1),
      path: [last.from, last.to].map(cell => ({board: 'table', position: point(cell)})),
      duration_ms: 260,
    }];
  },
};
