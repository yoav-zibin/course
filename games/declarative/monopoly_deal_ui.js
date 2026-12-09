const NEED = [2, 2, 3, 3, 3, 3, 4, 4];
const PAGE_SIZE = 10;

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const tap = event?.type === 'tap' ? event.id : '';
    const t = (id, args = {}) => (state.strings?.[id] ?? WORDS[id])
      .replace(/\{(\w+)\}/g, (_, key) => args[key] ?? '');
    const colors = t('color_names').split('|');
    const names = state.players.map((player) => Array.from(player.name).slice(0, 12).join(''));
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      view.your_seat >= 0 && state.acting_for_player_index === turn && view.your_seat === turn;
    const options = active ? view.options : [];
    const key = state.move_count + ':' + view.your_seat + ':' + active;
    const hand = view.hand;
    let { page, selected } = previous?.key === key ? previous : { page: 0, selected: null };
    const lastPage = Math.max(0, Math.ceil(hand.length / PAGE_SIZE) - 1);
    if (tap === 'earlier' || tap === 'later') {
      page = Math.max(0, Math.min(lastPage, page + (tap === 'later' ? 1 : -1)));
      selected = null;
    }
    if (tap.startsWith('hand_')) {
      const index = Number(tap.slice(5));
      if (index >= page * PAGE_SIZE && index < (page + 1) * PAGE_SIZE &&
          options.some((move) => move.card === index)) {
        selected = selected === index ? null : index;
      }
    }

    const scene = { pieces: [], labels: [], controls: [], targets: [] };
    const commands = new Map();
    const label = (id, text, x, y, font_size, color = '#f8ead6') =>
      scene.labels.push({ id, text, x, y, font_size, color });
    const piece = (id, type, x, y, text) =>
      scene.pieces.push({ id, type, board: 'main', position: { x, y }, text, actions: [] });
    const target = (id, x, y, aria_label, width, height) =>
      scene.targets.push({ id, board: 'main', position: { x, y }, aria_label,
        hit_area: { x: -width / 2, y: -height / 2, width, height }, color: '#00000000' });
    const button = (id, text, move) => {
      scene.controls.push({ id, label: text, kind: 'button' });
      if (move) commands.set(id, move);
    };
    const money = (n) => t('money_label', { n });
    const cardName = (card) => card < 8 ? colors[card] : card < 20 ? money(card - 10) :
      t(card === 20 ? 'rent_word' : 'steal_word');

    const winner = view.winner;
    const finished = view.over || state.status === 'over';
    const status = view.over ? (winner == null ? t('collect_draw') : t('collect_wins', { name: names[winner] })) :
      finished ? t('ended') : active ? t('collect_turn') : t('collect_wait', { name: names[turn] ?? '' });
    label('status', status, 14, 10, 24, '#ffd486');
    const ending = view.over && (winner != null && view.sets[winner] >= 3 ? 'won_sets' :
      view.deck_left === 0 ? 'ended_deck' : 'ended_limit');
    label('stock', ending ? t(ending) : t('stock_goal', { n: view.deck_left }), 14, 40, 16, '#d1e7e2');

    const choices = options.filter((move) => move.card === selected);
    const card = selected == null ? null : hand[selected];
    const taking = card === 21 && choices.length > 0;
    names.forEach((name, index) => {
      const y = 64 + 65 * index;
      const current = !finished && turn === index;
      const bank = view.banks[index].reduce((sum, value) => sum + value, 0);
      label('name_' + index, current ? '▶ ' + name : name, 14, y, 18, current ? '#ffd486' : '#f8ead6');
      label('progress_' + index, t('collect_sets', { n: view.sets[index], cash: bank }), 177, y, 15, '#d1e7e2');
      const table = view.tables[index];
      colors.forEach((color, number) => {
        const owned = table.filter((entry) => entry === number).length;
        if (!owned) return;
        const x = 35 + 45.5 * number;
        const move = taking && choices.find((entry) => entry.target === index && table[entry.take] === number);
        if (move || owned >= NEED[number]) {
          piece('edge_' + index + '_' + number, move ? 'available' : 'complete', x, y + 41);
        }
        piece('property_' + index + '_' + number, 'dot_' + number, x, y + 41, owned + '/' + NEED[number]);
        if (move) {
          const id = 'take_' + index + '_' + move.take;
          target(id, x, y + 41, t('collect_take', { card: color, name }), 44, 42);
          commands.set(id, move);
        }
      });
    });

    let detailY = 69 + 65 * names.length;
    const last = view.last_play;
    if (last) {
      const action = last.card < 0 ? 'last_pass' : last.card < 8 ? 'last_property' :
        last.card < 20 ? 'last_bank' : last.card === 20 ? 'last_rent' : 'last_steal';
      label('last_play', t(action, { name: names[last.seat], card: cardName(last.property ?? last.card),
        cash: money(last.rent) }), 14, detailY, 16, '#d1e7e2');
      if (last.card === 21) {
        detailY += 20;
        label('last_source', t('last_from', { target: names[last.target] }), 14, detailY, 16, '#d1e7e2');
      }
    }

    if (active) {
      const hint = taking ? 'pick_property' : selected != null ? 'confirm_card' : 'pick_card';
      label('hint', t(hint), 14, detailY + 27, 17, '#ffd486');
    }
    if (hand.length) label('hand', t('hand_size', { n: hand.length }), 14, detailY + 53, 15);
    hand.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).forEach((value, offset) => {
      const index = page * PAGE_SIZE + offset;
      const x = 48 + (offset % 5) * 73.5;
      const y = detailY + 104 + Math.floor(offset / 5) * 73;
      const legal = options.some((move) => move.card === index);
      const type = value < 8 ? 'card_' + value : value < 20 ? 'money' : 'action';
      const symbol = value < 8 ? '◆' : value < 20 ? money(value - 10) : value === 20 ? '↗' : '⇄';
      if (legal) piece('highlight_' + index, selected === index ? 'selected' : 'playable', x, y);
      piece('card_' + index, type, x, y, symbol);
      if (value < 8 || value >= 20) {
        label('caption_' + index, cardName(value), x - 33, y + 25, 12);
      }
      if (legal) target('hand_' + index, x, y, cardName(value), 68, 50);
    });

    if (active) {
      if (choices.length && !taking) {
        const action = card < 8 ? 'place_property' : card < 20 ? 'bank_card' : 'charge_rent';
        button('play', t(action, { card: cardName(card) }), choices[0]);
      }
      const pass = options.find((move) => move.card === -1);
      if (pass) button('pass', t('pass_word'), pass);
    }
    if (page > 0) button('earlier', t('collect_previous'));
    if (page < lastPage) button('later', t('collect_more'));
    const move = commands.get(tap);
    return { scene, local_state: { key, page, selected }, ...(move ? { make_move: move } : {}) };
  },
};
