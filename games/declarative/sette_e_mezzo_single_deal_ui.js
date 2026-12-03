const SUITS = ['♣', '♦', '♥', '♠'];
const COURTS = {11: 'J', 12: 'Q', 13: 'K'};

function cardName(card) {
  const rank = card % 20 + 1;
  return (rank === 1 ? 'A' : COURTS[rank] || rank) + SUITS[Math.floor(card / 20)];
}

function points(halfPoints) {
  if (halfPoints === 1) return '½';
  return String(Math.floor(halfPoints / 2)) + (halfPoints % 2 ? '½' : '');
}

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.my_player_index ?? state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const playable = state.status === 'ongoing' && !view.over && !state.replay &&
      Number.isInteger(seat) && seat === state.acting_for_player_index && seat === turn;
    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, param) => args[param]);
    const name = index => {
      const full = Array.from(state.players?.[index]?.name || '');
      return full.length > 14 ? full.slice(0, 13).join('') + '…' : full.join('');
    };
    const label = (id, text, x, y, font_size, color = '#fff4dc') => {
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const hands = view.deal_hands || [];
    const banker = hands.length - 1;
    const winners = view.winners || [];
    let status;
    if (state.replay) status = t('history');
    else if (view.over) status = t(winners.includes(banker) ? 'banker_wins' : 'challengers_win');
    else if (state.status === 'over') status = t('ended');
    else if (playable) status = t('your_turn');
    else if (Number.isInteger(turn)) status = t('waiting_for', {name: name(turn)});
    else status = t('waiting_to_start');
    label('status', status, 16, 12, 26);
    label('goal', t('goal'), 16, 46, 17, '#eed8a8');

    const last = view.last_actor;
    if (last >= 0) {
      const lastStatus = view.hand_status[last];
      const feedback = lastStatus === 'playing' ? 'last_hit' : 'last_' + lastStatus;
      label('feedback', t(feedback, {name: name(last)}), 16, 72, 18);
    }

    hands.forEach((hand, index) => {
      const y = 112 + index * 68;
      const winner = view.over && winners.includes(index);
      const highlighted = winner || (!view.over && turn === index);
      scene.pieces.push({id: 'lane_' + index, type: highlighted ? 'highlighted' : 'lane',
        board: 'table', position: {x: 210, y: y + 23}, z: 0, actions: []});
      const role = index === banker ? 'banker' : index === seat ? 'you' : null;
      const handName = role ? t(role, {name: name(index)}) : name(index);
      label('player_' + index, handName, 18, y - 4, 18);
      const total = view.deal_totals[index];
      const handStatus = winner ? 'winner' : view.hand_status[index];
      const summary = t('hand_' + handStatus);
      const detail = total === null ? summary : t('hand_total', {summary, total: points(total)});
      label('total_' + index, detail, 232, y - 4, 16, highlighted ? '#ffe3a0' : '#e0eddf');

      const spacing = Math.min(46, 350 / Math.max(1, hand.length - 1));
      hand.forEach((card, offset) => {
        const face = card === null ? '' : cardName(card);
        const type = card === null ? 'back' : /[♦♥]/.test(face) ? 'red' : 'dark';
        scene.pieces.push({id: 'card_' + index + '_' + offset, type, board: 'table',
          position: {x: 36 + offset * spacing, y: y + 35}, z: 1 + offset,
          face: card === null ? 'back' : 'front', actions: [], text: face, aria_label: face || t('hidden_card')});
      });
    });

    let move;
    const event = playable && message.event?.type === 'tap' ? message.event.id : null;
    for (const legal of playable ? view.legal || [] : []) {
      scene.controls.push({id: legal.action, kind: 'button', label: t(legal.action)});
      if (event === legal.action) move = legal;
    }
    return {scene, ...(move ? {make_move: move} : {})};
  }
};
