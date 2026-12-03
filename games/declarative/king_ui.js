const SUITS = {S: '♠', H: '♥', D: '♦', C: '♣'};
const POINTS = {notricks: -50, nohearts: -30, noqueens: -100, nomen: -60,
  kingheart: -320, lasttwo: -180, trumps: 50};
const face = code => (({11: 'J', 12: 'Q', 13: 'K', 14: 'A'})[code.slice(1)] || code.slice(1)) + SUITS[code[0]];
const signed = points => points > 0 ? '+' + points : String(points);

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const scene = {pieces: [], labels: [], controls: []};
    const table = view.table;
    if (!table) return {scene};

    const words = {...WORDS, ...state.strings};
    const text = (key, params = {}) => words[key].replace(/\{(\w+)\}/g, (token, name) => params[name] ?? token);
    const name = (seat, limit = 15) => {
      const player = state.players?.[seat]?.name || text('seat', {n: seat + 1});
      const chars = Array.from(player);
      return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : player;
    };
    const gold = '#ffdb8a', mint = '#d6efe4';
    const label = (id, content, x, y, font_size = 17, color = '#fff8e8') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const actions = new Map();
    const piece = (id, type, x, y, properties = {}, move) => {
      scene.pieces.push({id, type, board: 'table', position: {x, y},
        actions: move ? ['tap'] : [], ...properties});
      if (move) actions.set(id, move);
    };
    const card = (id, code, x, y, {move, marked, muted} = {}) => {
      if (marked || move) piece(id + '_outline', 'card_outline', x, y);
      piece(id, 'card', x, y, {
        asset: code,
        aria_label: move ? text('king_play', {card: face(code)}) : face(code),
        opacity: muted ? 0.55 : 1,
      }, move);
    };

    const ended = view.over || state.status === 'over';
    const active = !ended && !state.replay && state.status === 'ongoing' &&
      Number.isInteger(view.cur) && state.acting_for_player_index === view.cur;
    const options = active ? view.legal : [];
    const hand = view.panels.find(panel => panel.id === 'hand')?.items || [];
    const plays = new Map(options.filter(option => option.at).map(option => [option.at[1], option.move]));
    const choosingContract = !table.contract;
    const choosingTrump = table.contract === 'trumps' && !table.trump;
    const winningSeats = view.winners || [];

    let status;
    if (ended) {
      status = winningSeats.length === 1 ? text('over_wins', {name: name(winningSeats[0])}) :
        winningSeats.length > 1 ? words.king_tie : words.over_none;
    } else if (state.replay) {
      status = words.king_replay;
    } else if (active) {
      status = choosingContract ? words.king_choose_contract : choosingTrump ? words.king_choose_trump : words.king_your_turn;
    } else {
      status = text('waiting_for', {names: name(view.cur)});
    }
    label('status', status, 14, 10, 23, gold);

    view.scores.forEach((total, seat) => {
      const x = 14 + (seat % 2) * 204, y = 44 + Math.floor(seat / 2) * 54;
      const focused = ended ? winningSeats.includes(seat) : seat === view.cur;
      piece('seat_' + seat, focused ? 'active_seat' : 'seat_panel', x + 94, y + 23);
      const player = seat === state.my_player_index ? text('player_you', {name: name(seat, 10)}) : name(seat);
      label('seat_name_' + seat, player, x + 8, y + 4, 16, focused ? gold : mint);
      label('score_' + seat, String(total), x + 139, y + 4, 16, focused ? gold : mint);
      if (table.prev) label('delta_' + seat, text('king_delta', {points: signed(table.prev.add[seat])}), x + 8, y + 24, 14, mint);
    });

    const deal = text('deal_of', {n: table.deal, total: 8});
    label('deal', deal, 14, 155, 16, mint);
    if (table.trump) label('trump', words['trump_' + table.trump], 215, 155, 16, gold);
    const goal = table.contract ? words['c_' + table.contract] + '  (' + signed(POINTS[table.contract]) + ')' :
      active ? words.king_contract_menu : text('king_actor_contract', {name: name(view.cur)});
    label('contract', goal, 14, 178, 18, gold);

    const lead = table.trick[0]?.c[0];
    let hint;
    if (ended && view.over && table.prev) hint = text('king_deal_result', {contract: words['c_' + table.prev.contract]});
    else if (choosingTrump) hint = words.king_trump_goal;
    else if (choosingContract) hint = words.king_points_goal;
    else if (active && lead && plays.size < hand.length) hint = text('king_follow', {suit: SUITS[lead]});
    else if (active) hint = words.king_tap_card;
    else if (lead) hint = text('king_led', {suit: SUITS[lead]});
    if (hint) label('hint', hint, 14, 201, 16, mint);

    const trickRow = (id, plays, y, deal, winner) => {
      plays.forEach(({seat, c}, i) => {
        const x = 54 + i * 102;
        card('card_' + deal + '_' + c, c, x, y, {marked: seat === winner});
        label(id + '_seat_' + seat, name(seat, 9), x - 25, y + 34, 14, seat === winner ? gold : mint);
      });
    };
    if (!ended && !choosingContract && !choosingTrump) {
      label('trick', text('king_trick_number', {n: table.played + 1}), 14, 227, 17, mint);
      trickRow('live', table.trick, 281, table.deal);
    }
    if (table.shown.length) {
      const y = ended || choosingContract || choosingTrump ? 227 : 337;
      const winner = table.trickWinner;
      label('previous_trick', Number.isInteger(winner) ? text('king_took_trick', {name: name(winner)}) : words.last_trick,
        14, y, 17, gold);
      const lastDeal = table.played ? table.deal : table.deal - 1;
      trickRow('previous', table.shown, y + 54, lastDeal, winner);
    }

    if (hand.length) {
      label('hand', words.your_hand, 14, 449, 17, mint);
      hand.forEach(({c}, i) => {
        const move = plays.get(i);
        card('card_' + table.deal + '_' + c, c, 36 + (i % 7) * 58, 503 + Math.floor(i / 7) * 72,
          {move, muted: plays.size > 0 && !move});
      });
    }
    options.forEach(({move, k}) => {
      if (!move.contract && !move.trump) return;
      const id = move.contract ? 'contract_' + move.contract : 'trump_' + move.trump;
      const label = move.contract ? words[k] + ' (' + signed(POINTS[move.contract]) + ')' : words[k];
      scene.controls.push({id, kind: 'button', label: Array.from(label).slice(0, 60).join('')});
      actions.set(id, move);
    });
    const event = message.event;
    const move = event?.type === 'tap' ? actions.get(event.id) : undefined;
    return move ? {scene, make_move: move} : {scene};
  },
};
