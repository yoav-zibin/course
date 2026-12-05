// WORDS is supplied by the declarative dice package builder.
const FACES = ['נ', 'ג', 'ה', 'ש'];
const EFFECTS = ['nun', 'gimel', 'hei', 'shin'];

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const strings = {...WORDS, ...state.strings};
    const text = (key, values = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token);
    const scene = {pieces: [], labels: [], paths: [], controls: []};
    const cream = '#fff4df', gold = '#ffe095', muted = '#dfd3ec';
    const label = (id, content, x, y, font_size, color = cream) =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const player = index => {
      const name = state.players?.[index]?.name || text('seat_name', {n: index + 1});
      const letters = Array.from(name);
      let width = 0;
      const end = letters.findIndex(letter => (width += /[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}\p{Extended_Pictographic}MW]/u.test(letter) ? 2 : 1) > 15);
      return end === -1 ? name : letters.slice(0, end).join('') + '…';
    };

    if (!view.scores) {
      label('status', text('waiting'), 16, 14, 22);
      return {scene, local_state: {}};
    }

    const turn = state.turn_of_player_indices?.[0];
    const over = view.done || state.status === 'over';
    const canSpin = !over && state.status === 'ongoing' && !state.replay &&
      Number.isInteger(turn) && turn === state.acting_for_player_index
      ? view.actions?.find(action => action.a === 'roll') : null;
    const status = state.replay ? text('replay')
      : view.done ? Number.isInteger(view.winner) ? text('winner', {name: player(view.winner)}) : text('draw')
      : over ? text('match_ended')
      : Number.isInteger(turn) ? text('seat_turn', {name: player(turn)}) : text('waiting');
    label('status', status, 16, 13, 23, over ? gold : cream);

    for (const [index, chips] of view.scores.entries()) {
      const y = 54 + index * 34;
      const color = !over && turn === index ? gold : cream;
      label('player_' + index, player(index), 20, y, 20, color);
      label('chips_' + index, text('chips', {n: chips}), 244, y, 19, color);
    }

    const face = view.roll?.[0];
    const effect = EFFECTS[face - 1];
    const lastSpinner = state.last_move_player_index ?? (view.done ? view.seat : 1 - view.seat);
    const faceLabel = effect ? text(effect) : text('first_spin');
    scene.paths.push(
      {id: 'handle', points: [{x: 60, y: 137}, {x: 60, y: 151}], width: 7, color: gold},
      {id: 'tip', points: [{x: 37, y: 184}, {x: 60, y: 204}, {x: 83, y: 184}], width: 4, color: gold},
    );
    scene.pieces.push({id: 'dreidel', type: 'top', board: 'table', position: {x: 60, y: 167},
      text: FACES[face - 1] || '↻', aria_label: canSpin ? text('spin_dreidel') : faceLabel,
      actions: canSpin ? ['tap'] : []});
    label('spinner', effect ? text('last_spin', {name: player(lastSpinner)}) : faceLabel,
      107, 131, 19, muted);
    if (effect) label('result', faceLabel, 107, 155, 20, gold);
    label('pool', text('pool', {n: view.data.pool}), 107, 184, 20);
    if (face === 2) {
      label('refill', text('refilled'), 18, 224, 17, gold);
    } else {
      label('refill', text('refill_rule'), 18, 224, 17, muted);
    }

    EFFECTS.forEach((key, index) => {
      const x = 19 + (index % 2) * 170;
      const y = 257 + Math.floor(index / 2) * 29;
      label('face_' + key, FACES[index], x, y - 2, 24, gold);
      label('effect_' + key, text(key), x + 23, y, 17);
    });

    if (canSpin) scene.controls.push({id: 'spin', kind: 'button', label: text('spin_dreidel')});
    const event = message.event;
    const makeMove = canSpin && event?.type === 'tap' && (event.id === 'spin' || event.id === 'dreidel');
    return {scene, local_state: {}, ...(makeMove ? {make_move: canSpin} : {})};
  }
};
