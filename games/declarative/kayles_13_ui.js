// The lane folds at 7–8 so each pin stays large enough to tap on a phone.
function pinPosition(pin) {
  return pin < 7 ? {x: 41 + 61 * pin, y: 101} : {x: 407 - 61 * (pin - 7), y: 169};
}

function includesPin(move, pin) {
  return move.b === pin || (move.c === 2 && move.b + 1 === pin);
}

function lastRemoved(state, previous) {
  const count = state.move_count ?? state.view.ply;
  if (count === 0) return [];
  const before = state.presentation_history?.find(item => item.move_count === count - 1)?.view?.board;
  const beforeBoard = before ?? (previous?.count === count - 1 ? previous.board : null);
  if (!beforeBoard) return previous?.count === count ? previous.removed : [];
  return state.view.board.flatMap((standing, pin) => !standing && beforeBoard[pin] ? [pin] : []);
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const {view} = state;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, arg) => String(values[arg] ?? ''));
    const names = state.players.map(player => Array.from(player.name).slice(0, 16).join(''));
    const count = state.move_count ?? view.ply;
    const turn = state.turn_of_player_indices?.[0];
    const over = state.status === 'over' || view.winner != null || view.draw;
    const legal = !over && state.status === 'ongoing' && !state.replay && state.acting_for_player_index != null
      ? view.actions : [];
    const acting = legal.length > 0;
    const canSelect = pin => legal.some(move => move.b === pin);
    let pin = acting && previous?.count === count && previous.turn === turn && canSelect(previous.pin)
      ? previous.pin : null;
    const tap = event?.type === 'tap' ? event.id : '';
    const choicesFor = selected => selected == null ? [] : legal.filter(move => includesPin(move, selected));
    const moveId = move => 'remove_' + move.b + '_' + move.c;
    const move = choicesFor(pin).find(choice => moveId(choice) === tap);
    if (move) pin = null;
    if (/^pin_\d+$/.test(tap)) {
      const tapped = Number(tap.slice(4));
      if (canSelect(tapped)) pin = tapped === pin ? null : tapped;
    }

    const removed = lastRemoved(state, previous);
    const scene = {pieces: [], targets: [], labels: [], controls: [], paths: []};
    const label = (id, text, y, font_size, color) =>
      scene.labels.push({id, text, x: 14, y, font_size, color});
    const status = view.winner != null ? t('board_wins', {name: names[view.winner]})
      : over ? t(view.draw ? 'board_draw' : 'board_finished')
      : turn != null ? t(acting ? 'yourturn' : 'turn_named', {name: names[turn]})
      : t('board_waiting');
    label('status', status, 12, 22, '#fff3d7');
    if (acting) {
      label('instruction', t(pin == null ? 'select_pin' : 'choose_removal'), 44, 19, '#bbded2');
    }
    if (removed.length) {
      const one = removed.length === 1;
      label('last', t(one ? 'removed_one' : 'removed_pair', {
        from: removed[0] + 1, to: removed[removed.length - 1] + 1
      }), 208, 19, '#bbded2');
    }

    // Draw links only along the actual lane, including the fold.
    const choices = choicesFor(pin);
    for (let at = 0; at < view.board.length - 1; at++) {
      const start = pinPosition(at);
      const end = pinPosition(at + 1);
      const highlighted = pin != null && (pin === at || pin === at + 1) &&
        choices.some(choice => choice.c === 2 && choice.b === at);
      scene.paths.push({id: 'link_' + at, points: [start, end],
        color: highlighted ? '#ffd47e' : '#5c8d83', width: highlighted ? 7 : 3});
    }
    view.board.forEach((standing, at) => {
      const position = pinPosition(at);
      const neighbor = choices.some(choice => choice.c === 2 && includesPin(choice, at));
      const type = standing ? at === pin ? 'selected' : neighbor ? 'neighbor' : acting ? 'ready' : 'pin'
        : removed.includes(at) ? 'removed' : 'slot';
      scene.pieces.push({id: (standing ? 'peg_' : 'slot_') + at, type, board: 'play', position,
        text: String(at + 1), actions: []});
      if (canSelect(at)) {
        scene.targets.push({id: 'pin_' + at, board: 'play', position,
          aria_label: t('board_select', {n: at + 1}), color: '#00000000',
          hit_area: {x: 0, y: 0, width: 60, height: 60}});
      }
    });
    for (const choice of choices) {
      scene.controls.push({id: moveId(choice), kind: 'button',
        label: t(choice.c === 1 ? 'one_pin' : 'two_pins',
          {from: choice.b + 1, to: choice.b + choice.c})});
    }
    return {scene, local_state: {count, turn, pin, board: view.board, removed}, ...(move ? {make_move: move} : {})};
  },
};
