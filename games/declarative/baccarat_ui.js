const SIDES = ['player', 'banker', 'tie'];
const FACES = {11: 'J', 12: 'Q', 13: 'K', 14: 'A'};
const SUITS = ['♠', '♥', '♦', '♣'];

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const turn = state.turn_of_player_indices?.[0];
    const ongoing = state.status === 'ongoing';
    const active = ongoing && !state.replay && turn != null && turn === state.acting_for_player_index;
    const over = view.over === true;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const scene = {pieces: [], labels: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#fff4db') => {
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const piece = (id, type, x, y, text) => {
      scene.pieces.push({id, type, position: {x, y}, board: 'table', text, actions: []});
    };
    const name = i => {
      const letters = Array.from(state.players?.[i]?.name || '');
      return letters.length > 11 ? letters.slice(0, 10).join('') + '…' : letters.join('');
    };
    const betName = bet => t(bet ? `side_${bet}` : 'bet_pending');
    const bets = view.bets || [];
    const outcome = view.outcome;
    const correct = over ? bets.flatMap((bet, i) => bet === outcome ? [i] : []) : [];
    const natural = over && (view.playerHand.length === 2 && view.playerTotal >= 8
      || view.bankerHand.length === 2 && view.bankerTotal >= 8);
    let heading = t('waiting_platform');
    if (over) {
      heading = t(outcome === 'tie' ? 'tie_coup' : `${outcome}_wins_coup`, {
        ptotal: view.playerTotal, btotal: view.bankerTotal, total: view.playerTotal,
      });
    } else if (state.replay) {
      heading = t('replay', state.replay);
    } else if (active) {
      heading = t('choose_bet');
    } else if (turn != null) {
      heading = t('waiting_for', {names: name(turn)});
    }
    label('status', heading, 18, 17, 19);

    for (const [i, bet] of bets.entries()) {
      const x = 22 + 194 * i;
      const onTurn = ongoing && !state.replay && i === turn;
      const highlighted = onTurn || correct.includes(i);
      if (highlighted) piece(`highlight_${i}`, 'seat_highlight', x + 81, 83);
      label(`seat_${i}`, name(i), x, 61, 16);
      label(`bet_${i}`, betName(bet), x, 86, 15, highlighted ? '#ffffff' : '#ecdbb7');
    }

    for (const [i, role] of SIDES.slice(0, 2).entries()) {
      const x = 22 + 194 * i;
      const hand = view[`${role}Hand`];
      const total = view[`${role}Total`];
      label(role, t(`${role}_hand_label`), x, 134, 17);
      (hand || [null, null]).forEach((card, index) => {
        const face = card ? (FACES[card.rank] || card.rank) + SUITS[card.suit] : '◆';
        const type = !card ? 'back' : (card.suit === 1 || card.suit === 2) ? 'red' : 'dark';
        piece(`card_${role}_${index}`, type, x + 25 + index * 54, 200, face);
      });
      if (hand) {
        label(`total_${role}`, t('hand_total', {total}), x, 243, 19);
        const draw = hand.length === 3 ? 'third_card' : natural
          ? (total >= 8 ? 'natural_hand' : 'no_third_card') : 'stood';
        label(`draw_${role}`, t(draw), x, 269, 15, '#ecdbb7');
      }
    }

    const footer = over ? correct.length === 1 ? t('bet_winner', {name: name(correct[0])})
      : t(correct.length === 2 ? 'both_correct' : 'no_correct_bet') : t('deal_after_bets');
    label('feedback', footer, 18, 315, 16, '#ffdfa0');

    let move;
    if (active) {
      for (const side of SIDES) {
        const id = `bet_${side}`;
        scene.controls.push({id, label: t(`bet_on_${side}`), kind: 'button'});
        if (message.event?.type === 'tap' && message.event.id === id) move = {bet: side};
      }
    }
    return move ? {scene, make_move: move} : {scene};
  },
};
