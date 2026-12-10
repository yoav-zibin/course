const SUITS = '♣♦♥♠';
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

function face(card) {
  return card >= 52 ? '★' : RANKS[card % 13] + SUITS[Math.floor(card / 13)];
}

function handTotal(cards) {
  return cards.reduce((total, card) => total + (card >= 52 ? 0 : Math.min(card % 13 + 1, 10)), 0);
}

function startsWith(cards, picked) {
  return picked.every((card, index) => cards[index] === card);
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const tap = event?.type === 'tap' ? event.id : '';
    const turn = state.turn_of_player_indices?.[0];
    const acting = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && acting != null && acting === turn;
    const seat = active ? acting : state.my_player_index;
    const names = state.players.map(player => {
      const chars = Array.from(player.name);
      return chars.length > 14 ? chars.slice(0, 13).join('') + '…' : player.name;
    });
    const hand = view.hands[seat] ?? [];
    const plays = active ? view.board_options.filter(move => move.type === 'play') : [];
    const key = state.move_count + ':' + seat;
    let picked = active && previous?.key === key ? previous.picked : [];

    if (tap === 'meld_clear') picked = [];
    const cardIndex = /^meld_hand_(\d+)$/.exec(tap);
    if (cardIndex && active) {
      const card = hand[Number(cardIndex[1])];
      const index = picked.indexOf(card);
      if (index >= 0) {
        picked = picked.slice(0, index);
      } else if (plays.some(move => startsWith(move.cards, [...picked, card]))) {
        picked = [...picked, card];
      }
    }

    const scene = {pieces: [], labels: [], controls: [], targets: []};
    const commands = new Map();
    const gold = '#ffda91';
    const pale = '#e3f2eb';
    const label = (id, text, x, y, size = 21, color = pale) =>
      scene.labels.push({id, text, x, y, font_size: size, color});
    const button = (id, text, move) => {
      scene.controls.push({id, label: text, kind: 'button'});
      if (move) commands.set(id, move);
    };
    const piece = (id, type, position, text) =>
      scene.pieces.push({id, type, board: 'main', position, text, actions: []});
    const drawCard = (id, card, index, y, {tapLabel, selected = false} = {}) => {
      const position = {x: 47 + index * 84, y};
      const text = face(card);
      if (tapLabel) piece('edge_' + id, selected ? 'selected' : 'available', position);
      piece('card_' + id, /[♥♦]$/.test(text) ? 'red' : 'dark', position, text);
      if (tapLabel) {
        scene.targets.push({id, board: 'main', position, color: '#00000000', aria_label: tapLabel,
          hit_area: {x: -39, y: -38, width: 78, height: 76}});
      }
    };

    label('round', t('limit', {round: view.round}), 14, 9, 22, gold);
    const revealed = view.phase !== 'play';
    if (revealed) {
      const winner = view.winners[0];
      const result = view.over
        ? t('win', {name: names[winner]})
        : t('round_end', {round: view.round});
      label('status', result, 14, 38, 24);
      label('call_result', t(view.outcome === 'asaf' ? 'asaf_result' : 'yaniv_result',
        {name: names[view.caller]}), 14, 76, 19, gold);
      view.hands.forEach((cards, index) => {
        const y = 119 + index * 143;
        label('name_' + index, names[index], 14, y, 22);
        label('round_score_' + index, t('round_score', {
          hand: view.totals[index], added: view.round_points[index], total: view.scores[index],
        }), 14, y + 27, 19);
        cards.forEach((card, column) => drawCard('reveal_' + index + '_' + column, card, column, y + 89));
      });
      if (active && view.can_next) button('next', t('next'), {type: 'next'});
    } else {
      const status = state.replay ? t('replay', state.replay)
        : active ? t('your_turn', {name: names[turn]})
        : turn == null ? t('loading') : t('waiting', {name: names[turn]});
      label('status', status, 14, 38, 24);
      names.forEach((name, index) => {
        label('seat_' + index, name + ' · ' + t('seat_status', {
          count: view.counts[index], points: view.scores[index],
        }), 14, 76 + index * 27, 18, turn === index ? gold : pale);
      });

      const completed = plays.filter(move => move.cards.length === picked.length && startsWith(move.cards, picked));
      label('pile', t('discard'), 14, 141, 21);
      label('stock', t('stock', {count: view.stock_count}), 276, 141, 19);
      view.last.forEach((card, index) => {
        const move = completed.find(option => option.take === card);
        const id = 'take_' + index;
        drawCard(id, card, index, 207, {tapLabel: move ? t('meld_take_after', {card: face(card)}) : null});
        if (move) commands.set(id, move);
      });
      if (view.last_take != null) {
        const draw = view.last_take === -1 ? 'drew_stock' : 'drew_discard';
        label('feedback', t(draw, {name: names[1 - view.seat], card: view.last_take >= 0 ? face(view.last_take) : ''}), 14, 251, 19);
      }

      if (hand.length) {
        label('hand', t('hand') + ' · ' + t('total', {points: handTotal(hand)}), 14, 286, 21);
        hand.forEach((card, index) => {
          const selected = picked.includes(card);
          const available = selected || plays.some(move => startsWith(move.cards, [...picked, card]));
          drawCard('meld_hand_' + index, card, index, 353, {
            selected, tapLabel: available ? (card >= 52 ? t('joker') : face(card)) : null,
          });
        });
      }
      if (active) {
        const prompt = picked.length ? t('selected_cards', {cards: picked.map(face).join(' ')})
          : t('select_in_order');
        label('prompt', prompt, 14, 403, 19, gold);
        const stock = completed.find(move => move.take === -1);
        if (stock) button('draw_stock', t('meld_draw_after'), stock);
        completed.filter(move => move.take !== -1).forEach(move => {
          button('draw_' + move.take, t('meld_take_after', {card: face(move.take)}), move);
        });
        if (picked.length) button('meld_clear', t('meld_clear'));
        else if (view.can_call) button('call', t('call'), {type: 'call'});
      }
    }
    const move = active ? commands.get(tap) : null;
    return {scene, local_state: {key, picked}, ...(move ? {make_move: move} : {})};
  },
};
