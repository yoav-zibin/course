const MAX_WORDS = 10;
const POINTS = [0, 0, 0, 1, 1, 2, 3, 5, 11];

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => String(args[name] ?? ''));
    const names = state.players.map(player => Array.from(player.name).slice(0, 14).join(''));
    const over = view.over || state.status === 'over';
    const active = !over && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.seat;
    const totals = names.map(() => 0);
    for (const claim of view.claims) totals[claim.seat] += 1;
    const canClaim = active && totals[view.seat] < MAX_WORDS;
    const key = (state.move_count ?? 0) + ':' + view.seat;
    const priorDraft = canClaim && previous?.key === key ? previous : null;
    let draft = priorDraft?.draft ?? '';
    let picked = priorDraft?.picked ?? [];
    const rack = Array.from(view.letters);
    const button = (id, label) => ({id, label, kind: 'button'});
    const scene = {labels: [], targets: [], controls: [], pieces: []};
    const label = (id, text, x, y, font_size, color = '#fbefdc') =>
      scene.labels.push({id, text, x, y, font_size, color});

    function rackUsage(word) {
      const remaining = rack.map((letter, index) => picked.includes(index) ? null : letter);
      let fits = true;
      for (const letter of word.slice(picked.length)) {
        const index = remaining.indexOf(letter);
        if (index === -1) fits = false;
        else remaining[index] = null;
      }
      return {remaining, fits};
    }

    if (canClaim && event?.type === 'change' && event.id === 'word' && typeof event.value === 'string') {
      draft = Array.from(event.value.trim()).slice(0, 32).join('');
      picked = [];
    }
    if (canClaim && event?.type === 'tap') {
      if (event.id === 'word_clear') {
        draft = '';
        picked = [];
      }
      const typed = draft.toUpperCase();
      const {remaining, fits} = rackUsage(typed);
      const tile = rack.findIndex((_, index) => event.id === 'letter_' + index);
      if (tile >= 0 && fits && remaining[tile]) {
        picked = rack.flatMap((_, index) => remaining[index] === null || index === tile ? [index] : []);
        draft = typed + remaining[tile];
      }
    }

    const word = draft.toUpperCase();
    const {remaining, fits} = rackUsage(word);
    let feedback = t('rack_prompt');
    let validShape = false;
    if (word) {
      if (!fits) feedback = t('rack_letters_error');
      else if (word.length < 3) feedback = t('rack_length_error');
      else if (view.claims.some(claim => claim.word === word)) feedback = t('rack_duplicate');
      else if (!RACK_WORDS.has(word)) feedback = t('rack_dictionary');
      else {
        validShape = true;
        feedback = t('rack_value', {points: POINTS[word.length]});
      }
    }

    let status = t('board_wait', {name: names[view.seat]});
    if (active) status = t('board_turn');
    if (over) status = view.winner == null ? t('board_draw') :
      t('board_wins', {name: names[view.winner]});
    label('status', status, 16, 13, 24, '#b2e2d0');

    rack.forEach((letter, index) => {
      const used = remaining[index] === null;
      scene.pieces.push({
        id: 'letter_' + index, board: 'main', position: {x: 30 + 48 * index, y: 71},
        type: used ? 'used_letter' : 'letter', text: letter,
        actions: canClaim && fits && !used ? ['tap'] : [],
      });
    });
    if (canClaim) label('prompt', feedback, 16, 105, 17, validShape || !word ? '#fbefdc' : '#ffcfac');
    else if (active) label('prompt', t('rack_cap'), 16, 105, 17, '#ffdfac');
    else if (over) label('prompt', t('rack_final'), 16, 105, 17);

    view.scores.forEach((score, seat) => {
      const x = 16 + (seat % 2) * 188;
      const y = 136 + Math.floor(seat / 2) * 39;
      const highlighted = over ? view.winner === seat : view.seat === seat;
      const color = highlighted ? '#b2e2d0' : '#fbefdc';
      label('name_' + seat, names[seat], x, y, 16, color);
      label('score_' + seat, t('rack_score', {score, words: totals[seat]}), x, y + 17, 13, color);
    });

    const recent = view.claims.slice(-4).reverse();
    const passes = view.passes ?? 0;
    if (passes > 0) {
      const passer = over ? view.seat : (view.seat + names.length - 1) % names.length;
      label('last_pass', t('rack_passed', {name: names[passer], passes, total: names.length}), 16, 218, 16, '#ffdfac');
    }
    if (recent.length) {
      label('recent', t('word_recent'), 16, 244, 16, '#efd19a');
      recent.forEach((claim, index) =>
        label('recent_' + index, t('claim_line', {
          name: names[claim.seat], word: claim.word, points: claim.points,
        }), 16, 265 + 19 * index, 15));
    }

    if (canClaim) {
      scene.controls.push({id: 'word', kind: 'text', label: t('word_input'), value: draft});
      scene.controls.push(button('word_submit', t('submit')));
      if (draft) scene.controls.push(button('word_clear', t('rack_clear')));
    }
    if (active) scene.controls.push(button('word_pass', t('word_pass')));
    let move;
    if (active && event?.type === 'tap' && event.id === 'word_pass') move = {pass: true};
    if (canClaim && validShape && event?.type === 'tap' && event.id === 'word_submit') move = {word};
    return {scene, local_state: {key, draft, picked}, ...(move ? {make_move: move} : {})};
  },
};
