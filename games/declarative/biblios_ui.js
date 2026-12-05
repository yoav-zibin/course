const SYMBOLS = ['◆', '●', '▲', '■', '✦'];
const letter = card => String.fromCharCode(65 + Math.floor(card / SYMBOLS.length));
const face = card => SYMBOLS[card % SYMBOLS.length] + ' ' + (1 + Math.floor(card / SYMBOLS.length) % 3) + letter(card);

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const {view} = state;
    const ended = state.status === 'over' || view.scores !== null;
    const drafting = view.phase === 1;
    const active = !ended && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.seat && view.choices.length > 0;
    const event = message.event?.type === 'tap' ? message.event.id : null;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const names = Object.fromEntries(state.players.map(player =>
      [player.player_index, Array.from(player.name).slice(0, 12).join('')]));
    const scene = {labels: [], pieces: [], controls: []};
    let move;
    const label = (id, text, x, y, font_size = 18, color = '#fff7e6') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text, aria_label, choice) => {
      scene.pieces.push({
        id, type, board: 'table', position: {x, y}, text, aria_label,
        actions: choice ? ['tap'] : [],
      });
      if (choice && id === event) move = choice;
    };
    const card = (id, book, x, y, choice) => {
      const text = face(book);
      piece(id, 'book_' + book % SYMBOLS.length, x, y, text,
        choice ? t('pick_book', {card: text}) : text, choice);
    };

    const title = ended
      ? view.winners.length > 1 ? t('board_draw')
        : view.winners.length ? t('winners', {names: names[view.winners[0]]}) : t('finished')
      : t(active ? 'your_turn' : 'activity_turn', {name: names[view.seat]});
    label('status', title, 14, 10, 24, '#ffdf9f');
    if (!ended) {
      label('phase', drafting ? t('draft_round', {n: view.round + 1}) : t('lots_left', {n: view.lotsLeft}),
        14, 43);
    }

    if (view.lastMove) {
      const last = view.lastMove;
      label('feedback', t('last_' + last.kind, {
        name: names[last.seat], card: last.card === undefined ? '' : face(last.card), n: last.coins,
      }), 14, 71, 16, '#ccecdf');
    }

    if (ended) {
      label('prompt', t('final_scores'), 14, 108, 19, '#ffdf9f');
    } else if (drafting) {
      label('prompt', t(active ? 'tap_book' : 'draft_books'), 14, 108, 18);
      view.display.forEach((book, i) => card('card_' + book, book, 47 + 81 * i, 173,
        active ? view.choices.find(option => option.card === book) : null));
    } else {
      label('prompt', view.leader >= 0 ? t('high_bid', {name: names[view.leader], n: view.bid}) : t('no_bids'),
        14, 108);
      card('lot', view.lot, 370, 135);
      if (active) {
        const bids = view.choices.filter(option => option.bid !== undefined);
        label('bid_hint', t(bids.length ? 'tap_bid' : 'only_pass'), 14, 149, 16);
        bids.forEach((choice, i) => piece('bid_' + choice.bid, 'bid', 47 + 81 * (i % 5),
          203 + 49 * Math.floor(i / 5), String(choice.bid), t('bid', {number: choice.bid}), choice));
        const pass = view.choices.find(option => option.pass);
        if (pass) {
          scene.controls.push({id: 'pass', kind: 'button', label: t('pass')});
          if (event === 'pass') move = pass;
        }
      }
    }

    const rowsY = ended ? 145 : drafting ? 222 : 286;
    for (const [index, player] of state.players.entries()) {
      const seat = player.player_index;
      const name = names[seat];
      const current = !ended && view.seat === seat;
      const line = ended && view.scores
        ? t('score_row', {name, n: view.scores[seat]})
        : t(!drafting && view.passed[seat] ? 'passed_row' : 'coin_row', {name, n: view.cash[seat]});
      label('seat_' + seat, line, 14, rowsY + 24 * index, 17, current ? '#ffdf9f' : '#fff7e6');
    }

    const collectionY = rowsY + 24 * state.players.length + 10;
    if (ended && view.scores) {
      label('collection', t('category_winners'), 14, collectionY, 18);
      view.categoryWinners.forEach((seat, group) =>
        label('category_' + group, t('category_winner', {
          symbol: SYMBOLS[group], name: seat < 0 ? '–' : names[seat], n: seat < 0 ? 0 : view.market[group],
        }), 14, collectionY + 28 + 23 * group, 16));
    } else if (view.collection) {
      label('collection', t('your_totals'), 14, collectionY, 18);
      view.collection.totals.forEach((total, group) => {
        const tie = total ? letter(view.collection.earliest[group]) : '–';
        piece('total_' + group, 'book_' + group, 47 + 81 * group, collectionY + 54,
          SYMBOLS[group] + ' ' + total + tie, t('category_total', {symbol: SYMBOLS[group], n: total, tie}));
      });
    }
    return {scene, local_state: {}, ...(move ? {make_move: move} : {})};
  },
};
