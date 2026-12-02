const laneNames = ['A1', 'A2', 'A3', 'A4', 'D1', 'D2', 'D3'];

const gameUI = {
  reduce(message, previous) {
    const frame = messageState(message);
    const state = frame.view || frame.state;
    const t = translate(frame);
    const options = canInteract(frame) ? state.legal : [];
    const available = new Set(options.map(option => option.slot));
    const id = tapped(message);
    let selected = previous?.move_count === frame.move_count ? previous.slot : null;
    if (!available.has(selected)) selected = null;
    for (let slot = 0; slot < slots.length; slot++) {
      if ((id === 'slot_' + slot || id === 'tag_' + slot) && available.has(slot)) selected = slot;
    }
    const choices = new Set(options.filter(move => move.slot === selected).map(move => move.word));
    const pieces = [];
    const labels = [
      text('turn', status(state, t), 18, 12, 24),
      text('bank', t('bank', {n: state.remaining}), 18, 398, 18, muted),
    ];
    state.scores.forEach((score, seat) => labels.push(text('score_' + seat,
      t('score', {n: seat + 1, count: score}), 18 + seat * 150, 45, 17)));
    const marked = new Set(selected === null ? [] : slots[selected]);
    for (const cell of new Set(slots.flat())) {
      const x = 42 + 62 * (cell % 7);
      const y = 30 + 38 * Math.floor(cell / 7);
      const type = marked.has(cell) ? 'marked' : state.grid[cell] ? 'placed' : 'blank';
      pieces.push(piece('cell_' + cell, type, 'main', x, y, state.grid[cell]));
    }
    laneNames.forEach((name, slot) => {
      const [x, y] = slotOrigins[slot];
      const shown = name + (slot === state.bonus ? ' ★' : '');
      const vertical = slot >= 4;
      pieces.push(piece('tag_' + slot, slot === selected ? 'hot_tag' : 'tag', 'main',
        vertical ? 42 + x * 62 : 33, vertical ? 30 + y * 38 - 29 : 30 + y * 38,
        shown, {actions: available.has(slot) ? ['tap'] : []}));
    });
    state.market.forEach((word, index) => pieces.push(piece('word_' + word,
      choices.has(word) ? 'choice' : 'word', 'bank',
      75 + (index % 3) * 146, 18 + Math.floor(index / 3) * 34, word,
      {actions: choices.has(word) ? ['tap'] : []})));
    const controls = [];
    for (const slot of available) {
      if (slot < 0) controls.push(button('refresh', t('refresh')));
      else controls.push(button('slot_' + slot,
        t('lane', {lane: laneNames[slot], n: points(state, slot)})));
    }
    for (const word of choices) controls.push(button('play_' + word, word));
    const output = {
      scene: {pieces, labels, controls},
      local_state: {move_count: frame.move_count, slot: selected},
    };
    const move = options.find(option => option.slot === -1
      ? id === 'refresh'
      : option.slot === selected && (id === 'word_' + option.word || id === 'play_' + option.word));
    if (move) output.make_move = move;
    return output;
  },
};
