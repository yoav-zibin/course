const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';
const MISS_LIMIT = 6;

function fitName(name) {
  let width = 0;
  let shown = '';
  for (const letter of name || '') {
    width += letter.codePointAt(0) > 0x2ff ? 2 : 1;
    if (width > 20) return shown + '…';
    shown += letter;
  }
  return shown;
}

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const turn = state.turn_of_player_indices?.[0];
    const finished = Boolean(view.over || state.status === 'over');
    const active = !finished && state.status === 'ongoing' && !state.replay &&
      turn != null && state.acting_for_player_index === turn;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, field) => args[field] ?? token);
    const scene = {pieces: [], labels: []};
    const ink = '#fff3dd';
    const gold = '#f7d58a';
    const green = '#b7eccf';
    const red = '#ffc1b2';
    const name = seat => fitName(state.players?.[seat]?.name);
    const label = (id, text, x, y, font_size, color = ink) =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, details = {}) =>
      scene.pieces.push({id, board: 'main', type, position: {x, y}, actions: [], ...details});

    label('title', t('title'), 14, 9, 22);
    if (!view.revealed) {
      label('status', t(finished ? 'over' : 'waiting_platform'), 14, 37, 16);
      return {scene};
    }

    const winner = name(view.winner);
    const status = finished ? (winner ? t('wins', {name: winner}) : t('over')) :
      active ? t('pick_letter') : name(turn) ? t('turn_name', {name: name(turn)}) : t('waiting_platform');
    label('status', status, 14, 37, 16, active ? gold : ink);

    const word = Array.from(view.word || view.revealed);
    word.forEach((letter, index) => {
      const x = 178 + (index - (word.length - 1) / 2) * 33;
      const hidden = letter === '_';
      piece('letter_' + index, hidden ? 'blank' : 'revealed', x, 84, {text: hidden ? '–' : letter.toUpperCase()});
    });

    const guessed = view.guessed || [];
    const last = guessed[guessed.length - 1];
    const hit = letter => view.revealed.includes(letter);
    const misses = Array.isArray(view.wrong) ? view.wrong : [0, 0];
    if (finished && view.word) {
      const exhausted = misses.findIndex(count => count >= MISS_LIMIT);
      label('feedback', exhausted >= 0 ? t('six_misses', {name: name(exhausted)}) : t('word_solved'),
        14, 108, 15, exhausted >= 0 ? red : green);
    } else if (last) {
      label('feedback', t(hit(last) ? 'letter_hit' : 'letter_miss', {letter: last.toUpperCase()}),
        14, 108, 15, hit(last) ? green : red);
    }

    misses.forEach((count, seat) => {
      const y = 138 + seat * 26;
      const onTurn = !finished && seat === turn;
      if (onTurn) piece('turn_marker', 'turn_marker', 17, y + 9);
      const player = seat === state.my_player_index ? t('player_line_you', {name: name(seat)}) : name(seat);
      label('player_' + seat, player, 27, y, 12, onTurn ? gold : ink);
      label('misses_' + seat, count + '/' + MISS_LIMIT, 186, y, 14, count ? red : ink);
      for (let i = 0; i < MISS_LIMIT; i++) {
        piece('miss_' + seat + '_' + i, i < count ? 'miss' : 'pip', 228 + 20 * i, y + 9);
      }
    });

    let makeMove;
    for (const [index, letter] of Array.from(ALPHABET).entries()) {
      const id = 'guess_' + letter;
      const key = letter.toUpperCase();
      const used = guessed.includes(letter);
      const playable = active && !used;
      const type = used ? (hit(letter) ? 'hit_key' : 'miss_key') : playable ? 'key' : 'inactive_key';
      const text = used ? key + (hit(letter) ? '✓' : '×') : key;
      const accessible = used ? t(hit(letter) ? 'letter_hit' : 'letter_miss', {letter: key}) :
        playable ? t('guess_letter', {letter: key}) : key;
      piece(id, type, 28 + index % 7 * 50, 211 + Math.floor(index / 7) * 44, {
        text, aria_label: accessible, actions: playable ? ['tap'] : [],
      });
      if (playable && message.event?.type === 'tap' && message.event.id === id) makeMove = {guessLetter: letter};
    }
    return {scene, ...(makeMove ? {make_move: makeMove} : {})};
  },
};
