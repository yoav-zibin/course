const WIDTH = 440;
const LEFT = 20;
const CARD_HEIGHT = 60;
const GOLD = '#ffe09e';
const LIGHT = '#fff8ef';
const MUTED = '#ead6e3';
const INK = '#241725';

// Approximate SVG text widths without depending on a DOM or browser fonts.
function glyphWidth(char) {
  if (/\p{Mark}/u.test(char)) return 0;
  if (/[ ilI.,:!'’]/u.test(char)) return 0.3;
  if (/[MW@]|[\u3000-\uffef]|\p{Extended_Pictographic}/u.test(char)) return 1;
  return 0.66;
}

function textWidth(text) {
  return Array.from(text).reduce((width, char) => width + glyphWidth(char), 0);
}

function shortName(name) {
  const chars = Array.from(name);
  if (textWidth(name) <= 8.1) return name;
  while (textWidth(chars.join('')) > 7.4) chars.pop();
  return chars.join('') + '…';
}

function wrap(text, width) {
  const lines = [];
  let line = '';
  for (const word of text.trim().split(/\s+/u)) {
    const chars = Array.from(word);
    if (line && textWidth(line + ' ' + word) > width) {
      lines.push(line);
      line = '';
    }
    let chunk = '';
    let used = 0;
    for (const char of chars) {
      const next = glyphWidth(char);
      if (chunk && used + next > width) {
        lines.push(chunk);
        chunk = '';
        used = 0;
      }
      chunk += char;
      used += next;
    }
    if (chunk) line = line ? line + ' ' + chunk : chunk;
  }
  if (line) lines.push(line);
  return lines;
}

const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) =>
      (strings[key] ?? key).replace(/\{(\w+)\}/g, (token, arg) => String(values[arg] ?? token));
    const scene = {pieces: [], labels: [], paths: []};
    const label = (id, text, x, y, size, color = LIGHT) =>
      scene.labels.push({id, text, x, y, font_size: size, color});
    const lines = (id, text, x, y, size, width, color) => {
      const wrapped = wrap(text, width / size);
      wrapped.forEach((line, i) => label(id + '-' + i, line, x, y + i * (size + 3), size, color));
      return y + wrapped.length * (size + 3);
    };
    const rule = (id, y) =>
      scene.paths.push({id, points: [{x: LEFT, y}, {x: WIDTH - LEFT, y}], width: 1, color: '#966b86'});

    if (!view) {
      label('waiting', t('waiting_platform'), LEFT, 20, 20);
      return {scene};
    }

    const panel = id => view.panels.find(entry => entry.id === id)?.items ?? [];
    const names = view.scores.map((_, seat) => shortName(state.players[seat]?.name || String(seat + 1)));
    const [round, question] = panel('round');
    const answers = panel('answers').filter((_, i) => i % 2 === 1);
    const viewer = state.my_player_index;
    const ownAnswer = answers[viewer]?.k;
    const answered = answers.filter(answer => answer.t !== '…').length;
    const done = view.over || state.status === 'over';
    const active = !done && !state.replay && state.status === 'ongoing' &&
      view.cur === state.acting_for_player_index && state.turn_of_player_indices?.includes(view.cur);
    const legal = active ? view.legal : [];
    const winners = view.winners.map(seat => names[seat]).join(', ');
    let status = t('waiting_platform');
    if (done) {
      if (view.winners.length === 1) status = t('over_wins', {name: winners});
      else if (winners) status = t('over_draw', {names: winners});
      else status = t('over_none');
    } else if (state.status === 'ongoing') {
      const name = names[view.cur];
      status = active ? t('vote_turn', {name}) : t('waiting_for', {names: name});
    }

    label('round', t(round.k, round.p), LEFT, 14, 17, GOLD);
    let y = lines('status', status, LEFT, 39, 21, 400, LIGHT) + 8;
    if (state.replay) y = lines('replay', t('replay', state.replay), LEFT, y, 16, 400, MUTED) + 4;

    names.forEach((name, seat) => {
      const focused = done ? view.winners.includes(seat) : seat === view.cur;
      const color = focused ? GOLD : MUTED;
      const scoreY = y + Math.floor(seat / 2) * 38;
      const x = LEFT + (seat % 2) * 206;
      const nameKey = viewer === seat ? 'player_you' : 'player_plain';
      lines('player-' + seat, t(nameKey, {name}), x, scoreY, 16, 164, color);
      label('score-' + seat, String(view.scores[seat]), x + 172, scoreY, 22, color);
    });
    y += Math.ceil(names.length / 2) * 38;
    rule('score-rule', y);
    y += 13;

    let move;
    if (!done && question) {
      y = lines('question', t(question.k), LEFT, y, 23, 400, LIGHT) + 6;
      for (let pick = 0; pick < 2; pick++) {
        const id = 'answer-' + pick;
        const option = question.k.slice(0, -1) + (pick === 0 ? 'a' : 'b');
        const text = t(option);
        const selected = ownAnswer === option;
        const choice = legal.find(entry => entry.move.pick === pick)?.move;
        const type = selected ? 'selected' : choice ? 'choice' : 'idle';
        const position = {x: WIDTH / 2, y: y + CARD_HEIGHT / 2};
        scene.pieces.push({id, type, board: 'table', position,
          aria_label: selected ? t('vote_selection', {answer: text}) : text,
          actions: choice ? ['tap'] : []});
        const lineCount = wrap(text, 345 / 21).length;
        lines(id + '-label', text, LEFT + 14, y + (CARD_HEIGHT - lineCount * 24) / 2, 21, 345, INK);
        if (selected) label(id + '-saved', '✓', WIDTH - LEFT - 28, y + 17, 23, INK);
        if (choice && event?.type === 'tap' && event.id === id) move = choice;
        y += CARD_HEIGHT + 8;
      }
      if (ownAnswer || active) {
        y = lines('feedback', t(ownAnswer ? 'vote_saved' : 'vote_private'), LEFT, y, 17, 400, LIGHT);
      }
      y = lines('progress', t('vote_progress', {count: answered, total: view.n}), LEFT, y, 17, 400, MUTED) + 9;
    }

    const revealed = panel('recap').filter((_, i) => i % 2 === 1);
    if (revealed.length) {
      if (!done) {
        rule('recap-rule', y);
        y += 11;
      }
      y = lines('recap-title', t(view.over ? 'vote_final' : 'recap_title'), LEFT, y, 19, 400, GOLD);
      const questionKey = revealed[0].k.slice(0, -1) + 'q';
      y = lines('recap-question', t(questionKey), LEFT, y, 17, 400, LIGHT) + 3;
      const a = revealed.filter(answer => answer.k.endsWith('a')).length;
      const b = revealed.length - a;
      const minority = a && b && a !== b ? (a < b ? 'a' : 'b') : null;
      const result = minority ? 'vote_minor_point' : a === b ? 'vote_tied' : 'vote_unanimous';
      y = lines('recap-result', t(result), LEFT, y, 17, 400, MUTED) + 5;
      revealed.forEach((answer, seat) => {
        const point = minority !== null && answer.k.endsWith(minority);
        const color = point ? GOLD : LIGHT;
        label('recap-voter-' + seat, names[seat], LEFT, y, 16, color);
        if (point) label('recap-point-' + seat, '+1', WIDTH - LEFT - 26, y, 18, GOLD);
        y = lines('recap-vote-' + seat, t(answer.k), 161, y, 17, 225, color) + 2;
      });
    } else if (!done) {
      lines('scoring', t('vote_goal'), LEFT, y + 4, 18, 400, MUTED);
    }

    return {scene, ...(move ? {make_move: move} : {})};
  },
};
