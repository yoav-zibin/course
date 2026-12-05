const PATH_POINTS = [0, -4, -3, -2, 1, 2, 3, 6, 7, 10];
const SUITS = ['♣', '◆', '♠', '●', '✦'];
const suit = card => Math.floor(card / 11) % 5;
const face = card => SUITS[suit(card)] + (card % 11);

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const {view} = state;
    const event = message.event?.type === 'tap' ? message.event.id : null;
    const ended = state.status === 'over' || view.winners.length > 0;
    const active = !ended && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.seat;
    const key = state.move_count + ':' + view.seat;
    let selected = active && previous?.key === key && view.hand.includes(previous.selected)
      ? previous.selected : null;
    const picked = /^card_(\d+)$/.exec(event || '');
    if (active && picked && view.hand.includes(Number(picked[1]))) {
      const card = Number(picked[1]);
      selected = selected === card ? null : card;
    }

    const strings = {...WORDS, ...state.strings};
    const t = (id, args = {}) => strings[id].replace(/\{(\w+)\}/g, (_, k) => args[k]);
    const names = state.players.map(p => Array.from(p.name).slice(0, 12).join(''));
    const scene = {labels: [], pieces: [], controls: []};
    const label = (id, text, x, y, font_size = 17, color = '#f9f5e9') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text, aria_label, actions = [], selected = false) =>
      scene.pieces.push({id, type, board: 'main', position: {x, y}, text, aria_label, actions, selected});
    const stock = view.stock;
    const longPaths = view.paths.flat().filter(step => step >= 7).length;

    const winner = names[view.winners[0]];
    const status = ended
      ? view.winners.length > 1 ? t('board_draw') : winner ? t('winners', {names: winner}) : t('finished')
      : t(active ? 'your_turn' : 'turn', {name: names[view.seat]});
    label('status', status, 16, 12, 25, '#ffe0a1');
    const stockText = ended && view.winners.length
      ? t(longPaths >= 5 ? 'goal_end' : 'stock_end')
      : t('progress', {stock, paths: longPaths});
    label('progress', stockText, 16, 45);
    if (view.lastMove) {
      const {seat, card, played} = view.lastMove;
      label('feedback', t(played ? 'played' : 'discarded', {name: names[seat], card: face(card)}),
        16, 69, 18, '#d2ece0');
    }

    let move;
    if (!ended && view.hand.length) {
      const plays = new Set(view.choices.flatMap(choice => choice.play === undefined ? [] : [choice.play]));
      const canPlay = plays.has(selected);
      const heading = active
        ? selected === null ? t('pick_card') : t(canPlay ? 'pick_action' : 'discard_only', {card: face(selected)})
        : t('your_hand');
      label('hand', heading, 16, 99, 17);
      const hand = [...view.hand].sort((a, b) => suit(a) - suit(b) || a % 11 - b % 11 || a - b);
      hand.forEach((card, i) => {
        const discardOnly = active && !plays.has(card);
        piece('card_' + card, discardOnly ? 'blocked' : 'card_suit_' + suit(card),
          59 + 102 * (i % 4), 155 + 62 * Math.floor(i / 4), face(card),
          t(discardOnly ? 'discard_only' : 'card_choice', {card: face(card)}),
          active ? ['tap'] : [], card === selected);
      });
      if (active && selected !== null) {
        const card = face(selected);
        const actions = view.choices.filter(choice => choice.play === selected || choice.discard === selected);
        for (const choice of actions) {
          const id = choice.play === undefined ? 'discard' : 'play';
          scene.controls.push({id, kind: 'button', label: t(id === 'play' ? 'play_card' : 'discard', {card})});
          if (event === id || (id === 'play' && event === 'path_' + view.seat + '_' + suit(selected))) {
            move = choice;
          }
        }
      }
    }

    const firstRow = ended || !view.hand.length ? 110 : 261;
    view.paths.forEach((paths, i) => {
      const y = firstRow + i * 82;
      const points = paths.map((step, c) => PATH_POINTS[step] * (view.double[i] === c ? 2 : 1));
      label('seat_' + i, t('score', {name: names[i], points: points.reduce((a, b) => a + b, 0)}),
        16, y, 17, !ended && i === view.seat ? '#ffe0a1' : '#f9f5e9');
      paths.forEach((step, c) => {
        const top = step ? String(view.last[i][c]) + (view.dir[i][c] > 0 ? '↑' : view.dir[i][c] < 0 ? '↓' : '↕') : '–';
        const double = view.double[i] === c ? ' ×2' : '';
        const score = points[c] > 0 ? '+' + points[c] : String(points[c]);
        const detail = step + '/9 · ' + score;
        const id = 'path_' + i + '_' + c;
        const chosen = active && i === view.seat && selected !== null && suit(selected) === c &&
          view.choices.some(choice => choice.play === selected);
        piece(id, 'path_suit_' + c, 49 + 83 * c, y + 40, SUITS[c] + top + double,
          t('path_detail', {name: names[i], path: SUITS[c] + top + double, step, points: points[c]}),
          chosen ? ['tap'] : [], chosen);
        label(id + '_points', detail, 19 + 83 * c, y + 57, 15, '#d2ece0');
      });
    });
    return {scene, local_state: {key, selected: move ? null : selected}, ...(move ? {make_move: move} : {})};
  },
};
