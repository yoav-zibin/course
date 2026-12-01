const DIRECTIONS = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
const ARROWS = ['↖','↑','↗','←','→','↙','↓','↘'];
const UNIT = 77;

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && state.turn_of_player_indices?.includes(seat);
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const options = active ? view.options || [] : [];
    const key = state.move_count + ':' + seat;
    const local = {key, from: active && previous?.key === key ? previous.from : null};
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    if (event === 'clear') local.from = null;
    const select = /^from_(\d+)$/.exec(event)?.[1];
    if (select !== undefined && options.some(move => move.cell === Number(select))) local.from = Number(select);
    const shots = new Map(options.filter(move => move.cell === local.from).map(move => {
      const [r, c] = DIRECTIONS[move.dir];
      return [move.cell + (r * 7 + c) * move.power, move];
    }));
    const scene = {pieces: [], targets: [], labels: [], controls: []};
    const label = (id, value, x, y, font_size, color = '#f9ebd4') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const point = i => ({x: (i % 7 + .5) * UNIT, y: (Math.floor(i / 7) + .5) * UNIT});
    const piece = (id, type, position, text) => scene.pieces.push({id, type, board: 'table', position,
      ...(text === undefined ? {} : {text})});
    const turn = state.players?.[state.turn_of_player_indices?.[0]]?.name;
    const winner = state.players?.[view.winner]?.name;
    label('title', t('title'), 24, 14, 31);
    if (state.status === 'over') label('status', winner ? t('wins', {name: winner}) : t('draw'), 24, 56, 22);
    else if (active) label('status', t(local.from === null ? 'select_wink' : 'select_landing'), 24, 56, 22);
    else if (turn) label('status', t('waiting_for', {name: turn}), 24, 56, 22);
    piece('cup', 'cup', point(24), '✦');
    let makeMove;
    for (const [i, stack] of (view.cells || []).entries()) {
      const position = point(i);
      const move = shots.get(i);
      const source = local.from === null && options.some(move => move.cell === i);
      if (source || i === local.from) piece('select_' + i, 'selected', position);
      if (stack) {
        for (const [j, color] of Array.from(stack).entries()) {
          const visible = j >= stack.length - 3;
          const offset = (stack.length - j - 1) * 4;
          if (visible) piece('wink_' + i + '_' + j, color === 'a' ? 'first' : 'second',
            {x: position.x + offset, y: position.y + offset}, j === stack.length - 1 && stack.length > 1 ? String(stack.length) : undefined);
        }
      }
      if (move) piece('target_hint_' + i, 'landing', position);
      if (source || move) {
        const id = (move ? 'land_' : 'from_') + i;
        const coordinate = String.fromCharCode(65 + i % 7) + (7 - Math.floor(i / 7));
        const aria_label = move ? t('shot_label', {cell: coordinate, arrow: ARROWS[move.dir], power: move.power}) :
          t('cell_wink', {cell: coordinate});
        scene.targets.push({id, board: 'table', position, color: '#00000000', aria_label,
          hit_area: {x: 0, y: 0, width: UNIT - 1, height: UNIT - 1}});
        if (event === id && move) makeMove = move;
      }
    }
    if (local.from !== null) scene.controls.push({id: 'clear', kind: 'button', label: t('clear_aim')});
    for (const [i, score] of (view.potted || []).entries()) label('potted_' + i,
      t('potted', {name: state.players?.[i]?.name, score}), 25 + 284 * i, 670, 19, i ? '#a9e2d5' : '#f7d9a5');
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
