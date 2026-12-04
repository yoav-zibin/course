const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const turn = state.turn_of_player_indices?.[0];
    const actor = state.acting_for_player_index;
    const over = state.status === 'over';
    const active = state.status === 'ongoing' && !state.replay && actor != null && actor === turn;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => (strings[key] ?? key).replace(/\{(\w+)\}/g, (_, arg) => args[arg] ?? '');
    const tap = event?.type === 'tap' ? event.id : '';
    const key = state.move_count + ':' + actor;
    const local = active && previous?.key === key ? {...previous} : {key, mode: 'search', selected: null};
    const scene = {pieces: [], targets: [], labels: []};
    let move;

    const label = (id, text, x, y, font_size = 20, color = '#fbebd3') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, props = {}) =>
      scene.pieces.push({id, type, board: 'main', position: {x, y}, actions: [], ...props});
    const target = (id, x, y, width, height, aria_label) =>
      scene.targets.push({id, board: 'main', position: {x, y}, aria_label, color: '#00000000',
        hit_area: {x: -width / 2, y: -height / 2, width, height}});
    const point = index => ({row: Math.floor(index / 5) + 1, column: index % 5 + 1});
    const evidence = value => value < 0 ? -1 : Math.floor(value / 3);
    const evidenceMark = value => ['≡', '⋮', '◆'][evidence(value)] + ' ' + (value % 3 + 1);
    const cellText = (index, value) => t(
      ['cell_row_clue', 'cell_col_clue', 'cell_answer', 'cell_empty'][evidence(value)] ?? 'cell_unsearched',
      {...point(index), question: value % 3 + 1});

    if (active) {
      if (tap === 'mode_search' || tap === 'mode_answer') {
        local.mode = tap === 'mode_search' ? 'search' : 'answer';
        local.selected = null;
      }
      const picked = /^pick_(\d+)$/.exec(tap);
      if (picked) {
        const location = Number(picked[1]);
        if (location < view.grid.length) {
          if (local.mode === 'answer') {
            local.selected = local.selected === location ? null : location;
          } else if (view.grid[location] < 0) {
            move = {search: location};
          }
        }
      }
      if (tap === 'confirm' && local.mode === 'answer' && local.selected != null) {
        move = {answer: local.selected};
        local.selected = null;
        local.mode = 'search';
      }
    }

    const name = Array.from(state.players[turn]?.name ?? '').slice(0, 20).join('');
    const terminal = view.winners.length ? 'case_solved' : view.strikes >= 3 ? 'failed_strikes' :
      view.searchesLeft === 0 ? 'failed_searches' : 'case_failed';
    const status = over ? t(terminal) : state.replay ? t('replay', state.replay) :
      t(active ? 'your_move' : 'waiting_for', {name, names: name});
    label('status', status, 18, 17, 24, '#ffe0a1');
    if (!view.winners.length) {
      label('question', t('current_question', {number: view.question + 1}), 18, 54, 19);
    }
    label('searches', t('searches_left', {count: view.searchesLeft}), 178, 54, 18);
    label('strikes', t('strikes', {count: view.strikes}), 365, 54, 18);

    if (active) {
      for (const [mode, x] of [['search', 132], ['answer', 368]]) {
        const id = 'mode_' + mode;
        const text = t(id);
        piece('button_' + mode, local.mode === mode ? 'current_mode' : 'other_mode', x, 104, {text});
        target(id, x, 104, 224, 48, text);
      }
    }

    const last = view.last_action;
    if (last) {
      const found = view.grid[last.location];
      const feedback = last.kind === 'search'
        ? t('block_position', point(last.location)) + ' · ' + (found === 9 ? t('legend_empty') : evidenceMark(found))
        : t(last.kind === 'correct' ? 'answer_correct' : 'answer_wrong', point(last.location));
      label('feedback', feedback, 18, active ? 141 : 101, 19, '#ffe0a1');
    }

    if (active && local.selected != null) {
      const text = t('confirm_answer', point(local.selected));
      piece('confirm_button', 'confirm', 250, 191, {text});
      target('confirm', 250, 191, 464, 48, text);
    } else if (active) {
      label('prompt', t(local.mode === 'search' ? 'prompt_search' : 'prompt_answer'), 18, 179);
    }

    const [foundRow, foundCol] = view.clues[view.question] ?? [-1, -1];
    for (let i = 0; i < 5; i++) {
      label('column_' + i, String(i + 1), 74 + i * 92, 223, 17);
      label('row_' + i, String(i + 1), 10, 274 + i * 90, 17);
    }
    for (const [index, value] of view.grid.entries()) {
      const row = Math.floor(index / 5), column = index % 5;
      const x = 80 + column * 92, y = 284 + row * 90;
      const group = evidence(value);
      const selectable = active && (local.mode === 'answer' || value < 0);
      const leads = (foundRow >= 0 || foundCol >= 0) &&
        (foundRow < 0 || foundRow === row) && (foundCol < 0 || foundCol === column);
      const type = group >= 0 ? ['evidence_0', 'evidence_1', 'evidence_2', 'empty'][group] :
        selectable ? (local.mode === 'answer' ? 'answer_tile' : 'search_tile') : 'idle_tile';
      const aria_label = cellText(index, value);
      const text = group >= 0 && group < 3 ? evidenceMark(value) :
        group === 3 ? '·' : selectable ? '?' : '';
      piece('cell_' + index, type, x, y, {text, aria_label, selected: local.selected === index});
      if (leads) piece('lead_' + index, 'lead', x - 29, y - 29);
      if (last?.location === index) piece('recent_' + index, 'recent', x + 29, y - 29);
      if (selectable) target('pick_' + index, x, y, 88, 86, aria_label);
    }

    label('row_key', '≡  ' + t('legend_row_clue'), 18, 645, 18);
    label('column_key', '⋮  ' + t('legend_col_clue'), 254, 645, 18);
    label('scene_key', '◆  ' + t('legend_answer'), 18, 668, 18);
    label('empty_key', '·  ' + t('legend_empty'), 254, 668, 18);
    for (const [index, [row, column]] of view.clues.entries()) {
      label('clue_' + index, t('question_line', {
        number: index + 1, row: row >= 0 ? row + 1 : t('unknown'), column: column >= 0 ? column + 1 : t('unknown'),
      }), 18, 697 + index * 26, 19, view.question === index ? '#ffe0a1' : '#e1e8eb');
    }
    return {scene, local_state: local, ...(move ? {make_move: move} : {})};
  },
};
