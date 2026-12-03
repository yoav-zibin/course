const laneNames = ['A1', 'A2', 'A3', 'A4', 'D1', 'D2', 'D3'];
const col = x => 47 + 73 * x;
const row = y => 20 + 39 * y;

const gameUI = {
  reduce(message, previous) {
    const frame = messageState(message);
    const state = frame.view || frame.state;
    const t = translate(frame);
    const options = canInteract(frame) ? state.legal : [];
    const available = new Set(options.map(option => option.slot));
    const canRefresh = available.has(-1);
    const id = tapped(message);
    let selected = previous?.move_count === frame.move_count ? previous.slot : null;
    if (!available.has(selected)) selected = null;
    const picked = laneNames.findIndex((_, slot) => id === 'tag_' + slot);
    if (picked >= 0 && available.has(picked)) selected = picked === selected ? null : picked;
    const choices = new Set(options.filter(move => move.slot === selected).map(move => move.word));
    const laneName = slot => laneNames[slot] + (slot === state.bonus ? ' ★' : '');

    const title = frame.status === 'over' && state.winner === null
      ? t('over') : status(state, t);
    const labels = [text('turn', title, 12, 7, 25)];
    state.scores.forEach((score, seat) => labels.push(text('score_' + seat,
      t('score', {n: seat + 1, count: score}), 12 + seat * 155, 37, 21,
      state.winner === seat || (frame.status === 'ongoing' && state.turn === seat) ? '#0b6350' : muted)));

    const last = state.last;
    if (last) {
      const values = {n: last.seat + 1, word: last.word, lane: laneNames[last.slot], count: last.points};
      labels.push(text('last', t(last.slot < 0 ? 'refreshed' : 'played', values), 12, 64, 18, muted));
    }

    let prompt;
    if (state.winner !== null) {
      prompt = t(state.filled.every(Boolean) ? 'full' : 'out_of_words');
    } else if (frame.replay) {
      prompt = t('history');
    } else if (canRefresh) {
      prompt = t('blocked');
    } else if (selected !== null) {
      prompt = t('choose_word', {lane: laneName(selected), n: points(state, selected)});
    } else if (options.length) {
      prompt = t('choose_lane');
    }
    if (prompt) labels.push(text('prompt', prompt, 12, 414, 20));
    labels.push(text('bank', t('bank', {n: state.remaining}), 12, 440, 18, muted));

    const pieces = [];
    const marked = new Set(selected === null ? [] : slots[selected]);
    const latest = new Set(last?.slot >= 0 ? slots[last.slot] : []);
    for (const cell of new Set(slots.flat())) {
      const letter = state.grid[cell];
      const type = marked.has(cell) ? (letter ? 'matched' : 'marked')
        : latest.has(cell) ? 'recent' : letter ? 'placed' : 'blank';
      pieces.push(piece('cell_' + cell, type, 'main', col(cell % 7), row(Math.floor(cell / 7)), letter,
        {actions: []}));
    }
    laneNames.forEach((_, slot) => {
      const [x, y] = slotOrigins[slot];
      const vertical = slot >= 4;
      const type = slot === selected ? 'hot_tag' : available.has(slot) ? 'open_tag'
        : state.filled[slot] ? 'filled_tag' : 'tag';
      const name = laneName(slot);
      pieces.push(piece('tag_' + slot, type, 'main', vertical ? col(x) : 43, vertical ? 20 : row(y),
        name, {selected: slot === selected, actions: available.has(slot) ? ['tap'] : [],
          aria_label: available.has(slot) ? t('lane', {lane: name, n: points(state, slot)}) : name}));
    });
    state.market.forEach((word, index) => pieces.push(piece('word_' + word,
      choices.has(word) ? 'choice' : selected === null ? 'word' : 'no_fit', 'bank',
      76 + (index % 3) * 154, 22 + Math.floor(index / 3) * 42, word,
      {actions: choices.has(word) ? ['tap'] : []})));

    const output = {
      scene: {pieces, labels, controls: canRefresh ? [button('refresh', t('refresh'))] : []},
      local_state: {move_count: frame.move_count, slot: selected},
    };
    const move = options.find(option => option.slot === -1 ? id === 'refresh'
      : option.slot === selected && id === 'word_' + option.word);
    if (move) output.make_move = move;
    return output;
  },
};
