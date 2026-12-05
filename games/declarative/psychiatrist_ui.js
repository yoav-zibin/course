// The rules expose the viewer's own live answer and reveal all picks after a round.
function roundPicks(panel) {
  const items = panel?.items || [];
  return items.filter((_, index) => index % 2 === 0).map((seat, index) => ({
    psychiatrist: seat.c === 4,
    answer: items[index * 2 + 1],
  }));
}

function wrapped(text, width) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/u)) {
    const letters = Array.from(word);
    if (line && line.length + letters.length + 1 > width) {
      lines.push(line);
      line = '';
    }
    while (letters.length > width) lines.push(letters.splice(0, width).join(''));
    if (letters.length) line = line ? line + ' ' + letters.join('') : letters.join('');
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
    const t = (key, values = {}) => (strings[key] ?? key).replace(/\{(\w+)\}/g,
      (token, arg) => String(values[arg] ?? token));
    const names = state.players.slice(0, view.n).map(({name}) => {
      const letters = Array.from(name);
      return letters.length > 16 ? letters.slice(0, 15).join('') + '…' : name;
    });
    const panel = id => view.panels.find(item => item.id === id);
    const [round, question] = panel('round').items;
    const picks = roundPicks(panel('answers'));
    const guesser = picks.findIndex(pick => pick.psychiatrist);
    const done = view.over || state.status === 'over';
    const turn = state.turn_of_player_indices || [];
    const active = !done && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.cur && turn.includes(view.cur);
    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};

    const lines = (id, value, x, y, size, width, limit, color = '#fff4e8') => {
      const rows = wrapped(value, width);
      if (rows.length > limit) rows[limit - 1] = rows[limit - 1].slice(0, width - 1) + '…';
      rows.slice(0, limit).forEach((content, index) => scene.labels.push({
        id: id + '_' + index, text: content, x, y: y + index * (size + 2), font_size: size, color,
      }));
    };
    const tile = (id, type, x, y, aria_label) => scene.pieces.push({
      id, type, board: 'table', position: {x, y}, aria_label, actions: [],
    });

    const heading = state.replay ? t('replay', state.replay) : t(round.k, round.p);
    lines('round', heading, 16, 9, 16, 45, 2, '#f3cd8e');
    let status = t('over_none');
    if (done) {
      const winners = view.winners.map(seat => names[seat]);
      if (winners.length === 1) status = t('over_wins', {name: winners[0]});
      if (winners.length > 1) status = t('psych_shared_win', {names: winners.join(', ')});
    } else if (active) {
      status = t(view.cur === guesser ? 'psych_guess' : 'psych_vote');
    } else if (turn.length && view.cur != null) {
      status = t(view.cur === guesser ? 'psych_wait_guess' : 'psych_wait_vote',
        {name: names[view.cur]});
    }
    lines('status', status, 16, 47, 21, 33, done ? 4 : 2);

    let move;
    if (!done && question) {
      lines('question', t(question.k), 16, 97, 21, 33, 2);
      const ownPick = picks[state.my_player_index]?.answer.k;
      ['a', 'b'].forEach((suffix, index) => {
        const key = question.k.slice(0, -1) + suffix;
        const caption = t(key);
        const entry = active ? view.legal.find(legal => legal.k === key) : null;
        const locked = key === ownPick;
        const label = locked ? t('psych_locked', {choice: caption}) : caption;
        const id = 'pick_' + index;
        const y = 171 + index * 55;
        tile(id + '_card', entry ? 'choice_play' : locked ? 'choice_locked' : 'choice_wait', 200, y, label);
        lines(id + '_text', label, 28, y - 20, 18, 35, 2, '#241a28');
        if (entry) {
          scene.targets.push({id, board: 'table', position: {x: 200, y}, aria_label: caption,
            color: '#ffe2a8', hit_area: {x: -184, y: -25, width: 368, height: 50}});
          if (event?.type === 'tap' && event.id === id) move = entry.move;
        }
      });

      const votes = picks.filter(pick => !pick.psychiatrist && pick.answer.t !== '…').length;
      lines('guesser', t('psych_role', {name: names[guesser]}), 16, 253, 16, 46, 1, '#f3cd8e');
      lines('votes', t('psych_votes', {count: votes, total: view.n - 1}), 16, 274, 16, 46, 1, '#b8ecd6');
    }

    const scoreTop = done ? 155 : 298;
    names.forEach((name, seat) => {
      const x = 16 + (seat % 2) * 188;
      const y = scoreTop + Math.floor(seat / 2) * 35;
      const score = view.scores[seat];
      const highlighted = done ? view.winners.includes(seat) : seat === view.cur;
      const card = t('player_score', {name, score});
      tile('score_' + seat, highlighted ? 'score_focus' : 'score', x + 90, y + 16, card);
      lines('player_' + seat, name, x + 8, y + 7, 15, 16, 1);
      lines('points_' + seat, String(score), x + 157, y + 5, 19, 2, 1, '#ffe0a5');
    });

    const recap = roundPicks(panel('recap'));
    const recapTop = scoreTop + 76;
    if (recap.length) {
      const previousGuesser = recap.findIndex(pick => pick.psychiatrist);
      const choice = recap[previousGuesser].answer.k;
      const voters = recap.filter(pick => !pick.psychiatrist);
      const matches = voters.filter(pick => pick.answer.k === choice).length;
      const result = matches * 2 === voters.length ? 'psych_tied'
        : matches * 2 > voters.length ? 'psych_correct' : 'psych_missed';
      const alternative = choice.slice(0, -1) + (choice.endsWith('a') ? 'b' : 'a');
      lines('recap_title', t('recap_title'), 16, recapTop, 17, 43, 1, '#f3cd8e');
      lines('recap_guess', t('psych_guessed', {name: names[previousGuesser], choice: t(choice)}),
        16, recapTop + 23, 18, 39, 2);
      lines('recap_votes', t('psych_tally', {
        choice: t(choice), matches, alternative: t(alternative), others: voters.length - matches,
      }), 16, recapTop + 65, 16, 43, 2);
      lines('recap_score', t(result), 16, recapTop + 103, 17, 43, 1,
        result === 'psych_missed' ? '#ffd5ca' : '#b8ecd6');
    } else if (!done) {
      lines('help', t('psych_help'), 16, recapTop, 17, 40, 4);
    }

    return {scene, ...(move ? {make_move: move} : {})};
  },
};
