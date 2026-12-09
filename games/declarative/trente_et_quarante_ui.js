const BET_NAMES = ['red_choice', 'black_choice', 'colour_choice', 'inverse_choice'];
const BET_BUTTONS = ['bet_red', 'bet_black', 'bet_colour', 'bet_inverse'];
const ROW_NAMES = ['black_row', 'red_row'];
const SUITS = ['♣', '♦', '♥', '♠'];
const RANKS = {1: 'A', 11: 'J', 12: 'Q', 13: 'K'};
const cardSuit = card => Math.floor(card / 20);
const isRed = card => [1, 2].includes(cardSuit(card));
const cardFace = card => {
  const rank = card % 20 + 1;
  return (RANKS[rank] || rank) + SUITS[cardSuit(card)];
};

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !view.over && !state.replay &&
      turn != null && turn === state.acting_for_player_index;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const name = i => {
      const display = Array.from(state.players?.[i]?.name || t('seat_name', {number: i + 1}));
      return display.length > 20 ? display.slice(0, 19).join('') + '…' : display.join('');
    };
    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, text, y, font_size = 23, color = '#fff7e5') =>
      scene.labels.push({id, text, x: 30, y, font_size, color});
    const piece = (id, type, position, scale, text) =>
      scene.pieces.push({id, type, board: 'table', position, scale, text, actions: []});
    const gold = '#ffdc8b';
    const finished = view.over || state.status === 'over';
    const dealt = view.totals?.length === 2;
    const [black, red] = view.totals || [];
    const winningRow = !dealt || black === red ? null : black < red ? 0 : 1;
    let status = t('waiting');
    if (finished) {
      const winners = view.winners || [];
      status = winners.length === 1 ? t('board_wins', {name: name(winners[0])}) :
        dealt ? t('board_draw') : t('board_finished');
    } else if (turn != null) {
      status = t(active ? 'bet_turn' : 'bet_wait', {name: name(turn)});
    }
    label('status', status, 20, 26, gold);

    for (const [i, bet] of (view.bids || []).entries()) {
      const args = {name: name(i), bet: bet >= 0 ? t(BET_NAMES[bet]) : ''};
      const score = view.scores?.[i] ?? 0;
      args.chips = score > 0 ? '+' + score : score < 0 ? '−' + Math.abs(score) : '0';
      const key = bet < 0 ? 'seat_pending' : dealt ? 'seat_settled' : 'seat_wager';
      label('seat_' + i, t(key, args), 65 + 29 * i, 22, i === turn && !finished ? gold : '#fff7e5');
    }

    if (dealt) {
      const first = view.layout[0][0];
      for (const [i, total] of [black, red].entries()) {
        const y = 229 + i * 108;
        const cards = view.layout[i];
        const row = t(ROW_NAMES[i]);
        label('row_' + i, t(i === winningRow ? 'row_wins' : 'row_total', {row, total}), y, 22,
          i === winningRow ? gold : '#fff7e5');
        const columns = cards.length <= 9 ? 9 : 12;
        const lines = Math.ceil(cards.length / columns);
        const scale = lines === 1 ? (columns === 9 ? 0.88 : 0.65) : lines === 2 ? 0.44 : 0.29;
        const spacing = columns === 9 ? 63 : 47;
        cards.forEach((card, index) => {
          const position = {x: 56 + (index % columns) * spacing,
            y: y + (lines === 1 ? 58 : 43 + 25 * Math.floor(index / columns))};
          if (i === 0 && index === 0 && winningRow != null) {
            piece('first_card_marker', 'halo', position, scale, '');
          }
          piece('card_' + i + '_' + index, isRed(card) ? 'red' : 'dark', position, scale, cardFace(card));
        });
      }
      const bet = winningRow == null ? null : isRed(first) === (winningRow === 1) ? 'colour_choice' : 'inverse_choice';
      const result = bet ? t('colour_result', {card: cardFace(first), bet: t(bet)}) :
        t(black === 31 ? 'refait_result' : 'push_result');
      label('deal_result', result, 452, 21, gold);
    } else if (!finished) {
      label('stake', t('stake_prompt'), 241, 26, gold);
      label('row_help', t('row_bet_help'), 296);
      label('colour_help', t('colour_bet_help'), 347);
      label('inverse_help', t('inverse_bet_help'), 389);
      label('first_card_help', t('first_card_help'), 432, 21, gold);
    }

    let makeMove;
    for (const move of active ? view.legal || [] : []) {
      const id = 'bet_' + move.value;
      scene.controls.push({id, label: t(BET_BUTTONS[move.value]), kind: 'button'});
      if (message.event?.type === 'tap' && message.event.id === id) makeMove = move;
    }
    return makeMove ? {scene, make_move: makeMove} : {scene};
  }
};
