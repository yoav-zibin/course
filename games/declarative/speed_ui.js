const SUITS = '♣♦♥♠';

function face(card) {
  const rank = card % 13 + 2;
  return (({11: 'J', 12: 'Q', 13: 'K', 14: 'A'}[rank]) || rank) + SUITS[Math.floor(card / 13)];
}

const gameUI = {
  reduce(message, previous) {
    const isEvent = message.type === 'ui_event';
    const state = isEvent ? message.state_changed : message;
    const tap = isEvent && message.event.type === 'tap' ? message.event.id : '';
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (id, values = {}) => strings[id].replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');
    const names = state.players.map(player => {
      const letters = Array.from(player.name);
      return letters.length > 13 ? letters.slice(0, 12).join('') + '…' : player.name;
    });
    const ended = state.status === 'over' || view.winners.length > 0;
    const active = state.status === 'ongoing' && !ended && !state.replay &&
      state.turn_of_player_indices?.includes(state.acting_for_player_index);
    const legal = active ? view.legal : [];
    const blocked = active && !legal.length;
    const key = state.move_count + ':' + state.acting_for_player_index;
    let selected = active && previous?.key === key ? previous.selected : null;
    if (!legal.some(move => move.card === selected)) selected = null;
    const source = /^hand_(\d+)$/.exec(tap);
    if (source) {
      const card = view.hand[Number(source[1])];
      if (legal.some(move => move.card === card)) selected = selected === card ? null : card;
    }

    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#f9eddf') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, extra = {}) =>
      scene.pieces.push({id, type, board: 'main', position: {x, y}, actions: [], ...extra});
    const card = (id, value, x, y, aria, frame) => {
      if (frame) piece('frame_' + id, frame, x, y);
      piece('body_' + id, [1, 2].includes(Math.floor(value / 13)) ? 'card_warm' : 'card_cool',
        x, y, {text: face(value), aria_label: aria});
    };
    const target = (id, x, y, aria_label) =>
      scene.targets.push({id, board: 'main', position: {x, y}, color: '#00000000', aria_label,
        hit_area: {x: -34, y: -39, width: 68, height: 78}});

    const status = ended
      ? view.winners.length === 1 ? t('fast_wins', {name: names[view.winners[0]]})
        : view.winners.length === 2 ? t('fast_draw') : t('speed_ended')
      : active ? t('speed_running', {n: view.run + 1}) : t('turn', {name: names[view.seat]});
    label('status', status, 17, 13, 23, '#fce1a2');

    for (const [seat, count] of view.counts.entries()) {
      const x = 17 + seat * 190;
      const color = !ended && seat === view.seat ? '#fce1a2' : '#e7eee8';
      label('name_' + seat, names[seat], x, 47, 19, color);
      label('count_' + seat, t('speed_remaining', {count}), x, 72, 16, color);
    }

    let move;
    const last = view.last;
    const feedback = !last ? t('speed_rank')
      : last.kind === 'play' ? t('speed_played', {name: names[last.seat], card: face(last.card)})
      : last.kind === 'refresh' ? t('speed_refresh') : t('speed_passed', {name: names[last.seat]});
    label('feedback', feedback, 17, 105, 17, '#bde2d5');
    view.tops.forEach((value, index) => {
      const id = 'pile_' + index;
      const x = 118 + index * 164;
      const y = 183;
      const choice = legal.find(option => option.card === selected && option.p === index);
      const changed = last?.piles?.includes(index) || (last?.kind === 'play' && last.p === index);
      const name = t('speed_pile', {n: index + 1});
      card(id, value, x, y, name + ' · ' + face(value), choice ? 'available' : changed ? 'recent' : null);
      label(id + '_name', name, x - 31, 225, 15);
      if (choice) {
        target(id, x, y, t('fast_place', {n: index + 1}) + ' · ' + face(value));
        if (tap === id) move = choice;
      }
    });

    if (active) {
      const hint = blocked ? t(view.passed ? 'speed_pass_refresh' : 'speed_blocked')
        : selected === null ? t('speed_pick_card') : t('fast_pick_pile');
      label('prompt', hint, 17, 256, 18, '#fce1a2');
    } else if (ended && view.winners.length && view.ply === 120 && view.counts.every(n => n > 0)) {
      label('prompt', t('speed_limit'), 17, 256, 18, '#fce1a2');
    } else if (view.hand.length) {
      label('prompt', t('fast_hand'), 17, 256, 18);
    }

    view.hand.forEach((value, index) => {
      const id = 'hand_' + index;
      const x = 48 + index * 76;
      const y = 319;
      const playable = legal.some(option => option.card === value);
      card(id, value, x, y, face(value), selected === value ? 'selected' : playable ? 'available' : null);
      if (playable) target(id, x, y, t('fast_card', {card: face(value)}));
    });
    if (blocked) {
      scene.controls.push({id: 'pass', label: t('fast_pass'), kind: 'button'});
      if (tap === 'pass') move = {pass: true};
    }
    return {scene, local_state: {key, selected}, ...(move ? {make_move: move} : {})};
  },
};
