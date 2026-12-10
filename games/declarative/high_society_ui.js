const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view;
    const tap = message.event?.type === 'tap' ? message.event.id : '';
    const finished = view.green === 4;
    const active = !finished && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.seat;
    const names = state.players.map(player => Array.from(player.name).slice(0, 14).join(''));
    const key = [state.move_count, state.my_player_index, state.acting_for_player_index].join(':');
    let selection = active && previous?.key === key ? previous.selection : 0;
    const notes = [1, 2, 3, 4, 6, 8, 10, 12, 15, 20, 25];
    const noteMask = note => 1 << notes.indexOf(note);
    const available = view.hand.reduce((mask, note) => mask | noteMask(note), 0);
    const sum = bits => notes.reduce((value, note) => value + (bits & noteMask(note) ? note : 0), 0);
    const canRaise = active && !view.faux && view.bid + sum(available) > view.high;
    selection &= available;
    const strings = {...WORDS, ...state.strings};
    const t = (id, args = {}) => strings[id].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const marks = ['×2', '×2', '×2', '÷2', '−5', '×'];
    const mark = card => marks[card - 11] ?? String(card);
    const cardName = card => card <= 10
      ? t('luxury_card', {n: card})
      : t(['prestige_card', 'prestige_card', 'prestige_card', 'scandale_card', 'passe_card', 'faux_card'][card - 11]);
    const cream = '#f7ead5';
    const mint = '#c6e4d0';
    const gold = '#ffdf99';
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    let move;
    const label = (id, text, x, y, font_size, color = cream) =>
      scene.labels.push({id, text, x, y, font_size, color});
    const tile = (id, type, x, y, text, aria_label, selected = false) =>
      scene.pieces.push({id, type, board: 'table', position: {x, y}, text, aria_label, selected, actions: []});
    const target = (id, x, y, aria_label) =>
      scene.targets.push({id, board: 'table', position: {x, y}, aria_label,
        color: '#ffe0a373', hit_area: {x: -30, y: -23, width: 60, height: 46}});
    const button = (id, label, action, disabled = false) => {
      scene.controls.push({id, kind: 'button', label, disabled});
      if (!disabled && tap === id) move = action;
    };
    const over = finished || state.status === 'over';
    const turn = finished ? (view.winners.length ? 'auction_finished' : 'board_draw') :
      over ? 'auction_finished' : active ? 'your_turn' : 'activity_turn';
    label('turn_status', t(turn, {name: names[view.seat]}), 15, 10, 23, gold);
    label('green_count', t('green_count', {n: view.green}), 15, 41, 16, mint);

    const poorest = Math.min(...view.cash);
    names.forEach((name, i) => {
      const y = 71 + i * 51;
      const indicator = finished
        ? (view.winners.includes(i) ? 'seat_winner' : view.cash[i] === poorest ? 'cast_out' : null)
        : (!over && view.passed[i] ? 'seat_passed' : null);
      const color = (view.winners.includes(i) || (!over && i === view.seat)) ? gold : cream;
      label('player_' + i, (i === view.seat && !over ? '› ' : '') + name, 15, y, 17, color);
      label('score_' + i, finished
        ? t('final_score', {points: view.scores[i], cash: view.cash[i]})
        : t('points', {n: view.scores[i]}), 218, y + 1, 14, mint);
      const collection = view.owned[i].map(mark).join(' · ') || '—';
      label('collection_' + i, collection, 15, y + 18, collection.length > 39 ? 12 : 14, color);
      if (view.offers[i] > 0) label('offer_' + i,
        t('public_offer', {n: view.offers[i], cards: view.offer_notes[i].join(' + ')}),
        15, y + 34, 13, mint);
      if (indicator) label('indicator_' + i, t(indicator), 313, y + 18, 14, color);
    });

    if (view.last) {
      const last = view.last;
      label('last_action', t('last_' + last.kind, {
        name: names[last.seat], card: mark(last.card), n: last.amount,
      }), 15, 328, 15, mint);
    }

    const disgrace = view.card >= 14;
    const help = finished ? 'fourth_green' : over ? null : view.faux
      ? 'discard_luxury' : disgrace ? 'avoid_disgrace' : 'win_auction';
    const lotType = view.card >= 11 && view.card <= 14 ? 'lot_green' : disgrace ? 'lot_bad' : 'lot';
    tile('lot', lotType, 47, 394, mark(view.card), cardName(view.card));
    label('lot_name', cardName(view.card), 91, 359, 18);
    if (help) t(help).split('\n').forEach((line, i) =>
      label('lot_rule_' + i, line, 91, 382 + i * 17, 15, mint));
    if (!over && !view.faux) label('high', t('high_bid', {n: view.high}), 91, 419, 16, gold);

    if (active && view.faux) {
      view.owned[view.seat].filter(card => card <= 10).forEach((card, i) => {
        const x = 47 + (i % 6) * 64;
        const y = 485 + Math.floor(i / 6) * 50;
        tile('held_' + card, 'note', x, y, String(card), cardName(card));
        target('discard_' + card, x, y, t('discard_card', {n: card}));
        if (tap === 'discard_' + card) move = {discard: card};
      });
    } else if (!over && !view.faux && view.hand.length) {
      if (canRaise) {
        const selectedNote = view.hand.find(note => tap === 'note_' + notes.indexOf(note));
        if (selectedNote !== undefined) selection ^= noteMask(selectedNote);
      }
      label('hand_heading', canRaise ? t('build_bid', {n: view.bid + sum(selection)}) : t('money_cards'),
        15, 438, 17, gold);
      view.hand.forEach((note, i) => {
        const x = 47 + (i % 6) * 64;
        const y = 485 + Math.floor(i / 6) * 50;
        const id = 'note_' + notes.indexOf(note);
        const selected = Boolean(selection & noteMask(note));
        const aria = t(selected ? 'remove_note' : 'choose_note', {n: note});
        tile('held_' + note, selected ? 'note_selected' : 'note', x, y, String(note),
          canRaise ? aria : String(note), selected);
        if (canRaise) target(id, x, y, aria);
      });
    }

    if (active && !view.faux) {
      const offer = view.bid + sum(selection);
      let minimum;
      for (let bits = canRaise ? available : 0; bits; bits = (bits - 1) & available) {
        const total = view.bid + sum(bits);
        if (total > view.high && (!minimum || total < minimum.total)) minimum = {bits, total};
      }
      if (minimum) {
        button('submit_notes', t('bid', {number: offer}), {bid: selection}, !selection || offer <= view.high);
        button('minimum_bid', t('bid_minimum', {n: minimum.total}), {bid: minimum.bits});
      } else label('cannot_raise', t('cannot_raise'), 15, 562, 16, gold);
      button('pass', t(disgrace ? 'take_disgrace' : 'pass'), {pass: true});
    }

    return {scene, local_state: {key, selection}, ...(move ? {make_move: move} : {})};
  },
};
