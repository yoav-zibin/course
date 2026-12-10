function face(card) {
  if (card >= 104) return '★';
  const rank = '23456789TJQKA'[card % 13];
  return (rank === 'T' ? '10' : rank) + '♣♦♥♠'[Math.floor(card % 52 / 13)];
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, arg) => String(values[arg] ?? ''));
    const winner = view.winners[0];
    const over = state.status === 'over' || winner !== undefined;
    const active = state.status === 'ongoing' && !over && !state.replay &&
      state.acting_for_player_index === view.seat && view.choices.length > 0;
    const options = active ? view.choices : [];
    const discards = new Set(options.map(move => move.discard).filter(card => card !== undefined));
    const closes = new Set(options.map(move => move.close).filter(card => card !== undefined));
    const key = view.turns + ':' + state.acting_for_player_index;
    let selected = previous?.key === key && discards.has(previous.selected) ? previous.selected : null;
    const select = event?.type === 'tap' && /^select_(\d+)$/.exec(event.id);
    if (select && discards.has(Number(select[1]))) {
      const card = Number(select[1]);
      selected = selected === card ? null : card;
    }

    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const commands = new Map();
    const label = (id, value, x, y, size, color = '#fff3dc', width = 400) => {
      const font_size = Math.min(size, width / (Math.max(1, Array.from(value).length) * 0.6));
      scene.labels.push({id, text: value, x, y, font_size, color});
    };
    const piece = (id, type, x, y, text) =>
      scene.pieces.push({id, type, board: 'main', position: {x, y}, text, actions: []});
    const card = (id, value, x, y) => {
      const text = face(value);
      piece(id, /[♦♥]$/.test(text) ? 'red' : 'dark', x, y, text);
    };
    const target = (id, name, x, y, move) => {
      scene.targets.push({id, board: 'main', position: {x, y}, aria_label: name,
        color: '#00000000', hit_area: {x: -45, y: -40, width: 90, height: 80}});
      if (move) commands.set(id, move);
    };
    const button = (id, label, move) => {
      scene.controls.push({id, label, kind: 'button'});
      commands.set(id, move);
    };

    const names = state.players.map(player => {
      const letters = Array.from(player.name);
      return letters.length > 18 ? letters.slice(0, 17).join('') + '…' : player.name;
    });
    const actor = names[view.seat];
    const status = over ? (winner === undefined ? t('tie') : t('winners', {names: names[winner]})) :
      active ? t('rem_turn', {name: actor}) : t('turn', {name: actor});
    label('status', status, 20, 14, 28, '#b9efce');
    const previousMove = view.last_move;
    if (over && winner === undefined && view.turns >= 100) {
      label('feedback', t('rem_limit'), 20, 51, 20, '#f5d398');
    } else if (previousMove) {
      const values = {name: names[previousMove.seat], card: view.top >= 0 ? face(view.top) : ''};
      label('feedback', t('rem_last_' + previousMove.kind, values), 20, 51, 20, '#f5d398');
    }

    view.counts.forEach((count, i) => {
      const current = (over ? i === winner : i === view.seat);
      const text = names[i] + ' · ' + count + (current ? '  ◆' : '');
      label('seat_' + i, text, 20 + (i % 2) * 205, 82 + Math.floor(i / 2) * 23, 18,
        current ? '#b9efce' : '#fff3dc', 191);
    });

    if (!over) {
      const takeStock = options.find(move => move.draw === 0);
      const takeDiscard = options.find(move => move.draw === 1);
      const give = selected !== null && discards.has(selected) ? {discard: selected} : null;
      const stockLabel = t('rem_stock', {count: view.stock_count ?? '—'});
      label('stock_label', stockLabel, 64, 142, 21, '#fff3dc', 144);
      label('pile', t('rem_pile'), 252, 142, 21, '#fff3dc', 148);
      if (takeStock) piece('stock_hint', 'gold', 125, 210);
      piece('stock', view.stock_count === 0 ? 'empty' : 'back', 125, 210, '▧');
      if (takeDiscard || give) piece('pile_hint', 'gold', 313, 210);
      if (view.top >= 0) card('card_' + view.top, view.top, 313, 210);
      else piece('empty_pile', 'empty', 313, 210, '—');

      if (takeStock) {
        target('stock_draw_0', t('stock'), 125, 210, takeStock);
        button('draw_0', t('stock'), takeStock);
      }
      if (takeDiscard) {
        target('pile_draw_1', t('take'), 313, 210, takeDiscard);
        button('draw_1', t('take'), takeDiscard);
      }
      if (give) {
        const name = t('discard', {card: face(selected)});
        target('pile_discard_' + selected, name, 313, 210, give);
        button('discard_' + selected, name, give);
        if (closes.has(selected)) {
          button('close_' + selected, t('close', {card: face(selected)}), {close: selected});
        }
      }
      if (active) {
        const hint = view.phase === 0 ? 'rem_draw' :
          selected !== null ? closes.has(selected) ? 'rem_confirm_close' : 'rem_confirm' :
          closes.size ? 'rem_pick_close' : 'rem_pick';
        label('hint', t(hint), 20, 264, 22, '#f5d398');
      }
    }

    const winningGroups = over && winner !== undefined ? view.melds[winner] : null;
    const shown = winningGroups?.length ? winningGroups.flat() : view.hand;
    if (shown.length) {
      label('hand', winningGroups?.length ? t('rem_win_hand', {name: names[winner]}) : t('rummy_hand'),
        20, over ? 148 : 299, 23, '#b9efce');
    }
    shown.forEach((value, index) => {
      const x = 63 + (index % 4) * 104;
      const y = (over ? 222 : 363) + Math.floor(index / 4) * 88;
      if (value === selected) piece('selected', 'mint', x, y);
      else if (closes.has(value)) piece('close_hint_' + value, 'gold', x, y);
      else if (discards.has(value)) piece('discard_hint_' + value, 'muted', x, y);
      card('card_' + value, value, x, y);
      if (discards.has(value)) target('select_' + value,
        t(closes.has(value) ? 'rem_select_close' : 'rummy_select', {card: face(value)}), x, y);
    });

    const move = event?.type === 'tap' && commands.get(event.id);
    return {scene, local_state: {key, selected: move ? null : selected}, ...(move ? {make_move: move} : {})};
  },
};
