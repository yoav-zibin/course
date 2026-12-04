const FACES = {11: 'J', 12: 'Q', 13: 'K', 14: 'A'};
const SUITS = ['♠', '♥', '♦', '♣'];
const cardText = card => (FACES[card.rank] || String(card.rank)) + SUITS[card.suit];
const isBlackjack = (hand, total) => hand.length === 2 && total === 21;

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && turn != null && seat === turn;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const scene = {pieces: [], labels: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#fff0d5') => {
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const handOver = view.phase === 'over';
    const playerHand = view.playerHand || [];
    const dealerHand = view.dealerHand || (view.dealerUp ? [view.dealerUp, null] : []);
    const roles = [t('player_role'), t('dealer_role')];
    const noteColor = '#ffdb91';

    function drawHand(index, hand, total, top) {
      const ownSeat = state.acting_for_player_index ?? state.my_player_index;
      const name = state.players?.[index]?.name;
      const displayName = name && (index === ownSeat ? t('player_line_you', {name}) : name);
      let remaining = 18;
      let shortName = '';
      for (const character of displayName || '') {
        remaining -= /[\u2e80-\uffff]|[MW@]/u.test(character) || character.length > 1 ? 2 : 1;
        if (remaining < 0) {
          shortName += '…';
          break;
        }
        shortName += character;
      }
      const marker = handOver && view.winner === index ? t('winner_badge') :
        state.status === 'ongoing' && !state.replay && turn === index ? t('turn_badge') : '';
      label('role_' + index, roles[index], 26, top, 24);
      if (marker) label('marker_' + index, marker, 214, top + 2, 19, noteColor);
      if (shortName) label('name_' + index, shortName, 26, top + 32, 17);
      const tally = total == null ? t('face_down') : t('total_line', {total});
      label('total_' + index, tally, 214, top + 32, 19, noteColor);

      const spacing = Math.min(70, 356 / Math.max(1, hand.length));
      const scale = Math.min(1, spacing / 61);
      hand.forEach((card, i) => {
        const text = card ? cardText(card) : null;
        const type = !card ? 'back' : card.suit === 1 || card.suit === 2 ? 'red' : 'dark';
        scene.pieces.push({
          id: 'card_' + index + '_' + i,
          type,
          board: 'table',
          position: {x: 210 + (i - (hand.length - 1) / 2) * spacing, y: top + 97},
          scale,
          face: card ? 'front' : 'back',
          aria_label: text || t('face_down'),
          ...(text ? {text} : {}),
        });
      });
    }

    let status = t('waiting_platform');
    if (handOver) {
      if (view.push) {
        status = t(isBlackjack(playerHand, view.playerTotal) && isBlackjack(dealerHand, view.dealerTotal)
          ? 'blackjack_tie' : 'tie_badge');
      }
      else if (view.winner != null) {
        const role = roles[view.winner];
        const loser = 1 - view.winner;
        if (view.playerTotal > 21 || view.dealerTotal > 21) {
          status = t('bust_result', {role: roles[loser]});
        } else if (isBlackjack(playerHand, view.playerTotal) || isBlackjack(dealerHand, view.dealerTotal)) {
          status = t('blackjack_result', {role});
        } else status = t('wins', {name: role});
      } else status = t('over');
    } else if (state.replay) {
      status = t('replay', {index: state.replay.index, total: state.replay.total});
    } else if (state.status === 'over') {
      status = t('over');
    } else if (view.phase === 'dealer') {
      status = active ? t('dealer_prompt') : t('dealer_wait');
    } else if (view.phase === 'player') {
      status = active ? t('player_prompt') : t('player_wait');
    }

    label('status', status, 24, 17, Array.from(status).length > 34 ? 19 : 23);
    if (view.phase === 'dealer' && playerHand.length > 2 && view.playerTotal === 21) {
      label('feedback', t('twenty_one'), 24, 49, 17, noteColor);
    } else if (view.lastAction?.type === 'hit' && view.lastAction.card) {
      label('feedback', t('hit_card', {card: cardText(view.lastAction.card)}), 24, 49, 17, noteColor);
    } else if (view.lastAction?.type === 'stand') {
      label('feedback', t('stood_at', {total: view.playerTotal}), 24, 49, 17, noteColor);
    }

    if (dealerHand.length) drawHand(1, dealerHand, view.dealerTotal, 90);
    if (playerHand.length) drawHand(0, playerHand, view.playerTotal, 250);

    const moves = Object.create(null);
    const control = (id, key, move) => {
      scene.controls.push({id, label: t(key), kind: 'button'});
      moves[id] = move;
    };
    if (active && view.phase === 'dealer') control('stand', 'dealer_confirm', {stand: true});
    if (active && view.phase === 'player') {
      if (view.playerTotal < 21) control('hit', 'hit_action', {hit: true});
      control('stand', 'stand_action', {stand: true});
    }
    const event = message.event;
    const makeMove = event?.type === 'tap' ? moves[event.id] : null;
    return {scene, ...(makeMove ? {make_move: makeMove} : {})};
  },
};
