const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const {view} = state;
    const strings = {...WORDS, ...state.strings};
    const text = (key, values = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));
    const playerName = seat => Array.from(state.players[seat]?.name || '').slice(0, 16).join('');
    const winner = view.winners[0];
    const draw = winner == null && view.turns >= 36;
    const over = winner != null || draw || state.status === 'over';
    const active = !over && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.seat;
    const scene = {labels: [], pieces: [], controls: []};
    const label = (id, value, y, font_size, color) =>
      scene.labels.push({id, text: value, x: 20, y, font_size, color});

    label('goal', text('word_goal', {word: 'WARM'}), 13, 24, '#ffe2a5');
    if (winner != null) {
      label('status', text('board_wins', {name: playerName(winner)}), 45, 20, '#a6efd6');
    } else if (draw) {
      label('status', text('ladder_draw'), 45, 20, '#ffe2a5');
    } else if (over || state.replay || state.status !== 'ongoing') {
      const key = over ? 'ladder_finished' : state.replay ? 'ladder_replay' : 'ladder_start';
      label('status', text(key), 45, 20, '#f3f5f1');
    } else {
      const key = active ? 'ladder_turn' : 'board_wait';
      label('status', text(key, {name: playerName(view.seat)}), 45, 20, '#a6efd6');
    }

    for (const [index, letter] of Array.from(view.word).entries()) {
      const changed = Boolean(view.previous_word && view.previous_word[index] !== letter);
      scene.pieces.push({
        id: 'letter_' + index,
        type: changed ? 'changed_letter' : 'letter',
        board: 'main',
        position: {x: 78 + 68 * index, y: 116},
        text: letter,
        actions: [],
        ...(changed ? {animation: {kind: 'pulse', key: 'letter-' + view.turns}} : {}),
      });
    }

    const previous = view.previous_word ?? view.word;
    const detail = view.previous_word ? 'ladder_previous' : 'ladder_start_word';
    label('previous', text(detail, {word: previous}), 157, 18, '#e1eae6');
    label('count', text('ladder_remaining', {count: Math.max(0, 36 - view.turns)}), 184, 18, '#d2e6df');

    if (active) {
      label('hint', text('ladder_pick'), 213, 18, '#ffe2a5');
      scene.controls = view.options.map(word => ({id: 'play_' + word, kind: 'button', label: word}));
    }
    const control = event?.type === 'tap' && scene.controls.find(item => item.id === event.id);
    return control ? {scene, make_move: {word: control.label}} : {scene};
  },
};
