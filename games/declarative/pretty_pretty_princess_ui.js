const CAPS = [1, 2, 1, 1, 1];
const SPIN_FACES = [
  'collection_part_0', 'princess_earring', 'collection_part_2', 'collection_part_3',
  'collection_part_4', 'collection_part_5', 'princess_return', 'princess_sparkle',
];

function shortName(name, limit) {
  const chars = Array.from(name);
  return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : name;
}

const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const words = {...WORDS, ...state.strings};
    const t = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (_, arg) => String(args[arg] ?? ''));
    const names = state.players.map(player => shortName(player.name, 13));
    const ongoing = state.status === 'ongoing' && !view.over;
    const canSpin = ongoing && !state.replay && state.acting_for_player_index === view.seat &&
      view.options.some(option => option.go === true);
    const scene = {labels: [], pieces: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#fff6fa') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text, aria_label) =>
      scene.pieces.push({id, type, board: 'table', position: {x, y}, text, aria_label, actions: []});

    let status = t('princess_turn', {name: names[view.seat]});
    if (view.winner != null) status = t('wins', {name: names[view.winner]});
    else if (view.draw) status = t('draw');
    else if (!ongoing) status = t('princess_ended');
    label('status', status, 16, 12, 25, '#ffe0a6');

    if (view.last_result) {
      const {seat, value} = view.last_result;
      label('last', t('collection_last', {name: names[seat]}), 16, 46, 17, '#e0cbec');
      label('result', t(SPIN_FACES[value]), 16, 69, 22);
    } else {
      label('goal', t('princess_goal'), 16, 47, 19);
      label('penalty', t('princess_penalty'), 16, 73, 17, '#e0cbec');
    }

    view.kits.forEach((kit, seat) => {
      const top = 105 + seat * 78;
      const highlighted = seat === (ongoing ? view.seat : view.winner);
      piece('card_' + seat, highlighted ? 'active_card' : 'card', 192, top + 36);
      label('name_' + seat, shortName(names[seat], kit[5] ? 10 : 13), 22, top + 5, 17);
      label('total_' + seat, view.board[seat] + ' / 6', 311, top + 5, 19, '#ffe0a6');
      if (kit[5]) label('blocked_' + seat, t('collection_part_5'), 194, top + 7, 15, '#ffc0cb');
      CAPS.forEach((cap, part) => {
        const quantity = kit[part];
        const x = 23 + 69 * part;
        const name = t('collection_part_' + part);
        const count = quantity + '/' + cap;
        const type = quantity === cap ? 'filled' : quantity ? 'partial' : 'blank';
        label('part_name_' + seat + '_' + part, name, x, top + 27, 13);
        piece('part_' + seat + '_' + part, type, x + 15, top + 56, count, name + ' ' + count);
      });
    });

    if (canSpin) scene.controls.push({id: 'go', kind: 'button', label: t('go_word')});
    return {scene, ...(canSpin && event?.type === 'tap' && event.id === 'go'
      ? {make_move: {go: true}} : {})};
  },
};
