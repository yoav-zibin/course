function fill(template, values) {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(values[key]));
}

function shorten(text, max) {
  const chars = Array.from(text);
  return chars.length <= max ? text : chars.slice(0, max - 1).join('') + '…';
}

function wrapQuestion(text) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line.length + word.length + 1 > 32) {
      lines.push(line);
      line = '';
    }
    line = line ? line + ' ' + word : word;
  }
  if (line) lines.push(line);
  return lines;
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const m = event ? message.state_changed : message;
    const view = m.view;
    const s = {...WORDS, ...m.strings};
    const over = view.over || m.status === 'over';
    const active = !over && !m.replay && m.status === 'ongoing' &&
      m.acting_for_player_index === view.seat && view.text_entry;
    const names = view.scores.map((_, seat) =>
      shorten(m.players[seat]?.name || String(seat + 1), 13));
    const key = view.history.length + ':' + view.seat;
    let draft = active && previous?.key === key ? previous.draft : '';
    let empty = active && previous?.key === key && previous.empty === true;
    if (active && event?.type === 'change' && event.id === 'answer' && typeof event.value === 'string') {
      draft = Array.from(event.value).slice(0, 240).join('');
      empty = false;
    }
    const submitting = active && event?.type === 'tap' && event.id === 'submit';
    if (submitting) empty = !draft.trim();

    const labels = [];
    const pieces = [];
    const label = (id, text, x, y, font_size, color = '#fff5de') =>
      labels.push({id, text, x, y, font_size, color});

    let status = fill(active ? s.your_turn : s.waiting, {name: names[view.seat]});
    if (over) {
      status = view.winner != null ? fill(s.won, {name: names[view.winner]})
        : view.draw ? s.draw : s.ended;
    } else if (empty) {
      status = s.empty_answer;
    }
    label('status', status, 24, 14, 23, empty ? '#ffc2aa' : '#97d5ce');
    if (!over && view.question) {
      const round = Math.floor((view.q_number - 1) / view.scores.length) + 1;
      label('progress', fill(s.round, {n: round, total: view.rounds}), 25, 60, 19, '#f4cd83');
      label('language', s.english_questions, 235, 62, 16, '#e5eaf2');
      wrapQuestion(view.question).forEach((line, i) =>
        label('question_' + i, line, 25, 89 + 31 * i, 27));
    } else {
      label('standings', s.final_scores, 25, 128, 24);
    }

    view.scores.forEach((score, seat) => {
      const x = 29 + (seat % 2) * 223;
      const y = 205 + Math.floor(seat / 2) * 33;
      const highlighted = over ? seat === view.winner : seat === view.seat;
      label('player_' + seat, shorten(names[seat], 8), x, y, 19, highlighted ? '#97d5ce' : '#fff5de');
      label('score_' + seat, String(score), x + 161, y, 21, '#f4cd83');
    });

    const last = view.history[view.history.length - 1];
    if (last) {
      const color = last.correct ? '#9adec5' : '#ffc2aa';
      pieces.push({id: 'result', type: last.correct ? 'right' : 'wrong', board: 'background',
        position: {x: 32, y: 292}, text: last.correct ? '✓' : '×', actions: []});
      label('feedback', fill(last.correct ? s.correct : s.incorrect, {name: names[last.seat]}),
        51, 282, 20, color);
      label('submitted', fill(s.submitted, {answer: shorten(last.answer, 28)}),
        25, 310, 18, '#e5eaf2');
      label('solution', fill(s.solution, {answer: last.right}), 25, 334, 20);
    }

    const controls = active ? [
      {id: 'answer', kind: 'text', label: s.placeholder, value: draft},
      {id: 'submit', kind: 'button', label: s.submit},
    ] : [];
    const output = {scene: {pieces, labels, controls}, local_state: {key, draft, empty}};
    if (submitting && !empty) output.make_move = {answer: draft.trim()};
    return output;
  },
};
