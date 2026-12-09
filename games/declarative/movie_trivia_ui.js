function fill(text, values) {
  return text.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''));
}

function shorten(text, length) {
  const letters = Array.from(text);
  return letters.length > length ? letters.slice(0, length - 1).join('') + '…' : text;
}

function wrap(text, width) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    if (line && line.length + 1 + word.length > width) {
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
    const names = view.scores.map((_, seat) => shorten(m.players[seat]?.name || String(seat + 1), 16));
    const active = !over && !m.replay && m.status === 'ongoing' &&
      m.acting_for_player_index === view.seat && view.text_entry;
    const key = view.q_number + ':' + view.seat;
    let draft = active && previous?.key === key ? previous.draft : '';
    if (active && event?.type === 'change' && event.id === 'answer' && typeof event.value === 'string') {
      draft = Array.from(event.value).slice(0, 240).join('');
    }
    const submit = active && event?.type === 'tap' && event.id === 'submit';
    const empty = submit && !draft.trim();
    const labels = [];
    const pieces = [];
    const label = (id, text, x, y, font_size, color) => labels.push({id, text, x, y, font_size, color});
    const gold = '#f4cd83';
    const ivory = '#fff5de';
    const muted = '#b9c8dd';
    const turn = !over && m.status === 'ongoing';
    const status = over ? (!view.over ? s.ended
      : view.draw ? s.draw : fill(s.won, {name: names[view.winner]}))
      : active ? (empty ? s.placeholder : s.your_turn) : fill(s.waiting, {name: names[view.seat]});
    wrap(status, 34).slice(0, 2).forEach((line, i) =>
      label('status_' + i, line, 24, 15 + 26 * i, 22, empty ? '#ffc2aa' : active || over ? gold : ivory));

    if (!over && view.question) {
      const round = Math.floor((view.q_number - 1) / view.scores.length) + 1;
      label('progress', fill(s.question_label, {n: round, total: view.rounds}), 30, 87, 19, gold);
      wrap(view.question, 30).forEach((line, i) =>
        label('question_' + i, line, 30, 118 + 27 * i, 23, ivory));
    }

    view.scores.forEach((score, seat) => {
      const x = 29 + (seat % 2) * 220;
      const y = 242 + Math.floor(seat / 2) * 35;
      const highlighted = turn && seat === view.seat || over && seat === view.winner;
      label('player_' + seat, shorten(names[seat], 12), x, y, 18, highlighted ? gold : muted);
      label('score_' + seat, String(score), x + 164, y - 2, 22, ivory);
    });

    const humans = m.players.filter(player => player.kind === 'human');
    const history = humans.length === 1 && !m.replay
      ? view.history.filter(entry => entry.seat === humans[0].player_index)
      : view.history;
    const last = history[history.length - 1];
    if (last) {
      const y = over ? 98 : 337;
      pieces.push({id: 'result', type: last.correct ? 'right' : 'wrong', board: 'background',
        position: {x: 37, y: y + 10}, text: last.correct ? '✓' : '×', actions: []});
      const verdict = fill(last.correct ? s.correct : s.incorrect, {name: names[last.seat]});
      const verdictLines = wrap(verdict, 35);
      verdictLines.forEach((line, i) =>
        label('feedback_' + i, line, 59, y + 23 * i, 19, last.correct ? '#9adec5' : '#ffc2aa'));
      wrap(fill(s.revealed, {answer: last.right}), 35).forEach((line, i) =>
        label('solution_' + i, line, 59, y + 8 + 23 * (i + verdictLines.length), 19, ivory));
    }

    const controls = active ? [
      {id: 'answer', kind: 'text', label: s.placeholder, value: draft},
      {id: 'submit', kind: 'button', label: s.submit},
    ] : [];
    const output = {scene: {labels, pieces, controls}, local_state: {key, draft}};
    if (submit && !empty) {
      output.make_move = {answer: draft.trim()};
    }
    return output;
  },
};
