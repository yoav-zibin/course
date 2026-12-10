// The published rules expose a public prompt, a viewer-specific answer row,
// and the most recently completed round. Never use the current round to score.
function answerPairs(panel) {
  const answers = panel?.items || [];
  return answers.filter((_, index) => index % 2 === 0).map((seat, index) => ({
    chooser: seat.c === 4,
    answer: answers[2 * index + 1],
  }));
}

function wrapGiftText(text, width, limit) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/u)) {
    if (line && line.length + word.length + 1 > width) {
      lines.push(line);
      line = '';
    }
    const chunks = Array.from(word);
    while (chunks.length > width) lines.push(chunks.splice(0, width).join(''));
    const tail = chunks.join('');
    if (tail) line = line ? line + ' ' + tail : tail;
  }
  if (line) lines.push(line);
  return lines.slice(0, limit).map((part, index) =>
    part.length > width + 3 || (index === limit - 1 && lines.length > limit)
      ? part.slice(0, width - 1) + '…' : part);
}

const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => (strings[key] ?? key)
      .replace(/\{(\w+)\}/g, (token, arg) => String(values[arg] ?? token));
    const names = state.players.map(player => {
      const name = Array.from(player.name);
      return name.length > 14 ? name.slice(0, 13).join('') + '…' : player.name;
    });
    const panel = id => view.panels.find(item => item.id === id);
    const round = panel('round').items[0];
    const question = panel('round').items[1]?.k;
    const answers = answerPairs(panel('answers'));
    const chooser = answers.findIndex(item => item.chooser);
    const myAnswer = answers[state.my_player_index]?.answer.k;
    const done = view.over || state.status === 'over';
    const active = !done && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.cur &&
      (state.turn_of_player_indices || []).includes(view.cur);

    const scene = {pieces: [], targets: [], controls: [], labels: []};
    const addText = (id, text, x, y, size, color = '#fff6e9') => {
      scene.labels.push({id, text, x, y, font_size: size, color});
    };
    const addLines = (id, text, x, y, size, width, count, color) => {
      wrapGiftText(text, width, count).forEach((line, index) => {
        addText(id + '_' + index, line, x, y + index * (size + 2), size, color);
      });
    };
    const tile = (id, type, x, y, label) => {
      scene.pieces.push({id, type, board: 'table', position: {x, y}, aria_label: label, actions: []});
    };

    const heading = state.replay ? t('replay', state.replay) : t(round.k, round.p);
    addText('round', heading, 16, 12, 17, '#efca94');
    let status = t('over_none');
    if (done) {
      const winners = view.winners.map(seat => names[seat]);
      if (winners.length === 1) status = t('over_wins', {name: winners[0]});
      if (winners.length > 1) status = t('over_draw', {names: winners.join(', ')});
    } else if (active) {
      status = chooser === view.cur ? t('gift_choose') : t('gift_guess', {name: names[chooser]});
    } else if (chooser >= 0 && view.cur != null) {
      status = chooser === view.cur
        ? t('gift_wait_choose', {name: names[chooser]})
        : t('gift_wait_guess', {name: names[view.cur], chooser: names[chooser]});
    } else {
      status = t('waiting_for', {names: names[view.cur] ?? ''});
    }
    addLines('status', status, 16, 36, 21, 32, done ? 3 : 2);

    let move;
    if (!done && question) {
      addLines('question', t(question), 16, 91, 21, 32, 2);
      ['a', 'b'].forEach((suffix, option) => {
        const key = question.slice(0, -1) + suffix;
        const caption = t(key);
        const entry = active ? view.legal.find(legal => legal.k === key) : null;
        const locked = key === myAnswer;
        const label = locked ? t('gift_locked', {choice: caption}) : caption;
        const y = 158 + option * 58;
        tile('choice_' + option, entry ? 'choice_play' : locked ? 'choice_locked' : 'choice_wait', 200, y, label);
        addLines('choice_text_' + option, label, 29, y - 20, 18, 34, 2, '#231929');
        if (entry) {
          const id = 'pick_' + option;
          scene.targets.push({id, board: 'table', position: {x: 200, y}, aria_label: caption,
            color: '#ffe2a8', hit_area: {x: -184, y: -26, width: 368, height: 52}});
          if (event?.type === 'tap' && event.id === id) move = entry.move;
        }
      });
    }

    const scoreTop = done ? 121 : 258;
    const actingSeat = state.acting_for_player_index ?? state.my_player_index;
    names.slice(0, view.n).forEach((name, seat) => {
      const x = 16 + (seat % 2) * 188;
      const y = scoreTop + Math.floor(seat / 2) * 39;
      const player = seat === actingSeat ? t('player_you', {name}) : name;
      const score = String(view.scores[seat]);
      const highlighted = done ? view.winners.includes(seat) : seat === view.cur;
      tile('score_' + seat, highlighted ? 'score_focus' : 'score', x + 90, y + 17, player + ' · ' + score);
      addLines('player_' + seat, player, x + 8, y + 1, 14, 16, 2);
      addText('points_' + seat, score, x + 151, y + 6, 18, '#ffe0a5');
    });

    const recap = answerPairs(panel('recap'));
    const recapTop = scoreTop + 87;
    if (recap.length) {
      const previousChooser = recap.findIndex(item => item.chooser);
      const choice = recap[previousChooser].answer.k;
      const misses = recap.filter(item => item.answer.k !== choice).length;
      addText('recap_title', t(done ? 'gift_final_round' : 'recap_title'), 16, recapTop, 17, '#efca94');
      addLines('reveal', t('gift_reveal', {name: names[previousChooser], choice: t(choice), points: misses}),
        16, recapTop + 24, 18, 37, 2);
      recap.forEach((item, seat) => {
        if (item.chooser) return;
        const index = seat < previousChooser ? seat : seat - 1;
        const correct = item.answer.k === choice;
        addLines('result_' + seat, t(correct ? 'gift_correct' : 'gift_missed', {name: names[seat]}),
          16, recapTop + 70 + index * 24, 17, 42, 1, correct ? '#b8ecd6' : '#f3d9ce');
      });
    } else if (!done) {
      addLines('first_round_help', t('gift_scoring'), 16, recapTop, 18, 36, 4);
    }
    return {scene, ...(move ? {make_move: move} : {})};
  },
};
