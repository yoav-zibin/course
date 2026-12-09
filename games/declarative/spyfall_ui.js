const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view;
    const event = message.event;
    const tap = event?.type === 'tap' ? event.id : '';
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(player => player.name);
    const name = seat => {
      const letters = Array.from(names[seat] ?? '');
      return letters.length > 15 ? letters.slice(0, 14).join('') + '…' : letters.join('');
    };
    const place = location => {
      const index = LOCATIONS.indexOf(location);
      return index < 0 ? location : t('location_' + index);
    };
    const over = state.status === 'over' || view.over;
    const active = !over && state.status === 'ongoing' && !state.replay &&
      view.your_seat === view.seat && state.acting_for_player_index === view.seat;
    const hinting = view.phase === 'hint';
    const options = active ? view.options : [];
    const canGuess = active && !hinting && view.you_are_spy && view.text_entry;
    const key = [state.match_id, state.move_count, view.your_seat, view.seat, view.phase].join(':');
    const carry = active && key === previous?.key;
    let draft = carry && hinting ? previous.draft : '';
    let vote = carry ? previous.vote : null;
    let guess = carry && canGuess ? previous.guess : null;
    let page = carry && canGuess ? previous.page : null;
    let move;

    if (active && hinting && event?.type === 'change' && event.id === 'hint') {
      draft = String(event.value).trim();
    }
    const validHint = /^\S+$/u.test(draft) && Array.from(draft).length <= 40;
    if (active && hinting && tap === 'submit_hint' && validHint) move = {hint: draft};
    const pickedVote = options.find(option => tap === 'vote_' + option.vote);
    if (pickedVote && page === null) vote = pickedVote.vote;
    if (page === null && tap === 'confirm_vote') move = options.find(option => option.vote === vote);
    if (canGuess) {
      if (tap === 'open_guess') {
        page = 0;
        vote = null;
      } else if (tap === 'back_to_vote') {
        page = null;
        guess = null;
      } else if (page !== null) {
        const picked = LOCATIONS.findIndex((_, index) => tap === 'place_' + index);
        if (picked >= 0 && Math.floor(picked / 10) === page) guess = picked;
        if (tap === 'other_places') page = 1 - page;
        if (tap === 'confirm_guess' && guess !== null) move = {guess_location: LOCATIONS[guess]};
      }
    }

    const scene = {pieces: [], targets: [], labels: [], controls: []};
    const muted = '#c0d1de';
    const accent = '#ffcf8d';
    const label = (id, text, x, y, size = 21, color = '#f0f5fa', width = 416) => {
      const units = Array.from(text).reduce((sum, char) => sum + (/^[\x00-\x7F]$/.test(char) ? 0.9 : 1.15), 0);
      scene.labels.push({id, text, x, y, font_size: Math.min(size, width / Math.max(1, units)), color});
    };
    const piece = (id, type, x, y) =>
      scene.pieces.push({id, type, board: 'main', position: {x, y}, actions: []});
    const button = (id, text, disabled = false) =>
      scene.controls.push({id, label: text, kind: 'button', disabled});

    if (page !== null) {
      label('phase', t('guess_heading'), 22, 12, 27);
      label('status', t('guess_prompt'), 22, 47, 21, accent);
      label('places_page', t('places_page', {n: page + 1}), 22, 77, 18, muted);
      LOCATIONS.slice(page * 10, page * 10 + 10).forEach((location, offset) => {
        const index = page * 10 + offset;
        const x = 121 + offset % 2 * 218;
        const y = 128 + Math.floor(offset / 2) * 64;
        const id = 'place_' + index;
        const caption = place(location);
        piece('card_' + index, guess === index ? 'place_selected' : 'place', x, y);
        label('location_' + index, (guess === index ? '✓ ' : '') + caption,
          x - 91, y - 13, 21, '#f0f5fa', 182);
        scene.targets.push({id, board: 'main', position: {x, y}, aria_label: caption,
          hit_area: {x: -103, y: -26, width: 206, height: 52}, color: '#00000000'});
      });
      button('other_places', t('places_page', {n: 2 - page}));
      button('back_to_vote', t('back_to_vote'));
      if (guess !== null) button('confirm_guess', t('confirm_guess', {loc: place(LOCATIONS[guess])}));
    } else {
      const tally = names.map((_, seat) => view.votes.filter(ballot => ballot.vote === seat).length);
      const last = view.votes[view.votes.length - 1];
      const guessed = last?.guess !== undefined;
      const high = Math.max(...tally);
      const tied = tally.filter(count => count === high).length > 1;
      const finished = view.over && view.spy !== null;
      let feedback = '';

      if (finished) {
        label('phase', t(view.spy_won ? 'spy_wins' : 'group_wins'), 22, 12, 27);
        label('status', t('spy_reveal', {name: name(view.spy)}), 22, 46, 22, accent);
        label('role', t('location_reveal', {loc: place(view.location)}), 22, 77, 22);
        feedback = guessed ? t(view.spy_won ? 'guess_right' : 'guess_wrong', {loc: place(last.guess)}) :
          t(!view.spy_won ? 'caught_by_vote' : tied ? 'vote_tied' : 'wrong_suspect');
      } else if (over) {
        label('phase', t('round_over'), 22, 12, 27);
      } else {
        const phase = hinting ? t('hint_round', {n: 1 + Math.floor(view.hints.length / names.length)}) : t('vote_phase');
        label('phase', phase, 22, 12, 27);
        label('status', active ? t('your_turn') : t('turn_name', {name: name(view.seat)}), 22, 46, 22, accent);
        if (view.your_seat >= 0) {
          label('role', view.you_are_spy ? t('you_are_spy') : t('your_location', {loc: place(view.your_location)}), 22, 77, 22);
        }
        if (active && hinting) {
          feedback = t(draft && !validHint ? 'hint_invalid' : view.you_are_spy ? 'spy_hint_prompt' : 'hint_prompt');
        } else if (active && !hinting && vote === null) {
          feedback = t(canGuess ? 'spy_vote_prompt' : 'vote_prompt');
        }
      }

      label('first_hints', t('hint_column', {n: 1}), 26, 151, 18, muted, 190);
      label('second_hints', t('hint_column', {n: 2}), 230, 151, 18, muted, 142);
      if (!hinting) label('vote_column', t('votes'), 365, 151, 18, muted, 70);
      for (let seat = 0; seat < names.length; seat++) {
        const y = 203 + seat * 66;
        const type = vote === seat ? 'chosen' : !over && seat === view.seat ? 'current' : 'row';
        piece('seat_' + seat, type, 230, y);
        const actor = !over && seat === view.seat ? '▶ ' : '';
        label('name_' + seat, actor + (seat + 1) + ' · ' + name(seat), 26, y - 24, 20, '#f0f5fa', 334);
        const hints = view.hints.filter(hint => hint.seat === seat);
        for (let round = 0; round < 2; round++) {
          const word = hints[round]?.word ?? '–';
          const letters = Array.from(word);
          const lines = letters.length <= 16 ? [word] :
            [letters.slice(0, 14), letters.slice(14, 28), letters.slice(28)]
              .filter(line => line.length).map(line => line.join(''));
          lines.forEach((line, index) => label('hint_' + seat + '_' + round + '_' + index,
            line, round === 0 ? 26 : 230, y - 5 + index * 14,
            lines.length > 1 ? 15 : 20, hints[round] ? accent : muted, 190));
        }
        if (!hinting) label('tally_' + seat, String(tally[seat]), 398, y - 24, 20);
      }
      if (!hinting && last?.vote !== undefined && !finished) {
        label('last_vote', t('vote_line', {name: name(last.seat), target: name(last.vote)}), 22, 442, 20, muted);
      }
      if (feedback) label('feedback', feedback, 22, 111, 20, draft && !validHint ? '#ffab9b' : muted);

      if (active && hinting) {
        scene.controls.push({id: 'hint', kind: 'text', label: t('placeholder_hint'), value: draft});
        button('submit_hint', t('submit_hint'), !validHint);
      }
      for (const option of options) {
        const caption = t('vote_for', {name: names[option.vote]});
        button('vote_' + option.vote, (vote === option.vote ? '✓ ' : '') + caption);
      }
      if (vote !== null) button('confirm_vote', t('confirm_vote', {name: names[vote]}));
      if (canGuess) button('open_guess', t('guess_heading'));
    }
    return {scene, local_state: {key, draft, vote, page, guess}, ...(move ? {make_move: move} : {})};
  },
};
