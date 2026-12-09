const COLORS = ['yellow', 'white', 'red', 'green', 'blue'];
const columnX = suit => 68 + 136 * suit;
const suitOf = card => Math.floor(card / 12);
const rankOf = card => card % 12 < 3 ? '×' : String(card % 12 - 1);

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const turn = state.turn_of_player_indices?.[0];
    const actor = state.acting_for_player_index;
    const over = state.status === 'over';
    const active = state.status === 'ongoing' && !state.replay && actor != null && actor === turn;
    const key = JSON.stringify([state.move_count, actor, v.phase]);
    let {selected, operation} = active && previous?.key === key ? previous : {selected: null, operation: null};
    const tap = active && event?.type === 'tap' ? event.id : '';
    const pick = /^exp_hand_(\d+)$/.exec(tap);
    if (v.phase === 'play' && pick && v.hand[+pick[1]] != null) {
      const card = v.hand[+pick[1]];
      selected = selected === card ? null : card;
      operation = null;
    }
    if (tap === 'exp_clear') {
      if (!operation) selected = null;
      operation = null;
    }

    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(({name}) => {
      const chars = Array.from(name);
      return chars.length > 16 ? chars.slice(0, 15).join('') + '…' : name;
    });
    const scene = {pieces: [], labels: [], controls: [], targets: []};
    const moves = new Map();
    const label = (id, text, x, y, font_size = 22, color = '#fff0d8') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text) =>
      scene.pieces.push({id, type, text, board: 'main', position: {x, y}, actions: []});
    const target = (id, x, y, width, height, aria_label, move) => {
      scene.targets.push({id, board: 'main', position: {x, y}, aria_label, color: '#00000000',
        hit_area: {x: -width / 2, y: -height / 2, width, height}});
      if (move) moves.set(id, move);
    };
    const button = (id, label, move) => {
      scene.controls.push({id, label, kind: 'button'});
      if (move) moves.set(id, move);
    };
    const cardName = card => t('card', {
      color: t(COLORS[suitOf(card)]).split('·')[0].trim(),
      rank: rankOf(card) === '×' ? t('wager') : rankOf(card),
    });
    const selectedSuit = selected == null ? -1 : suitOf(selected);
    const canPlay = selected != null && v.playable.includes(selected);
    if (v.phase === 'play' && !operation && selected != null) {
      if (tap === 'exp_play' && canPlay) operation = 'play';
      if (tap === 'exp_discard') operation = 'discard';
    }

    label('title', t('title'), 16, 8, 28);
    label('round', t('round', {round: v.round}), 500, 12, 22);
    let status;
    if (over) {
      status = v.phase !== 'over' ? t('ended') :
        v.winner >= 0 ? t('wins', {name: names[v.winner]}) : t('tie');
    } else if (state.replay) {
      status = t('replay');
    } else {
      status = names[turn] ? t('turn_player', {name: names[turn]}) : t('spectator');
    }
    label('status', status, 16, 43, 25, '#f8d993');
    if (!over) {
      let hint;
      if (v.phase === 'start') hint = t('start_phase');
      else if (v.phase === 'count') hint = t('count_offer', {name: names[v.offerFrom]});
      else if (operation || v.phase === 'draw') hint = t('draw_phase');
      else if (selected != null) hint = t(canPlay ? 'choose_destination' : 'discard_only');
      else hint = active ? t('select_card') : t('play_phase');
      label('phase', hint, 16, 76, 20);
    }

    const drawing = active && (v.phase === 'draw' || operation != null);
    const choosingDestination = active && v.phase === 'play' && selected != null && !operation;
    const canDraw = pile => drawing && (v.phase === 'draw' ? v.drawPiles.includes(pile) :
      pile === -1 || v.discardTops[pile] >= 0 && (operation !== 'discard' || pile !== selectedSuit));
    const drawMove = pile => v.phase === 'draw' ? {type: 'draw', pile} :
      {type: 'turn', operation, card: selected, pile};

    for (const [seat, name] of names.entries()) {
      const y = seat === 0 ? 169 : 421;
      label('name_' + seat, name, 16, y - 65, 24, seat === turn && !over ? '#f8d993' : '#fff0d8');
      label('total_' + seat, t('total_score', {score: v.scores[seat]}), 414, y - 63, 22);
      for (let suit = 0; suit < COLORS.length; suit++) {
        const x = columnX(suit);
        const canPlaceHere = choosingDestination && canPlay && v.seat === seat && selectedSuit === suit;
        if (canPlaceHere) piece('route_outline', 'destination', x, y);
        piece('route_' + seat + '_' + suit, 'pane_' + COLORS[suit], x, y);
        v.routes[seat][suit].forEach((card, i) => {
          piece('card_' + card, 'rank_' + COLORS[suit],
            x - 50 + i % 6 * 20, y - 25 + Math.floor(i / 6) * 22, rankOf(card));
        });
        label('points_' + seat + '_' + suit, String(v.routeScores[seat][suit]), x - 11, y + 18, 20, '#273b42');
        if (canPlaceHere) target('exp_play', x, y, 128, 85, t('play', {card: cardName(selected)}));
      }
    }

    label('discard_row', t('discards'), 16, 223, 22);
    COLORS.forEach((color, suit) => {
      const x = columnX(suit);
      const name = t(color).split('·')[0].trim();
      const card = v.discardTops[suit];
      const discardHere = choosingDestination && selectedSuit === suit;
      const drawHere = canDraw(suit);
      label('color_' + suit, name, x - 52, 252, 18);
      if (discardHere || drawHere) piece('pile_outline_' + suit, 'available', x, 309);
      piece(card < 0 ? 'empty_' + suit : 'card_' + card, card < 0 ? 'empty_card' : color,
        x, 309, card < 0 ? '—' : rankOf(card));
      if (discardHere) target('exp_discard', x, 309, 78, 82, t('discard', {card: cardName(selected)}));
      if (drawHere) target('exp_draw_' + suit, x, 309, 78, 82,
        t('draw_discard', {card: cardName(card)}), drawMove(suit));
    });

    if (operation) {
      label('draft', t(operation === 'play' ? 'play' : 'discard', {card: cardName(selected)}),
        16, 473, 22, '#f8d993');
    }
    label('stock', v.drawCount == null ? t('draw_hidden') : t('draw_count', {count: v.drawCount}), 304, 510, 20);
    if (canDraw(-1)) piece('deck_outline', 'available', 613, 516);
    piece('deck', 'empty_card', 613, 516, '▧');
    if (canDraw(-1)) target('exp_draw_deck', 613, 516, 78, 82, t('draw_deck'), drawMove(-1));

    if (v.hand.length) label('hand', t('hand'), 16, 526, 22);
    v.hand.forEach((card, index) => {
      const x = 52 + index * 80;
      const selectable = active && v.phase === 'play';
      if (card === selected || selectable && !operation) {
        piece('hand_outline_' + card, card === selected ? 'selected' : 'available', x, 591);
      }
      piece('card_' + card, COLORS[suitOf(card)], x, 591, rankOf(card));
      if (selectable) target('exp_hand_' + index, x, 591, 78, 82, cardName(card));
    });

    if (v.ledger.length) {
      label('ledger', t('ledger_order', {a: names[0], b: names[1]}), 16, 641, 20);
      v.ledger.forEach(([a, b], i) => label('ledger_' + i,
        t('round_score', {round: i + 1, a, b}), 16 + 220 * i, 669, 17));
    }
    if (active && (v.phase === 'start' || v.phase === 'count')) {
      v.actions.forEach((move, i) => {
        const caption = move.type === 'starter' ? t('starts', {name: state.players[move.seat].name}) :
          t(move.accept ? 'count_accept' : 'count_decline');
        button('exp_prompt_' + i, caption, move);
      });
    }
    if (active && v.canCount && selected == null) button('exp_count', t('count_request'), {type: 'count_request'});
    if (selected != null) button('exp_clear', t('cancel_choice'));
    const move = moves.get(tap);
    return {scene, local_state: {key, selected, operation}, ...(move ? {make_move: move} : {})};
  },
};
