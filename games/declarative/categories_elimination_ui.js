const TOPIC_KEYS = {Animals: 'topic_animals', Foods: 'topic_foods', Countries: 'topic_countries'};
const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...SOURCE_STRINGS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => String(args[name] ?? ''));
    const name = (seat, max = 25) => {
      const value = state.players[seat]?.name || t('seat_name', {n: seat + 1});
      const letters = Array.from(value);
      return letters.length > max ? letters.slice(0, max - 1).join('') + '…' : value;
    };
    const scene = {labels: [], pieces: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#fff5e6') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const button = (id, label, disabled = false) =>
      scene.controls.push({id, label, kind: 'button', disabled});
    const winner = view.winners[0];
    const over = winner != null || state.status === 'over';
    const active = !over && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.seat;
    const key = view.seat + ':' + state.move_count;
    const sameTurn = active && previous?.key === key;
    let draft = sameTurn ? previous.draft ?? '' : '';
    let confirming = sameTurn && previous.confirming === true;
    const options = view.options;
    let move;

    if (active && event?.type === 'change' && event.id === 'word' && typeof event.value === 'string') {
      draft = Array.from(event.value).slice(0, 60).join('');
      confirming = false;
    }
    const normalize = word => word.trim().normalize('NFC').toLowerCase();
    const entered = options.find(word => normalize(word) === normalize(draft));
    const repeated = draft.trim() && view.used.find(word => normalize(word) === normalize(draft));
    if (active && event?.type === 'tap') {
      const option = options.find(word => 'word_' + word === event.id);
      if (!confirming && option) move = {word: option};
      if (!confirming && event.id === 'word_submit' && entered) move = {word: entered};
      if (event.id === 'pass_cancel') confirming = false;
      if (event.id === 'word_pass' && !confirming) {
        if (options.length) confirming = true;
        else move = {pass: true};
      }
      if (event.id === 'pass_confirm' && confirming) move = {pass: true};
    }

    label('status', winner != null ? t('board_wins', {name: name(winner)}) :
      over ? t('board_draw') : t('turn_name', {name: name(view.seat)}), 18, 12, 24, '#b9f0d9');
    const topicKey = TOPIC_KEYS[view.topic];
    label('prompt', t('topic_prompt', {
      topic: topicKey ? t(topicKey) : view.topic,
      letter: view.letter.toUpperCase()
    }), 18, 46, 30, '#ffe0a5');

    const last = view.last;
    if (last) {
      label('last', last.word ? t('last_word', {name: name(last.seat, 20), word: last.word}) :
        t('last_pass', {name: name(last.seat, 20)}), 18, 88, 19);
    }
    const hint = over ? t('match_done') :
      state.replay ? t('history_view') :
      !active && state.my_player_index != null && !view.alive.includes(state.my_player_index) ? t('out') :
      confirming ? t('pass_warning') :
      !options.length ? (active ? t('no_words') : t('none_left')) :
      active && repeated ? t('word_used', {word: repeated}) :
      active && draft.trim() && !entered ? t('word_unknown') :
      active ? t('choose_word', {n: options.length}) : t('words_left', {n: options.length});
    label('hint', hint, 18, 114, 20);

    if (!over) {
      options.forEach((word, i) => {
        const canTap = active && !confirming;
        scene.pieces.push({
          id: 'word_' + word, type: canTap ? 'word_tile' : 'word_readonly', board: 'main',
          position: {x: 83 + i % 3 * 147, y: 164 + Math.floor(i / 3) * 52},
          text: word, aria_label: word, actions: canTap ? ['tap'] : [],
        });
      });
    }
    state.players.forEach((player, seat) => {
      const stillIn = view.alive.includes(seat);
      const statusKey = winner === seat ? 'roster_winner' :
        !stillIn ? 'roster_out' : seat === view.seat && !over ? 'roster_turn' : 'roster_in';
      label('seat_' + seat, t(statusKey, {name: name(seat, 13)}), 18 + (seat % 2) * 221,
        358 + Math.floor(seat / 2) * 24, 18, stillIn ? '#c7f0e1' : '#e5c4b5');
    });

    if (active && confirming) {
      button('pass_cancel', t('keep_playing'));
      button('pass_confirm', t('eliminate_me'));
    } else if (active) {
      if (options.length) {
        scene.controls.push({id: 'word', kind: 'text', label: t('check_word'), value: draft});
        button('word_submit', t('word_submit'), !entered);
      }
      button('word_pass', t('pass_out'));
    }
    return {scene, local_state: {key, draft, confirming}, ...(move ? {make_move: move} : {})};
  },
};
