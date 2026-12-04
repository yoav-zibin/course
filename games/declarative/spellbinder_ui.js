const GESTURES = ['P', 'S', 'D', 'W', 'F', 'C'];
const LIMIT = 16;
const HANDS = ['left', 'right'];

function finishedSpell(history) {
  if (history.endsWith('PP')) return 'shield';
  if (history.endsWith('SD')) return 'missile';
  if (history.endsWith('WFP')) return 'wounds';
  return null;
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const scene = {pieces: [], targets: [], labels: [], controls: []};
    if (!view?.history) return {scene};

    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, id) => values[id]);
    const names = state.players.map(player => {
      const letters = Array.from(player.name);
      return letters.length > 13 ? letters.slice(0, 12).join('') + '…' : player.name;
    });
    const turn = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const over = state.status === 'over';
    const ongoing = state.status === 'ongoing';
    const active = ongoing && !state.replay && seat != null && seat === turn && view.choices.length > 0;
    const key = state.move_count + ':' + seat;
    const picked = active && previous?.key === key ? [...previous.picked] : [null, null];
    const tap = event?.type === 'tap' ? event.id : '';
    const label = (id, text, x, y, font_size, color = '#f7efe1') =>
      scene.labels.push({id, text, x, y, font_size, color});
    let move;

    const winners = view.winners;
    let status;
    if (over) {
      status = winners.length === 1 ? t('table_wins', {name: names[winners[0]]}) :
        winners.length > 1 ? t('table_draw') : t('ended');
    } else if (state.replay) {
      status = t('replay');
    } else if (active) {
      status = t('your_turn', {name: names[seat]});
    } else {
      status = turn == null ? t('pending_start') : t('table_wait', {name: names[turn]});
    }

    const round = over ? view.round : Math.min(LIMIT, view.round + 1);
    label('round', t('round', {round: round, limit: LIMIT}), 16, 12, 19, '#c0ded6');
    label('status', status, 16, 41, 25);
    const detail = over
      ? view.hp.every(hp => hp === 0) ? 'double_knockout'
        : view.hp.includes(0) ? 'knockout' : view.round === LIMIT ? 'limit' : null
      : view.round === 0 ? 'no_reveal' : 'last_reveal';
    if (detail) label('reveal', t(detail, {round: view.round}), 16, 81, 20, '#f2d19b');

    const spells = view.history.map(hands => hands.map(finishedSpell));
    view.hp.forEach((hp, index) => {
      const x = 24 + index * 212;
      const color = index === 0 ? '#ffd499' : '#a6e4e0';
      const rival = spells[1 - index];
      const damage = rival.reduce((sum, spell) => sum + (spell === 'wounds' ? 2 : spell === 'missile' ? 1 : 0), 0);
      label('wizard_' + index, names[index], x, 119, 22, color);
      label('hp_' + index, t('health', {hp: hp}), x, 149, 24, color);
      view.history[index].forEach((history, hand) => {
        const y = 187 + hand * 57;
        const id = HANDS[hand] + '_' + index;
        label('history_' + id, t('history_' + HANDS[hand], {gestures: Array.from(history).join(' ') || '—'}), x, y, 19);
        if (spells[index][hand]) label('spell_' + id, t(spells[index][hand]), x, y + 23, 19, '#f2d19b');
      });
      if (view.round > 0) {
        const shielded = damage > 0 && spells[index].includes('shield');
        const feedback = shielded ? 'blocked' : damage ? 'damage' : 'no_damage';
        label('feedback_' + index, t(feedback, {damage: damage}), x, 297, 19, '#c0ded6');
      }
    });

    if (active) {
      const legal = [new Set(), new Set()];
      for (const {gesture} of view.choices) {
        legal[0].add(Math.floor(gesture / 6));
        legal[1].add(gesture % 6);
      }
      const selection = /^(left|right)_([0-5])$/.exec(tap);
      if (selection) {
        const hand = HANDS.indexOf(selection[1]);
        const value = Number(selection[2]);
        if (legal[hand].has(value)) picked[hand] = value;
      }

      const choose = picked[0] == null && picked[1] == null ? 'choose_both'
        : picked[0] == null ? 'choose_left' : picked[1] == null ? 'choose_right' : 'ready';
      label('hint', t(choose), 16, 339, 21, '#f2d19b');
      HANDS.forEach((hand, index) => {
        label('hand_' + hand, t('hand_' + hand), 24 + index * 212, 378, 21);
        GESTURES.forEach((gesture, i) => {
          const id = hand + '_' + i;
          const x = 52 + index * 212 + (i % 3) * 64;
          const y = 435 + Math.floor(i / 3) * 64;
          const selected = i === picked[index];
          scene.pieces.push({id: 'gesture_' + id, type: selected ? 'selected' : 'gesture',
            text: gesture, board: 'main', position: {x, y}, actions: []});
          if (legal[index].has(i)) {
            scene.targets.push({id, board: 'main', position: {x, y}, color: '#00000000',
              aria_label: t(selected ? 'selected_gesture' : 'select_gesture',
                {hand: t('hand_' + hand), gesture: t('gesture_' + gesture)}),
              hit_area: {x: -30, y: -30, width: 60, height: 60}});
          }
        });
      });
      const confirmation = picked.every(value => value != null)
        ? view.choices.find(choice => choice.gesture === picked[0] * 6 + picked[1])
        : null;
      scene.controls.push({id: 'cast', label: t('cast'), kind: 'button', disabled: !confirmation});
      if (tap === 'cast') move = confirmation;
    } else if (ongoing && !state.replay && turn != null) {
      label('hint', t('sealed'), 16, 339, 21, '#c0ded6');
    }
    label('shield_ref', t('shield_ref'), 16, 544, 19);
    label('missile_ref', t('missile_ref'), 16, 571, 19);
    label('wounds_ref', t('wounds_ref'), 16, 598, 19);
    return {scene, local_state: {key, picked}, ...(move ? {make_move: move} : {})};
  },
};
