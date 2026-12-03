// Card identities and actions come only from the current viewer's filtered state.
const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const actor = state.turn_of_player_indices?.[0];
    const over = state.status === 'over';
    const active = state.status === 'ongoing' && !state.replay && actor != null && actor === seat;
    const options = active ? view.options || [] : [];
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const glyphs = ['♣', '♦', '♥', '♠'];
    const suitName = suit => text(['club', 'diamond', 'heart', 'spade'][suit]);
    const cardSuit = card => card === 52 ? view.trump : Math.floor(card / 13);
    const face = card => card === 52 ? '★' : `${card % 13 + 2}${glyphs[cardSuit(card)]}`;
    const cardName = card => card === 52 ? text('bird') :
      text('card_name', {rank: card % 13 + 2, suit: suitName(cardSuit(card))});
    const name = (index, limit = 13) => {
      const value = state.players?.[index]?.name || text('table_player', {n: index + 1});
      const letters = Array.from(value);
      return letters.length > limit ? letters.slice(0, limit - 1).join('') + '…' : value;
    };

    const scene = {pieces: [], targets: [], labels: []};
    const moves = new Map();
    const gold = '#ffdd91';
    const label = (id, value, x, y, font_size = 17, color = '#f7f0de') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, x, y, value) =>
      scene.pieces.push({id, type, board: 'table', position: {x, y}, ...(value ? {text: value} : {})});
    const tap = (id, x, y, width, height, title, move) => {
      moves.set(id, move);
      scene.targets.push({id, board: 'table', position: {x, y}, color: '#00000000',
        hit_area: {x: -width / 2, y: -height / 2, width, height}, aria_label: title});
    };
    const teamNames = (team, limit) => [name(team, limit), name(team + 2, limit)].join(' + ');
    for (const team of [0, 1]) {
      const x = 12 + team * 194;
      piece('team_panel_' + team, 'team_panel', x + 91, 40);
      const you = (seat ?? state.my_player_index) != null && (seat ?? state.my_player_index) % 2 === team;
      label('team_' + team, teamNames(team, 9), x + 8, 16, 15, you ? gold : '#f7f0de');
      label('score_' + team, text('score', {total: view.totals?.[team] ?? 0, points: view.scores?.[team] ?? 0}),
        x + 8, 40, 15);
    }

    const winners = view.winners || [];
    const status = over ? (winners.length === 2 ?
      text('table_team_wins', {names: teamNames(winners[0] % 2, 13)}) :
      winners.length === 4 ? text('board_draw') : text('board_finished')) :
      active ? text('your_turn', {name: name(actor)}) :
        actor != null ? text('board_wait', {name: name(actor)}) : text('title');
    label('status', status, 14, 77, 21, gold);
    label('deal', text('deal', {n: (view.round ?? 0) + 1}), 14, 105, 15);
    if (view.bid > 0) {
      label('contract', text('contract', {name: name(view.bidder, 10), n: view.bid}), 109, 105, 15);
    }
    if (view.trump >= 0) {
      label('trump', text('table_trump', {suit: glyphs[view.trump]}), 292, 105, 15, gold);
    }

    const trick = view.trick || [];
    const last = view.lastTrick;
    const remaining = Math.max(0, (view.hand?.length ?? 9) - 9);
    const canPass = options.some(move => move.pass);
    const prompt = over ? text('final_score', {a: view.totals?.[0] ?? 0, b: view.totals?.[1] ?? 0})
      : view.phase === 0 ? text(active && view.bid === 0 && !canPass ? 'forced_bid' : 'auction')
      : view.phase === 1 ? text(active ? 'discard_count' : 'burying', {n: remaining})
      : view.phase === 2 ? text('choose_trump')
      : trick.length ? text('follow', {suit: glyphs[cardSuit(trick[0].card)]}) : text('lead');
    label('prompt', prompt, 14, 132, 18);

    if (view.lastDeal && (view.phase === 0 || over)) {
      const result = view.lastDeal;
      label('deal_result', text(result.delta < 0 ? 'failed' : 'made', {
        name: name(result.bidder, 9), bid: result.bid, delta: Math.abs(result.delta),
      }), 14, 157, 15, gold);
    } else if (view.phase === 3 && last) {
      label('trick_result', text('took_trick', {name: name(last.winner, 12), points: last.points}),
        14, 157, 15, gold);
    }

    const handMoves = new Map();
    const bids = [];
    const trumps = [];
    for (const move of options) {
      if (move.card != null || move.discard != null) handMoves.set(move.card ?? move.discard, move);
      else if (move.trump != null) trumps.push(move);
      else if (move.bid != null || move.pass) bids.push(move);
    }
    for (const [i, move] of bids.entries()) {
      const x = 54 + i % 4 * 97;
      const y = 205 + Math.floor(i / 4) * 50;
      const id = move.pass ? 'pass' : 'bid_' + move.bid;
      const value = move.pass ? text('table_pass') : String(move.bid);
      piece('button_' + id, 'action', x, y, value);
      tap(id, x, y, 94, 50, move.pass ? value : text('table_bid', {n: move.bid}), move);
    }
    for (const [i, move] of trumps.entries()) {
      const x = 102 + i % 2 * 196;
      const y = 213 + Math.floor(i / 2) * 61;
      const id = 'trump_' + move.trump;
      const title = text('table_trump', {suit: suitName(move.trump)});
      piece('button_' + id, 'trump_action', x, y, `${glyphs[move.trump]} ${suitName(move.trump)}`);
      tap(id, x, y, 180, 54, title, move);
    }

    const card = (value, x, y, move = null, table = false, winning = false) => {
      const type = value === 52 ? 'bird_card' : [1, 2].includes(cardSuit(value)) ? 'red_card' : 'black_card';
      if (move || winning) piece('halo_' + value, 'halo', x, y);
      piece('card_' + value, type, x, y, face(value));
      if (move) {
        const action = move.discard != null ? 'table_discard' : 'table_play';
        tap((move.discard != null ? 'discard_' : 'play_') + value,
          x, y, 74, 64, text(action, {card: cardName(value)}), move);
      }
      if (!table && active && view.phase === 3 && !move) scene.pieces[scene.pieces.length - 1].opacity = 0.54;
    };
    const shown = trick.length ? trick : (view.phase === 3 ? last?.cards || [] : []);
    shown.forEach(({card: value, seat: player}, i) => {
      const x = 53 + i * 97;
      card(value, x, 233, null, true, !trick.length && player === last?.winner);
      label('played_' + i, name(player, 8), x - 32, 270, 14);
    });
    const hand = [...(view.hand || [])].sort((a, b) => a - b);
    if (hand.length) {
      label('hand', text('table_hand'), 14, 332);
      hand.forEach((value, i) => {
        card(value, 47 + i % 5 * 77, 379 + Math.floor(i / 5) * 68, handMoves.get(value));
      });
    }
    const event = message.event;
    const move = event?.type === 'tap' ? moves.get(event.id) : null;
    return {scene, ...(move ? {make_move: move} : {})};
  }
};
