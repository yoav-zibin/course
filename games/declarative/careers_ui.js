const TRACK = [
  ...Array.from({length: 6}, (_, i) => ({x: 40 + i * 80, y: 208})),
  ...Array.from({length: 5}, (_, i) => ({x: 440, y: 208 + (i + 1) * 68})),
  ...Array.from({length: 5}, (_, i) => ({x: 360 - i * 80, y: 548})),
  ...Array.from({length: 4}, (_, i) => ({x: 40, y: 480 - i * 68})),
];
const ICONS = ['★', '♥', '$'];
const REWARD_NAMES = ['fame', 'hearts', 'money', 'mixed'];
const REWARD_TEXT = ['+3 ★', '+3 ♥', '+3 $', '★ ♥ $'];
const WEIGHTS = [[6, 2, 2], [2, 6, 2], [2, 2, 6], [4, 3, 3]];
const PALETTE = ['#ffdc91', '#abe1ff', '#dfc8fa', '#ffbfb2'];

function pawnPosition(space, seat) {
  return {x: TRACK[space].x - 27 + seat * 18, y: TRACK[space].y + 25};
}

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const names = state.players.map(player => Array.from(player.name).slice(0, 12).join(''));
    const over = view.over || state.status === 'over';
    const active = !over && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === view.seat;
    const roll = active ? view.options.find(move => move.go) : null;
    const scene = {labels: [], pieces: [], controls: [], paths: []};
    const label = (id, text, x, y, font_size, color = '#f7f1e7') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, position, text, extra = {}) =>
      scene.pieces.push({id, type, position, text, board: 'main', actions: [], ...extra});

    let status = t('waiting_for', {name: names[view.seat]});
    if (over) status = view.winner == null ? t('draw') : t('wins', {name: names[view.winner]});
    else if (state.replay) status = t('turn_for', {name: names[view.seat]});
    else if (roll) status = t('your_turn', {name: names[view.seat]});
    label('status', status, 16, 12, 25);
    const atLimit = over && view.plies_left === 0 && Math.max(...view.scores) < 240;
    label('goal', t(atLimit ? 'turn_limit' : 'goal'), 16, 43, 19, '#cfdfd8');

    names.forEach((name, seat) => {
      const x = 17 + (seat % 2) * 234;
      const y = 77 + Math.floor(seat / 2) * 53;
      const current = over ? view.winner === seat : view.seat === seat;
      piece('seat_' + seat, 'pawn_' + seat, {x: x + 9, y: y + 13}, String(seat + 1));
      label('name_' + seat, Array.from(name).slice(0, 9).join(''), x + 25, y, 21, PALETTE[seat]);
      label('score_' + seat, String(view.scores[seat]), x + 177, y, 22, current ? '#ffffff' : '#cfdfd8');
      label('weights_' + seat, WEIGHTS[seat].map((weight, i) => ICONS[i] + view.st[seat][i] + '×' + weight).join('   '),
        x + 25, y + 24, 17, '#cfdfd8');
    });

    scene.paths.push({id: 'loop', points: [...TRACK, TRACK[0]], color: '#809f96', width: 4});
    const last = view.last_move;
    for (const [space, position] of TRACK.entries()) {
      const reward = space % 4;
      if (last && space === view.pos[last.seat]) {
        piece('landing', 'landing', position, '');
      }
      piece('space_' + space, REWARD_NAMES[reward], position, REWARD_TEXT[reward],
        {aria_label: t(REWARD_NAMES[reward])});
    }
    view.pos.forEach((space, seat) => {
      piece('pawn_' + seat, 'pawn_' + seat, pawnPosition(space, seat), String(seat + 1),
        {aria_label: t('position', {name: names[seat], n: space + 1})});
    });

    if (last) {
      piece('die', 'die', {x: 119, y: 313}, '',
        {die_value: last.die, aria_label: t('die_result', {n: last.die}), animation: {kind: 'roll', key: 'roll_' + view.plies_left}});
      label('last_roll', t('rolled', {name: names[last.seat]}), 151, 287, 21, PALETTE[last.seat]);
      label('last_reward', t('points_earned', {n: last.points}), 151, 316, 21);
    } else {
      label('start', t('start'), 105, 300, 22);
    }
    label('fame', t('fame'), 105, 363, 20);
    label('hearts', t('hearts'), 105, 392, 20);
    label('money', t('money'), 105, 421, 20);
    label('mixed', t('mixed'), 105, 450, 20);

    if (roll) scene.controls.push({id: 'roll', kind: 'button', label: t('go_word')});
    const event = message.event;
    return {scene, ...(roll && event?.type === 'tap' && event.id === 'roll' ? {make_move: roll} : {})};
  },

  getLastMoveAnimations(view) {
    const last = view.last_move;
    if (!last) return [];
    return [{
      piece_id: 'pawn_' + last.seat,
      duration_ms: 100 * last.die,
      path: Array.from({length: last.die + 1}, (_, step) => ({
        board: 'main',
        position: pawnPosition((last.from + step) % TRACK.length, last.seat),
      })),
    }];
  },
};
