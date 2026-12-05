const SUITS = {S: '♠', H: '♥', D: '♦', C: '♣'};
const face = card => card.slice(0, -1) + SUITS[card.slice(-1)];

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      Number.isInteger(seat) && seat === turn;
    const declaring = view.phase === 'declare';
    const ended = view.phase === 'over';
    const hand = view.hand || [];
    const choices = active ? view.choices || [] : [];
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const name = i => {
      const full = state.players?.[i]?.name || text('table_player', {n: i + 1});
      const letters = Array.from(full);
      return letters.length > 12 ? letters.slice(0, 11).join('') + '…' : full;
    };
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    const actions = new Map();
    const label = (id, content, x, y, font_size = 19, color = '#f9f4e7') => {
      scene.labels.push({id, text: content, x, y, font_size, color});
    };
    const card = (id, value, x, y, move) => {
      const position = {x, y};
      const red = value.endsWith('H') || value.endsWith('D');
      const isHand = id.startsWith('hand_');
      const type = isHand && active && !declaring && !move ? 'unavailable_card' : red ? 'red_card' : 'black_card';
      if (move) scene.pieces.push({id: 'highlight_' + id, board: 'table', type: 'halo', position, actions: []});
      scene.pieces.push({id: 'card_' + id, board: 'table', type, position, text: face(value), actions: []});
      if (move) {
        const target = 'play_' + id;
        scene.targets.push({id: target, board: 'table', position, color: '#00000000',
          hit_area: {x: -43, y: -49, width: 86, height: 98},
          aria_label: text('table_play', {card: face(value)})});
        actions.set(target, move);
      }
    };

    let status = text('waiting_platform');
    if (ended) {
      status = view.winner === -1 ? text('board_draw') : text('board_wins', {name: name(view.winner)});
    } else if (state.status === 'over') {
      status = text('board_finished');
    } else if (state.replay) {
      status = text('history');
    } else if (active) {
      status = text('board_turn');
    } else if (Number.isInteger(turn)) {
      status = text('board_wait', {name: name(turn)});
    }
    label('status', status, 16, 15, 24);

    if (view.trump_card) {
      label('trump', text('table_trump', {suit: SUITS[view.trump]}), 16, 49, 20, '#f3d183');
      card('trump', view.trump_card, 365, 66);
    }
    view.tricks?.forEach((count, i) => {
      const declaration = view.declared[i] || 'pending';
      label('seat_' + i, text('seat_status', {name: name(i), n: count, choice: text('choice_' + declaration)}),
        16, 78 + 25 * i, 17);
    });

    const lead = view.trick?.cards?.[0];
    const last = view.last_trick;
    if (declaring) {
      label('phase', text('declarations'), 16, 141, 21, '#f3d183');
      label('prompt', text(active ? 'decide' : 'play_or_pass'), 16, 175);
      label('goal', text('declaration_goal'), 16, 204, 18);
    } else if (ended && !last) {
      label('finish_reason', text(view.winner === -1 ? 'both_passed' : 'won_by_pass'), 16, 141, 21);
    } else if (view.phase) {
      if (!ended) {
        label('phase', text('trick_progress', {n: view.trick_number + 1}), 16, 141, 21, '#f3d183');
      }
      if (last) {
        label('last_winner', text('last_winner', {name: name(last.winner)}), 16, ended ? 141 : 171, 18);
        label('last_cards', last.cards.map(entry => face(entry.card)).join('  ·  '),
          16, ended ? 171 : 196, 19);
      }
      if (lead) {
        label('lead', text('lead_card', {name: name(lead.player)}), 16, 225, 17);
        card('lead', lead.card, 365, 205);
      }
    }

    if (hand.length && !ended) {
      let hint = text('table_hand');
      if (active && !declaring) {
        if (lead) {
          const suit = lead.card.slice(-1);
          hint = hand.some(value => value.endsWith(suit)) ?
            text('follow_suit', {suit: SUITS[suit]}) : text('any_card');
        } else if (view.trick_number === 1) {
          const trump = SUITS[view.trump];
          const ace = 'A' + view.trump;
          const king = 'K' + view.trump;
          if (hand.includes(ace) || hand.includes(king)) {
            hint = text('required_lead', {card: face(hand.includes(ace) ? ace : king)});
          } else if (hand.some(value => value === 'Q' + view.trump || value === 'J' + view.trump)) {
            hint = text('high_trump', {suit: trump});
          } else {
            hint = text('choose_lead');
          }
        } else {
          hint = text('choose_lead');
        }
      }
      label('hand', hint, 16, 273, 21);
      hand.forEach((value, i) => {
        card('hand_' + i, value, 210 + (i - (hand.length - 1) / 2) * 109, 352,
          choices.find(move => move.card === value));
      });
    }
    for (const move of choices) {
      if (!move.declare) continue;
      const id = 'declare_' + move.declare;
      scene.controls.push({id, label: text(id), kind: 'button'});
      actions.set(id, move);
    }
    const move = message.event?.type === 'tap' ? actions.get(message.event.id) : null;
    return {scene, ...(move ? {make_move: move} : {})};
  }
};
