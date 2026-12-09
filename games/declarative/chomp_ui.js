const COLS = 7;
const ROWS = 5;
const STEP = 64;

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const cells = view.cells || [];
    const replay = Boolean(state.replay);
    const over = state.status === 'over' || view.over;
    const turn = state.turn_of_player_indices?.[0];
    const active = !over && !replay && state.status === 'ongoing' &&
      turn != null && turn === state.acting_for_player_index;
    const legal = new Set(active ? (view.options || []).map(({cell}) => cell) : []);

    const words = {...WORDS, ...state.strings};
    const t = (key, parts = {}) => words[key].replace(/\{(\w+)\}/g, (token, part) => parts[part] ?? token);
    const scene = {pieces: [], labels: []};
    const label = (id, text, y, font_size, color) =>
      scene.labels.push({id, text, x: 16, y, font_size, color});

    let bitten = [];
    if (previous?.cells?.length === cells.length && previous.replay === replay) {
      if (previous.move_count + 1 === state.move_count) {
        bitten = cells.flatMap((cell, index) => previous.cells[index] === 1 && cell === 0 ? [index] : []);
      } else if (previous.move_count === state.move_count &&
          cells.every((cell, index) => cell === previous.cells[index])) {
        bitten = previous.bitten;
      }
    }

    const winner = state.players?.[view.winner]?.name || view.winner_name;
    const turnName = state.players?.[turn]?.name;
    if (over) {
      label('status', winner ? t('board_wins', {name: winner}) :
        t(view.draw ? 'board_draw' : 'board_finished'), 11, 27, '#fff1cf');
    } else if (replay) {
      label('status', t('history'), 11, 27, '#fff1cf');
    } else if (turnName || active) {
      label('status', turnName ? t('turn_name', {name: turnName}) : t('board_turn'), 11, 27, '#fff1cf');
    }
    if (over && cells[0] === 1 && cells.slice(1).every(cell => cell === 0)) {
      label('hint', t('poison_only'), 49, 22, '#f3ddd1');
    } else if (active) {
      label('hint', t('bite_hint'), 49, 22, '#f3ddd1');
    }

    for (let cell = 0; cell < ROWS * COLS; cell++) {
      const column = cell % COLS;
      const row = Math.floor(cell / COLS);
      const position = {x: 48 + column * STEP, y: 112 + row * STEP};
      const square = 'ABCDEFG'[column] + (row + 1);
      const canBite = legal.has(cell);
      scene.pieces.push({id: `recess_${cell}`, type: bitten.includes(cell) ? 'fresh_bite' : 'recess',
        board: 'board', position, actions: []});
      if (cells[cell] !== 1) continue;
      const type = cell === 0 ? 'poison' : canBite ? 'legal' : 'chocolate';
      scene.pieces.push({
        id: `square_${cell}`, board: 'board', type, position,
        text: cell === 0 ? '×' : '',
        aria_label: t(cell === 0 ? 'poison_square' : canBite ? 'bite_square' : 'chocolate_square', {square}),
        actions: canBite ? ['tap'] : []
      });
    }

    label('poison', t('board_poison'), 406, 21, '#ffd3c6');
    if (bitten.length) label('last_bite', t('last_bite', {n: bitten.length}), 435, 21, '#f3ddd1');

    const result = {scene, local_state: {cells, replay, move_count: state.move_count, bitten}};
    if (message.event?.type === 'tap') {
      const match = /^square_(\d+)$/.exec(message.event.id);
      if (match && legal.has(Number(match[1]))) result.make_move = {cell: Number(match[1])};
    }
    return result;
  }
};
