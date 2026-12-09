// Packaged with the source strings in WORDS.
const SUIT = {S: '♠', H: '♥', D: '♦', C: '♣'};
const face = card => card.slice(0, -1) + SUIT[card.slice(-1)];
const textOf = groups => groups.map(cards => cards.map(face).join(' ')).join('  /  ');

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const m = event ? message.state_changed : message;
    const v = m.view;
    const strings = {...WORDS, ...m.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, part) => args[part] ?? '');
    const names = m.players.map(p => Array.from(p.name).slice(0, 20).join(''));
    const over = m.status === 'over' || v.phase === 'over';
    const turn = m.turn_of_player_indices?.[0];
    const actor = m.acting_for_player_index;
    const active = !over && !m.replay && m.status === 'ongoing' && actor != null && actor === turn;
    const options = active ? v.board_options : [];
    const eats = options.filter(move => move.action === 'eat');
    const shows = options.filter(move => move.action === 'show');
    const key = m.move_count + ':' + actor + ':' + v.phase;
    let {selected, showIndex} = previous?.key === key ? previous : {selected: [], showIndex: 0};
    const tap = event?.type === 'tap' ? event.id : '';
    const cardTap = tap.startsWith('hand_') ? tap.slice(5) : '';
    const includes = (cards, subset) => subset.every(card => cards.includes(card));
    const matches = cards => eats.some(move => includes(move.cards, cards));
    if (active && v.phase === 'take' && v.hand.includes(cardTap) &&
        eats.some(move => move.cards.includes(cardTap))) {
      if (selected.includes(cardTap)) selected = selected.filter(card => card !== cardTap);
      else selected = matches([...selected, cardTap]) ? [...selected, cardTap] : [cardTap];
    }
    if (active && tap === 'clear') selected = [];
    if (active && tap === 'next_phoms' && shows.length > 1) showIndex = (showIndex + 1) % shows.length;
    const eat = eats.find(move => move.cards.length === selected.length && includes(move.cards, selected));
    const show = shows[showIndex];

    const scene = {pieces: [], targets: [], labels: [], controls: []};
    const commands = new Map();
    const label = (id, text, x, y, size = 19, color = '#f9eddb', width = 424) => {
      const font_size = Math.min(size, width / (Math.max(Array.from(text).length, 1) * 0.64));
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const button = (id, text, move) => {
      scene.controls.push({id, label: text, kind: 'button', ...(id === 'eat' && !move ? {disabled: true} : {})});
      if (move) commands.set(id, move);
    };
    const piece = (id, type, x, y, text) =>
      scene.pieces.push({id, type, board: 'main', position: {x, y}, text, actions: []});
    const card = (id, value, x, y, enabled = false, marked = false) => {
      const glyph = face(value);
      if (enabled || marked) piece('edge_' + id, marked ? 'selected' : 'available', x, y);
      piece('card_' + id, /[♥♦]$/.test(glyph) ? 'red' : 'dark', x, y, glyph);
      if (enabled) scene.targets.push({id, board: 'main', position: {x, y}, color: '#00000000',
        aria_label: t('play_card', {card: glyph}), hit_area: {x: -41, y: -42, width: 82, height: 84}});
    };

    const gold = '#f6cf87';
    const muted = '#b9dad1';
    label('round', t('round_info', {round: v.round}), 18, 14, 20, gold, 218);
    label('stock', t('stock_info', {count: v.stock_count}), 268, 14, 19, muted, 174);
    if (over) {
      label('status', t(v.win_reason === 'u' ? 'result_u' : 'wins_showdown', {name: names[v.winner]}), 18, 43, 25, gold);
    } else if (m.replay) {
      label('status', t('replay', m.replay), 18, 43, 22, gold);
    } else if (turn != null) {
      label('status', active ? t('meld_turn') : t('waiting_for', {names: names[turn]}), 18, 43, 25, gold);
    }

    if (v.last_discard) {
      const last = v.last_discard;
      const takenBy = v.eaten.findIndex(cards => cards.includes(last.card));
      const lastText = takenBy >= 0 ? t('last_eat', {name: names[takenBy]}) :
        t(v.discard_top ? 'last_play' : 'last_passed', {name: names[v.discard_top ? last.player : 1 - last.player]});
      label('last', lastText, 18, 100, 20, muted, 332);
      card('last', last.card, 400, 108, false, takenBy >= 0);
    } else {
      label('last', t('dealer_info', {name: names[v.dealer]}), 18, 100, 21, muted);
    }

    names.forEach((name, seat) => {
      const y = 158 + 72 * seat;
      const summary = v.junk ? t(v.mom[seat] ? 'score_mom' : 'score_points', {name, points: v.junk[seat]}) :
        t('seat_cards', {name, count: v.hand_counts[seat]});
      label('seat_' + seat, summary, 18, y, 21, seat === turn && !over ? gold : '#f9eddb');
      const heldEaten = v.eaten[seat].filter(card => !v.shown[seat].some(group => group.includes(card)));
      if (heldEaten.length) label('eaten_' + seat, t('taken_cards', {cards: heldEaten.map(face).join(' ')}), 18, y + 24, 17, muted);
      if (v.shown[seat].length) label('phoms_' + seat, textOf(v.shown[seat]), 18, y + 24, 19, muted);
    });

    if (over && v.junk) {
      const reason = v.mom[0] !== v.mom[1] ? 'reason_mom' :
        v.junk[0] === v.junk[1] ? 'reason_tie' : 'reason_points';
      label('reason', t(reason), 18, 302, 21, gold);
    }
    if (active && v.phase === 'take') {
      label('instruction', t(eat ? 'eat_ready' : eats.length ? 'pick_eat' : 'draw_only'), 18, 302, 21, gold);
      button('draw', t('draw_button'), options.find(move => move.action === 'draw'));
      button(eat ? 'eat_' + eat.cards.join('_') : 'eat', t('eat_button') + ' ' + face(v.discard_top), eat);
      if (selected.length) button('clear', t('meld_clear'));
    }
    if (active && v.phase === 'show') {
      label('instruction', t('show_now'), 18, 289, 20, gold);
      if (show) {
        label('arrangement', show.phoms.length ? textOf(show.phoms) : t('no_phoms'), 18, 314, 19, muted);
        button('show', t('show_button'), show);
      }
      if (shows.length > 1) button('next_phoms', t('next_phoms'));
    }
    if (active && v.phase === 'discard') {
      label('instruction', t(!v.last_discard ? 'first_discard' : 'discard_hint'), 18, 302, 21, gold);
    }

    if (v.hand.length && !(active && v.phase === 'show')) label('hand', t('hand_label'), 18, 335, 18, muted);
    v.hand.forEach((value, i) => {
      const id = 'hand_' + value;
      const discard = options.find(move => move.card === value);
      const enabled = Boolean(discard) || eats.some(move => move.cards.includes(value));
      const marked = selected.includes(value) || Boolean(show?.phoms.some(group => group.includes(value)));
      card(id, value, 52 + i % 5 * 89, 398 + Math.floor(i / 5) * 89, enabled, marked);
      if (discard) commands.set(id, discard);
    });

    const move = active ? commands.get(tap) : undefined;
    return {scene, local_state: {key, selected, showIndex}, ...(move ? {make_move: move} : {})};
  }
};
