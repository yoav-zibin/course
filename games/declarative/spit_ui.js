const SUITS = '♣♦♥♠';

function face(card) {
  const rank = card % 13 + 2;
  return (({11: 'J', 12: 'Q', 13: 'K', 14: 'A'}[rank]) || rank) + SUITS[Math.floor(card / 13)];
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const tap = event?.type === 'tap' ? event.id : '';
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (id, values = {}) =>
      strings[id].replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');
    const names = state.players.map(player => {
      const letters = Array.from(player.name);
      return letters.length > 12 ? letters.slice(0, 11).join('') + '…' : player.name;
    });

    const ended = state.status === 'over' || view.winners.length > 0;
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !ended && !state.replay &&
      seat === view.seat && state.turn_of_player_indices?.includes(seat);
    const legal = active ? view.choices.filter(move => !move.pass) : [];
    const canPass = active && view.choices.some(move => move.pass);
    const key = state.move_count + ':' + seat;
    let selected = active && previous?.key === key ? previous.selected : null;
    if (!legal.some(move => move.from === selected)) selected = null;
    const source = /^hand_(\d+)$/.exec(tap);
    if (source) {
      const index = Number(source[1]);
      if (legal.some(move => move.from === index)) selected = selected === index ? null : index;
    }

    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#f5f4e9') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, extra = {}) =>
      scene.pieces.push({id, type, board: 'main', position: {x, y}, actions: [], ...extra});
    const card = (id, value, x, y, frame, aria_label) => {
      if (frame) piece('frame_' + id, frame, x, y);
      const red = [1, 2].includes(Math.floor(value / 13));
      piece('body_' + id, value < 0 ? 'empty' : red ? 'card_warm' : 'card_cool', x, y,
        {text: value < 0 ? '–' : face(value), aria_label});
    };
    const target = (id, x, y, aria_label) =>
      scene.targets.push({id, board: 'main', position: {x, y}, color: '#00000000', aria_label,
        hit_area: {x: -35, y: -40, width: 70, height: 80}});

    const status = ended
      ? view.winners.length === 1 ? t('fast_wins', {name: names[view.winners[0]]})
        : view.winners.length === 2 ? t('fast_draw') : t('spit_finished')
      : t('turn', {name: names[view.seat]});
    label('status', status, 16, 12, 23, '#ffe3a4');
    if (active && !canPass) {
      label('run', t('spit_run', {n: view.run + 1}), 16, 43, 16, '#bce5d6');
    }
    view.counts.forEach((count, index) => {
      const x = 16 + index * 192;
      const color = !ended && index === view.seat ? '#ffe3a4' : '#f5f4e9';
      label('name_' + index, names[index], x, 66, 19, color);
      label('count_' + index, t('spit_remaining', {count}), x, 91, 16, color);
    });

    const last = view.last;
    const feedback = !last ? t('spit_rank')
      : last.kind === 'play' ? t('spit_played', {name: names[last.seat], card: face(last.card), n: last.to + 1})
      : last.kind === 'refresh' ? t('spit_refresh') : t('spit_passed', {name: names[last.seat]});
    label('feedback', feedback, 16, 127, 16, '#bce5d6');

    let move;
    view.tops.forEach((value, index) => {
      const id = 'pile_' + index;
      const x = 117 + index * 166;
      const y = 196;
      const choice = legal.find(option => option.from === selected && option.to === index);
      const changed = last?.kind === 'refresh' || (last?.kind === 'play' && last.to === index);
      const name = t('spit_pile', {n: index + 1});
      card(id, value, x, y, choice ? 'available' : changed ? 'recent' : null, name + ' · ' + face(value));
      label(id + '_name', name, x - 34, 241, 16);
      if (choice) {
        target(id, x, y, t('fast_place', {n: index + 1}) + ' · ' + face(value));
        if (tap === id) move = choice;
      }
    });

    let hint = view.row.length ? t('spit_row') : '';
    if (state.replay) hint = t('spit_replay');
    else if (ended && view.winners.length) {
      hint = view.counts.includes(0) ? t('spit_cleared') : t('spit_scored');
    } else if (canPass) {
      hint = t(!view.passed ? 'spit_blocked' : view.can_refresh ? 'spit_flip' : 'spit_last_pass');
      scene.controls.push({id: 'pass', label: t('fast_pass'), kind: 'button'});
      if (tap === 'pass') move = {pass: true};
    } else if (active) {
      hint = selected === null ? t('spit_pick') : t('fast_pick_pile');
    }
    if (hint) label('prompt', hint, 16, 278, 19, '#ffe3a4');

    view.row.forEach((value, index) => {
      const id = 'hand_' + index;
      const x = 48 + index * 76;
      const y = 347;
      const playable = legal.some(option => option.from === index);
      const aria = value < 0 ? t('spit_empty') : face(value);
      card(id, value, x, y, index === selected ? 'selected' : playable ? 'available' : null, aria);
      if (playable) target(id, x, y, t('fast_card', {card: aria}));
    });
    return {scene, local_state: {key, selected}, ...(move ? {make_move: move} : {})};
  },
};
