function fill(text, values) {
  return text.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''));
}

function shorten(text, length) {
  const chars = Array.from(text);
  return chars.length > length ? chars.slice(0, length - 1).join('') + '…' : text;
}

function wrap(text, width) {
  const lines = [];
  let line = '';
  for (const word of text.trim().split(/\s+/)) {
    const clipped = shorten(word, width);
    if (line && Array.from(line + ' ' + clipped).length > width) {
      lines.push(line);
      line = '';
    }
    line = line ? line + ' ' + clipped : clipped;
  }
  if (line) lines.push(line);
  return lines;
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const m = event ? message.state_changed : message;
    const view = m.view;
    const s = Object.assign({}, WORDS, m.strings);
    const over = view.over || m.status === 'over';
    const names = view.scores.map((_, seat) =>
      shorten(m.players[seat]?.name || String(seat + 1), 15));
    const active = !over && !m.replay && m.status === 'ongoing' &&
      m.acting_for_player_index === view.seat && view.text_entry;
    const key = view.q_number + ':' + view.seat;
    let draft = active && previous?.key === key ? previous.draft : '';
    let needsAnswer = active && previous?.key === key && previous.needsAnswer === true;
    if (active && event?.type === 'change' && event.id === 'answer' && typeof event.value === 'string') {
      draft = Array.from(event.value).slice(0, 240).join('');
      needsAnswer = false;
    }
    const submitted = active && event?.type === 'tap' && event.id === 'submit';
    if (submitted) needsAnswer = !draft.trim();

    const labels = [];
    const label = (id, text, x, y, font_size, color) => labels.push({id, text, x, y, font_size, color});
    const lines = (id, text, x, y, width, size, color) => {
      wrap(text, width).forEach((line, i) => label(id + '_' + i, line, x, y + (size + 4) * i, size, color));
    };
    const status = over
      ? !view.over ? s.ended : view.draw ? s.draw : fill(s.won, {name: names[view.winner]})
      : needsAnswer ? s.placeholder
        : active && m.local_play_mode !== 'pass' ? s.your_turn
          : fill(s.turn_for, {name: names[view.seat]});
    lines('status', status, 25, 14, 32, 24, needsAnswer ? '#ffc2aa' : '#97d5ce');
    if (!over && view.question) {
      label('progress', fill(s.question_label, {n: view.q_number, total: view.total}), 25, 83, 19, '#f4cd83');
      lines('question', view.question, 25, 113, 29, 27, '#fff5de');
    } else {
      lines('final', fill(s.final_score, {score: Math.max(...view.scores)}), 25, 91, 32, 28, '#f4cd83');
    }

    view.scores.forEach((score, seat) => {
      const x = 25 + (seat % 2) * 241;
      const y = 266 + Math.floor(seat / 2) * 31;
      const highlighted = view.over ? score === Math.max(...view.scores) : !over && seat === view.seat;
      label('player_' + seat, names[seat], x, y, 19, highlighted ? '#97d5ce' : '#e5eaf2');
      label('score_' + seat, String(score), x + 189, y, 20, '#f4cd83');
    });

    const latest = view.history[view.history.length - 1];
    // On a computer turn the opponent can answer before the human reads their result.
    const last = !over && !m.replay && m.local_play_mode === 'computer'
      ? view.history.slice().reverse().find(entry => entry.seat === m.my_player_index) || latest
      : latest;
    if (last) {
      const verdict = fill(last.correct ? s.correct_points : s.wrong_points, {name: names[last.seat]});
      lines('verdict', verdict, 25, 341, 43, 20, last.correct ? '#9adec5' : '#ffc2aa');
      lines('solution', fill(s.solution, {right: last.right}), 25, 389, 43, 19, '#fff5de');
    }
    const controls = active ? [
      {id: 'answer', kind: 'text', label: s.placeholder, value: draft},
      {id: 'submit', kind: 'button', label: s.submit},
    ] : [];
    const output = {scene: {pieces: [], labels, controls}, local_state: {key, draft, needsAnswer}};
    if (submitted && !needsAnswer) output.make_move = {answer: draft.trim()};
    return output;
  },
};
