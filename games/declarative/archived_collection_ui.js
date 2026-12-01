const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const words = {...WORDS, ...state.strings};
    const t = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (_, arg) => String(args[arg] ?? ''));
    const names = state.players.map(player => Array.from(player.name).slice(0, 15).join(''));
    const over = state.status === 'over' || view.over;
    const active = !over && state.status === 'ongoing' && !state.replay && state.acting_for_player_index === view.seat;
    const scene = {labels: [], pieces: [], controls: []};
    const label = (id, text, x, y, font_size = 18, color = '#fff6e2') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text, aria_label) =>
      scene.pieces.push({id, type, board: 'table', position: {x, y}, text, aria_label, actions: []});
    label('title', t('title'), 23, 18, 30);
    const status = over ? view.winner == null ? t('draw') : t('wins', {name: names[view.winner]}) :
      active ? t('your_move') : t('waiting_for', {name: names[view.seat]});
    label('status', status, 23, 58, 19, '#b9e4d7');
    if (view.last_result) {
      const {seat, value} = view.last_result;
      const face = BOARD.kind === 'cherries' ? value === -99 ? '↺' : value > 0 ? '+' + value : String(value) :
        BOARD.kind === 'cootie' ? String(value) : ['◇', '◈', '◯', '◎', '♛', '●', '↺', '✦'][value];
      piece('roll', 'rolled', 41, 115, face);
      label('last', t('collection_last', {name: names[seat]}), 70, 104, 16, '#edd2a8');
    }
    view.board.forEach((count, seat) => {
      const x = 24 + (seat % 2) * 296;
      const top = 153 + Math.floor(seat / 2) * 210;
      piece('card_' + seat, 'panel', x + 136, top + 100);
      label('name_' + seat, names[seat], x + 17, top + 17, 21, seat === view.seat && !over ? '#f6d78b' : '#fff6e2');
      if (!view.kits) {
        for (let slot = 0; slot < 10; slot++) {
          piece('cherry_' + seat + '_' + slot, slot < count ? 'filled' : 'blank',
            x + 36 + (slot % 5) * 49, top + 75 + Math.floor(slot / 5) * 48, slot < count ? '●' : '·');
        }
        label('score_' + seat, count + ' / 10', x + 18, top + 157, 20);
        return;
      }
      view.kits[seat].forEach((quantity, part) => {
        const col = part % 3;
        const row = Math.floor(part / 3);
        const posX = x + 47 + 88 * col;
        const posY = top + 66 + 68 * row;
        const cap = BOARD.caps[part];
        const text = t('collection_part_' + part);
        const penalty = BOARD.kind === 'princess' && part === 5;
        const type = penalty && quantity ? 'blocked' : !quantity ? 'blank' : quantity >= cap ? 'filled' : 'partial';
        const number = penalty ? quantity ? '×' : '—' : quantity + '/' + cap;
        piece('part_' + seat + '_' + part, type, posX, posY, number, text + ' ' + number);
        label('part_name_' + seat + '_' + part, text, posX - 35, posY + 22, 13);
      });
    });
    const move = active && view.options.some(option => option.go === true) ? {go: true} : null;
    if (move) scene.controls.push({id: 'go', kind: 'button', label: t('go_word')});
    return {scene, ...(move && event?.type === 'tap' && event.id === 'go' ? {make_move: move} : {})};
  },
};
