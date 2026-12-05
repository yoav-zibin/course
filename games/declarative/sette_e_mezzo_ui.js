const CARDS_PER_ROW = 10;
const SUITS = {S: '♠', H: '♥', D: '♦', C: '♣'};
const cardText = card => card[0] + SUITS[card[1]];

function shortName(name) {
  let width = 0;
  let short = '';
  for (const character of name) {
    width += /[MW@\u2e80-\uffff]/u.test(character) || character.length > 1 ? 2 : 1;
    if (width > 14) return short + '…';
    short += character;
  }
  return short;
}

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index ?? state.my_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const finished = view.phase === 'over';
    const ongoing = state.status === 'ongoing' && !finished && !state.replay;
    const active = ongoing && Number.isInteger(turn) && state.acting_for_player_index === turn;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const name = i => shortName(state.players?.[i]?.name || String(i + 1));
    const score = view.rounds_won || [0, 0];
    const scene = {pieces: [], labels: [], controls: []};
    const gold = '#ffd792';
    const label = (id, text, x, y, font_size, color = '#fff2db') => {
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const status = finished ? (view.winner === -1 ? t('drawn') : t('wins', {name: name(view.winner)}))
      : state.replay ? t('replay', {index: state.replay.index, total: state.replay.total})
      : state.status === 'over' ? t('over')
      : active ? t('your_move', {name: name(turn)})
      : Number.isInteger(turn) ? t('waiting_for', {names: name(turn)})
      : t('waiting_platform');
    label('status', status, 18, 10, 22);
    if (!view.hands?.length) return {scene};

    label('round', t('round_short', {number: view.round, total: view.rounds_total}), 18, 43, 17);
    label('stock', t('stock_short', {count: view.deck_count}), 236, 43, 17);
    label('goal', t(active && view.matta_options ? 'wild_prompt' : 'goal_short'), 18, 70, 17, gold);

    function drawHand(index, top) {
      const hand = view.hands[index];
      const highlighted = ongoing && index === turn;
      const tall = hand.length > CARDS_PER_ROW;
      const role = t(index === view.banker ? 'bank_role' : 'challenger_role');
      const heading = t(index === seat ? 'hand_you' : 'hand_other', {role, name: name(index)});
      const total = view.totals[index] ?? (index === seat ? view.my_total : null);
      let detail = total == null ? t('hidden_hand') : t('hand_points', {total});
      if (view.bust[index]) detail = t('hand_bust', {total});
      else if (view.natural[index]) detail = t('hand_reale');
      else if (view.stood[index]) detail = t('hand_stood', {total});
      else if (finished && total == null) detail = t('hand_unplayed');
      scene.pieces.push({id: 'lane_' + index, type: (highlighted ? 'active_lane' : 'lane') + (tall ? '_tall' : ''),
        board: 'table', position: {x: 210, y: top + (tall ? 77 : 52)}, actions: []});
      label('name_' + index, heading, 20, top + 4, 17, highlighted ? gold : undefined);
      label('points_' + index, detail, 20, top + 27, 16);
      label('score_' + index, t('won_short', {count: score[index]}), 296, top + 27, 16, gold);
      hand.forEach((card, i) => {
        const line = Math.floor(i / CARDS_PER_ROW);
        const count = Math.min(CARDS_PER_ROW, hand.length - line * CARDS_PER_ROW);
        const type = !card ? 'back' : card === 'KD' ? 'matta' : /[HD]$/.test(card) ? 'red' : 'dark';
        scene.pieces.push({
          id: 'card_' + index + '_' + i, type, board: 'table', z: 1,
          position: {x: 210 + (i % CARDS_PER_ROW - (count - 1) / 2) * 39, y: top + 76 + line * 48},
          actions: [], face: card ? 'front' : 'back', text: card ? cardText(card) : '◆',
          aria_label: card === 'KD' ? t('wild_card') : card ? cardText(card) : t('hidden_hand'),
        });
      });
    }

    // Put the viewed hand below its opponent. Spectators retain seat order.
    const topSeat = seat === 0 ? 1 : 0;
    const firstHeight = view.hands[topSeat].length > CARDS_PER_ROW ? 158 : 110;
    drawHand(topSeat, 96);
    drawHand(1 - topSeat, 96 + firstHeight);

    if (view.last_round) {
      const last = view.last_round;
      const result = t('round_winner', {number: last.round, name: name(last.winner)});
      const reason = t('round_' + last.reason, {
        loser: name(1 - last.winner),
        winner_total: last.totals[last.winner],
        loser_total: last.totals[1 - last.winner],
      });
      label('last_round', result, 18, 367, 18, gold);
      label('round_reason', reason, 18, 394, 16);
    }

    let move;
    const event = active && message.event?.type === 'tap' ? message.event.id : null;
    function control(id, text, action) {
      scene.controls.push({id, label: text, kind: 'button'});
      if (event === id) move = action;
    }
    if (active) {
      if (view.deck_count > 0) control('hit', t('hit_button'), {action: 'hit'});
      if (!view.matta_options) control('stand', t('stand_button'), {action: 'stand'});
      else {
        for (const {value, total} of view.matta_options) {
          if (total <= 7.5) control('wild_' + value, t('stand_wild', {value, total}), {action: 'stand', matta: value});
        }
      }
    }
    return {scene, ...(move ? {make_move: move} : {})};
  },
};
