function fill(text, values) {
  return text.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''));
}

function wrap(text, width, limit) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    if (line && line.length + 1 + word.length > width) {
      lines.push(line);
      line = '';
    }
    const clipped = word.length > width ? word.slice(0, width - 1) + '…' : word;
    line = line ? line + ' ' + clipped : clipped;
  }
  if (line) lines.push(line);
  if (lines.length > limit) lines[limit - 1] = lines[limit - 1].slice(0, width - 1) + '…';
  return lines.slice(0, limit);
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const m = event ? message.state_changed : message;
    const view = m.view;
    const s = Object.assign({}, WORDS, m.strings);
    const over = view.over || m.status === 'over';
    const names = view.scores.map((_, seat) => Array.from(m.players[seat]?.name || String(seat + 1)).slice(0, 16).join(''));
    const active = !over && !m.replay && m.status === 'ongoing' &&
      m.acting_for_player_index === view.seat && view.text_entry;
    const key = view.q_number + ':' + view.seat;
    let draft = active && previous?.key === key ? previous.draft : '';
    if (active && event?.type === 'change' && event.id === 'answer' && typeof event.value === 'string') {
      draft = Array.from(event.value).slice(0, 240).join('');
    }
    const submit = active && event?.type === 'tap' && event.id === 'submit' && draft.trim();
    const labels = [];
    const pieces = [];
    const label = (id, text, x, y, font_size, color) => labels.push({id, text, x, y, font_size, color});
    const status = over ? view.draw || view.winner == null ? s.draw : fill(s.won, {name: names[view.winner]})
      : active ? s.your_turn : fill(s.waiting, {name: names[view.seat]});
    label('title', s.title, 28, 20, 26, '#fff5de');
    label('status', status, 28, 54, 17, '#97d5ce');
    if (!over && view.question) {
      label('progress', fill(s.question_label, {n: view.q_number, total: view.total}), 40, 101, 16, '#f4cd83');
      wrap(view.question, 39, 4).forEach((line, i) => label('question_' + i, line, 40, 131 + 30 * i, 23, '#fff5de'));
    }
    view.scores.forEach((score, seat) => {
      const x = 38 + (seat % 2) * 264;
      const y = 294 + Math.floor(seat / 2) * 33;
      label('player_' + seat, names[seat], x, y, 16, '#e5eaf2');
      label('score_' + seat, String(score), x + 193, y, 20, '#f4cd83');
    });
    const last = view.history[view.history.length - 1];
    if (last) {
      pieces.push({id: 'result', type: last.correct ? 'right' : 'wrong', board: 'background',
        position: {x: 49, y: 393}, text: last.correct ? '✓' : '×', actions: []});
      const text = fill(last.correct ? s.hist_right : s.hist_wrong, {
        name: names[last.seat], answer: Array.from(last.answer).slice(0, 38).join(''), right: last.right,
      });
      wrap(text, 52, 3).forEach((line, i) =>
        label('feedback_' + i, line, 73, 382 + 20 * i, 16, last.correct ? '#9adec5' : '#ffc2aa'));
    }
    const controls = active ? [
      {id: 'answer', kind: 'text', label: s.placeholder, value: draft},
      {id: 'submit', kind: 'button', label: s.submit},
    ] : [];
    const output = {scene: {pieces, labels, controls}, local_state: {key, draft}};
    if (submit) output.make_move = {answer: draft.trim()};
    return output;
  },
};
