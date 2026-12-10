const OBJECTS = [
  '🍎', '⚽', '🧤', '🔑', '📕', '✏️', '🧸', '☂️', '🥄', '🧦', '🧢', '🪥',
  '🍋', '🍌', '🎸', '📎', '🧲', '🥕', '🔔', '🎲', '🪁', '🪮', '🧵', '🖍',
];

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const {view, players} = state;
    const result = view.winners;
    const over = state.status === 'over' || result.length > 0;
    const studying = view.ready < players.length;
    const active = !over && state.status === 'ongoing' && !state.replay
      && state.acting_for_player_index === view.seat;
    const tap = message.event?.type === 'tap' ? message.event.id : '';
    const key = state.move_count + ':' + view.seat;
    let selected = active && !studying && previous?.key === key ? previous.selected : [];
    const pick = /^recall_(\d{1,2})$/.exec(tap);
    if (active && !studying && pick && Number(pick[1]) < OBJECTS.length) {
      const item = Number(pick[1]);
      if (selected.includes(item)) selected = selected.filter(value => value !== item);
      else if (selected.length < 8) selected = [...selected, item];
    }

    const strings = {...WORDS, ...state.strings};
    const t = (id, args = {}) => strings[id].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const truncate = (name, max) => {
      const characters = Array.from(name);
      return characters.length > max ? characters.slice(0, max - 1).join('') + '…' : name;
    };
    const name = seat => truncate(players[seat]?.name ?? '', 18);
    const rtl = state.direction === 'rtl';
    const scene = {labels: [], pieces: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#f7f2e5') => {
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const accent = '#ffe19b';
    const muted = '#c1d2db';

    if (over) {
      const headline = result.length === 1 ? t('winners', {names: name(result[0])})
        : result.length > 1 ? t('memory_tie', {count: result.length}) : t('memory_finished');
      label('phase', headline, 17, 20, 25, accent);
      if (view.tray.length) label('prompt', t('original_tray'), 17, 57, 18, muted);
    } else {
      label('phase', t(studying ? 'study_phase' : 'recall_phase'), 17, 17, 25);
      label('turn', active ? t('your_turn', {name: name(view.seat)})
        : t('turn', {name: name(view.seat)}), 17, 50, 18, accent);
      if (studying) {
        label('prompt', t('memorize'), 17, 76, 17);
        label('progress', t('ready_progress', {n: view.ready, total: players.length}), 17, 101, 16, muted);
      } else {
        label('prompt', t(active ? 'recall_prompt' : 'hidden_tray'), 17, 76, 17);
        const recalled = view.scores.filter(score => score >= 0).length;
        label('progress', active ? t('memory_count', {n: selected.length})
          : t('recall_progress', {n: recalled, total: players.length}), 17, 101, 16, muted);
      }
    }

    const itemNames = t('object_names').split('|');
    const tile = (item, index, columns, xStep, top, yStep, recall) => {
      const x = 210 + (index % columns - (columns - 1) / 2) * xStep;
      const y = top + Math.floor(index / columns) * yStep;
      const chosen = recall && selected.includes(item);
      const enabled = recall && (chosen || selected.length < 8);
      scene.pieces.push({
        id: (recall ? 'recall_' : 'tray_') + item,
        type: chosen ? 'chosen' : 'object',
        board: 'main',
        position: {x, y},
        text: OBJECTS[item],
        aria_label: chosen ? t('selected_item', {item: itemNames[item]}) : itemNames[item],
        selected: chosen,
        opacity: recall && !enabled ? 0.48 : 1,
        actions: enabled ? ['tap'] : [],
      });
    };
    if (view.tray.length) {
      view.tray.forEach((item, index) => tile(item, index, 4, 77, 167, 70, false));
    } else if (active && !studying) {
      OBJECTS.forEach((_, item) => tile(item, item, 6, 66, 145, 60, true));
    }

    view.scores.forEach((score, seat) => {
      const columns = Math.min(5, players.length);
      const column = rtl ? columns - 1 - seat % columns : seat % columns;
      const x = 13 + column * (396 / columns);
      const y = 350 + 41 * Math.floor(seat / columns);
      const highlighted = over ? result.includes(seat) : seat === view.seat;
      label('seat_' + seat, truncate(players[seat]?.name ?? '', columns >= 4 ? 8 : 13),
        x, y, 14, highlighted ? accent : '#f7f2e5');
      const summary = score >= 0 ? t('points', {n: score})
        : studying && seat < view.ready ? t('ready') : '–';
      label('score_' + seat, summary, x, y + 17, 13, highlighted ? accent : muted);
    });

    let move;
    if (active) {
      if (studying) {
        scene.controls.push({id: 'ready', kind: 'button', label: t('ready')});
        if (tap === 'ready') move = {ready: true};
      } else {
        scene.controls.push({id: 'recall_submit', kind: 'button', label: t('recall')});
        if (tap === 'recall_submit') move = {recall: selected};
      }
    }
    return {scene, local_state: {key, selected}, ...(move ? {make_move: move} : {})};
  },
};
