// The reducer only sees the viewer's hand and server-authorized actions.
const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay &&
      state.turn_of_player_indices?.includes(seat);
    const options = active ? (TABLE.choice_table ? view.choices : view.options || view.playable?.map(card => ({card})) ||
      view.legal?.map(card => ({card})) || []) : [];
    const cards = Array.isArray(view.hand) ? view.hand : view.handCards || view.your_hand || [];
    const strings = {...WORDS, ...state.strings};
    const exchange = TABLE.exchange && view.phase === 0;
    const stage = active ? view.selection : null;
    const selecting = active && (stage || TABLE.multi_discard && view.phase < 3 ||
      exchange && (TABLE.exchange !== 'rams' || view.canSwap));
    const key = state.move_count + ':' + seat + ':' + view.phase;
    let picked = selecting && previous?.key === key ? previous.picked : [];
    let page = TABLE.action_table && previous?.key === key ? previous.page : 0;
    const uiTap = message.event?.type === 'tap' ? message.event.id : '';
    const pages = Math.max(1, Math.ceil(cards.length / 14));
    if (uiTap === 'earlier') page = Math.max(0, page - 1);
    if (uiTap === 'later') page = Math.min(pages - 1, page + 1);
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const glyphs = {S: '♠', H: '♥', D: '♦', C: '♣', T: '◆', J: '★', A: '⚜', L: '❧', B: '♢', X:'★', K:'⚿', M:'☾'};
    const suit = value => glyphs[typeof value === 'number' ? TABLE.suits[value] : value?.toUpperCase()];
    const cardFace = card => {
      if (typeof card === 'string') {
        if (TABLE.archived_table === 'binokel') return [card.slice(0,-2),suit(card.slice(-2,-1))];
        return [card.slice(0, -1).toUpperCase(), suit(card.slice(-1))];
      }
      const [symbol, rank] = TABLE.deck[card] || [];
      return [({11: 'J', 12: 'Q', 13: 'K', 14: 'A'})[rank] || rank, suit(symbol)];
    };
    const shortName = seat => {
      const value = state.players?.[seat]?.name || text('table_player', {n: seat + 1});
      return Array.from(value).length > 16 ? Array.from(value).slice(0, 15).join('') + '…' : value;
    };
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    const label = (id, content, x, y, font_size = 20, color = '#f5eedc') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const handCard = move => move.card ?? move.discard ?? move.rob ?? move.fox_swap ?? (TABLE.contract ? move.swap : undefined);
    const permitted = new Map();
    for (const move of options) {
      const value = handCard(move);
      if (value !== undefined && (!TABLE.action_table || !permitted.has(value))) permitted.set(value, move);
    }
    const describeAction = move => {
      const [rank, symbol] = cardFace(move.card);
      const face = rank === undefined ? '' : String(rank) + symbol;
      if (TABLE.archived_table) {
        if (move.type === 'ready') return text('ready');
        if (move.type === 'next') return text(['bisca','kille_varmland'].includes(TABLE.archived_table) ? 'next_deal' : 'next');
        if (TABLE.archived_table === 'kille_varmland' && ['declare','pass'].includes(move.type)) return text(move.type);
        if (TABLE.archived_table === 'cucu' && move.action === 'keep') return text('keep_button');
        if (TABLE.archived_table === 'cucu' && move.action === 'swap') {
          const next = view.swap_target;
          return next == null ? text('swap_stock_button') : text('swap_next_button',{name:shortName(next)});
        }
        if (TABLE.archived_table === 'fox_in_the_forest' && move.fox_swap === null) return text('keep_decree');
        if (TABLE.archived_table === 'fox_in_the_forest' && move.fox_swap) {
          const [r,g] = cardFace(move.fox_swap);
          return text('swap_card',{card:r+g});
        }
        if (move.type === 'contra' || move.type === 're') return text(move.type);
        if (move.action === 'schlag') return (strings.schlag_rank || 'Schlag') + ' · ' + move.rank;
        if (move.action === 'suit') return text('table_trump', {suit:suit(move.suit)});
        if (['bet','see','fold','put'].includes(move.action)) return text(move.action+'_button');
        if (move.type === 'bid' && move.amount != null) return text('bid_button',{amount:move.amount});
        if (move.type === 'meld') return text('meld_button');
        if (move.type === 'pass' && view.phase === 'meld') return text('meld_none_button');
        if (move.action === 'claim' || move.action === 'bura' || move.action === 'pass') return text(move.action+'_button');
        if (move.play === true) return text('play_button');
        if (move.pass === true) return text('table_pass');
        if (move.call) return text('call_button') + ' · ' + face;
        if (move.king !== undefined) return text('call_button',{suit:suit(move.king)});
        if (Object.prototype.hasOwnProperty.call(move,'rob')) {
          if (move.rob === null) return text('rob_keep');
          const [robRank,robSuit] = cardFace(move.rob);
          return text('rob_swap',{card:robRank+robSuit});
        }
        if (move.exchange || move.close || move.marry) {
          const details = [move.exchange ? text('exchange_seven') : '',
            move.close ? text('close_stock') : '',
            move.marry ? text('declare_marriage',{suit:suit(move.marry)}) : ''];
          return [...details.filter(Boolean),face].join(' · ');
        }
      }
      if (move.ask) return text('table_reveal_play', {card: face});
      if (move.declare === true || move.meld !== undefined) {
        const declaration = move.meld === 'amour' ? text('declare_amour') :
          text('declare_marriage', {suit:suit(move.meld ?? move.card.slice(-1))});
        return declaration + ' · ' + face;
      }
      if (typeof move.pair === 'boolean') return text(move.pair ? 'pair_button' : 'no_pair_button');
      if (move.type === 'rob') return text('rob_button');
      if (move.action === 'exchange' || move.action === 'keep') return text(move.action + '_button');
      if (typeof move.declare === 'string') return text('declare_' + move.declare);
      if (move.sing === 'tute') return text('sing_tute');
      if (move.sing === 'cuarenta') return text('sing_forty');
      if (move.sing === 'veinte') return text('sing_twenty', {suit:suit(move.suit)});
      if (move.exchange) return text('exchange_button', {card:'7' + suit(view.trump)});
      if (move.done) return text('no_declare');
      if (move.stock) return text('stock_button');
      if (move.pickup) return text('pickup_button');
      return null;
    };
    const playable = new Map();
    const card = (id, value, position, selectable = false) => {
      const [rank, symbol] = cardFace(value);
      if (!symbol || rank === undefined) return;
      const face = `${rank}${symbol}`;
      const type = symbol === '♥' || symbol === '♦' ? 'red_card' : 'black_card';
      scene.pieces.push({id: 'card_' + id, board: 'table', type, position, text: face});
      if (selectable) {
        const target = 'play_' + id;
        const option = permitted.get(value);
        const action = option?.swap !== undefined ? 'table_swap' :
          stage ? 'table_select_card' : selecting || option?.discard !== undefined ? 'table_discard' : 'table_play';
        scene.targets.push({id: target, board: 'table', position,
          hit_area: {x: -38, y: -45.5, width: 76, height: 91}, color: '#00000000',
          aria_label: (TABLE.action_table && option && describeAction(option)) || text(action, {card: face})});
        playable.set(target, selecting ? {select: value} : permitted.get(value));
      }
    };
    const control = (id, content, move) => {
      scene.controls.push({id, label: content, kind: 'button'});
      playable.set(id, move);
    };

    label('title', text('title'), 23, 16, 31);
    const acting = state.turn_of_player_indices?.[0];
    const winner = view.winner_team ?? view.winner;
    const winners = view.winners || (Number.isInteger(winner) && winner >= 0 ? [winner] : []);
    if (state.status === 'over') {
      const winning = (TABLE.choice_table && TABLE.team) && winners.length === 1 ?
        state.players.flatMap((_, i) => i % 2 === winners[0] ? [i] : []) :
        TABLE.team && !TABLE.contract ? [] : winners;
      const tied = TABLE.shared_outcome || TABLE.auction || TABLE.contract ? winners.length === state.players.length : winners.length > 1;
      const outcome = winning.length === 1 ? text('board_wins', {name: shortName(winning[0])})
        : view.draw || view.winner === -1 || tied ? text('board_draw')
          : (TABLE.contract || TABLE.choice_table) && winning.length ? text('table_team_wins', {names: winning.map(shortName).join(' · ')})
            : text('board_finished');
      label('status', outcome, 24, 55);
    } else if (active || Number.isInteger(acting)) {
      label('status', active ? text('board_turn') : text('board_wait', {name: shortName(acting)}), 24, 55);
    }

    const score = TABLE.auction && !TABLE.uses_points ? view.tricks :
      (TABLE.contract === 'rook' || TABLE.action_table && view.totals ? view.totals : view.scores) || view.points || view.tricks || view.tricks_won || view.deal_points || [];
    (state.players || []).forEach((_, i) => {
      const j = TABLE.team_scores ? i % 2 : i;
      if (typeof score[j] === 'number') label(`score_${i}`, `${shortName(i)} · ${score[j]}`,
        24 + (i % 3) * 202, 92 + Math.floor(i / 3) * 25, 16);
    });
    const currentTrump = suit(view.trump ?? view.trump_suit ??
      (Array.isArray(view.trumps) ? view.trumps[0] : view.trumps));
    const trumpCard = view.trump_card ?? view.trumpCard ?? view.upcard ?? view.up ?? view.decree;
    if (currentTrump) label('trump', text('table_trump', {suit: currentTrump}), 24, 146, 19, '#f3d183');
    if (TABLE.archived_table === 'koenigrufen' && view.called >= 0) {
      label('called', text('called_label',{suit:suit(view.called)}), 24, 146, 19, '#f3d183');
    }
    if (TABLE.archived_table === 'michigan' && view.needed) {
      const [rank,symbol] = cardFace(view.needed);
      label('needed',text('needed_card',{card:rank+symbol}),24,146,19,'#f3d183');
    }
    if (TABLE.archived_table === 'watten' && view.schlag) {
      label('schlag', text('schlag_only_info',{schlag:view.schlag}).split(' · ')[0], 232, 147, 17, '#f3d183');
    }
    if (trumpCard != null && trumpCard !== -1) card('trump', trumpCard, {x: 555, y: 173});
    const bidLabel = bid => TABLE.bid_names?.[bid] || text('table_bid', {n: bid});
    const currentBid = view.high_bid ?? view.bid ?? view.contract?.bid;
    if (currentBid > 0) label('bid', bidLabel(currentBid), 244, 146, 18, '#f3d183');
    if (Number.isInteger(view.trick_number)) label('trick', text('table_trick', {n: view.trick_number + 1}),
      24, 190, 18);
    if (Array.isArray(view.shown)) view.shown.forEach((value, index) => {
      const [rank, symbol] = cardFace(value);
      label('shown_' + index, String(rank) + symbol, 336 + index * 64, 146, 21, '#f3d183');
    });

    const playCards = trick => trick?.plays?.flatMap(play => play.cards.map(card => ({card,player:play.player})));
    const current = Array.isArray(view.trick) ? view.trick : view.trick?.cards || playCards(view.trick) || view.table || [];
    const lastTrick = view.last_trick || view.lastTrick || [];
    const trick = current.length ? current : (lastTrick.cards || playCards(lastTrick) || lastTrick);
    if (Array.isArray(trick)) trick.forEach((entry, i) => {
      const position = {x: 310 + (i - (trick.length - 1) / 2) * 90, y: 263};
      card('trick_' + i, entry.card ?? entry.c, position);
      const player = entry.player ?? entry.seat ?? entry.p;
      if (Number.isInteger(player)) label(`played_${i}`, shortName(player), position.x - 34, 314, 14);
    });
    if (cards.length) label('hand', text('table_hand'), 24, 351, 20, '#c7e3d6');
    const selectionId = selecting && message.event?.type === 'tap' ? /^play_hand_(\d+)$/.exec(message.event.id) : null;
    if (selectionId) {
      const index = Number(selectionId[1]);
      const value = cards[index];
      const marker = stage ? index : value;
      if (value !== undefined) {
        if (picked.includes(marker)) picked = picked.filter(card => card !== marker);
        else if (!stage || (picked.length < stage.max && (!stage.same_suit ||
            !picked.length || cards[picked[0]].slice(-1) === value.slice(-1)))) picked = [...picked,marker];
      }
    }
    const visibleCards = TABLE.action_table ? cards.slice(page*14, page*14+14) : cards;
    visibleCards.forEach((value, i) => {
      const row = Math.floor(i / 7);
      const count = Math.min(7, visibleCards.length - row * 7);
      const position = {x: 310 + ((i % 7) - (count - 1) / 2) * 84, y: 422 + row * 100};
      const index = i + page*14;
      const selected = picked.includes(stage ? index : value);
      if (permitted.has(value) || selected) scene.pieces.push({id: 'halo_' + i, board: 'table', type: 'halo', position});
      card('hand_' + index, value, position, selecting || permitted.has(value));
    });
    if (stage && picked.length >= stage.min && picked.length <= stage.max) {
      const chosen = picked.map(index => cards[index]);
      if (stage.key === 'bury') {
        ['S','H','D','C'].forEach(trump => control('stage_trump_'+trump, text('bury_button')+' · '+suit(trump),
          {type:'bury',cards:chosen,trump}));
      } else if (stage.key === 'swap') {
        control('stage_submit',chosen.length ? text('table_confirm_cards',{n:chosen.length}) : text('keep_all'),
          {type:'swap',cards:chosen});
      } else {
        control('stage_submit',text('table_confirm_cards',{n:chosen.length}),{[stage.key]:chosen});
      }
    }
    if (!stage && (selecting || active && exchange) &&
        (TABLE.exchange !== 'rams' || picked.length === 0 || picked.length === cards.length)) {
      control('discard_selection', text('table_discard_selection', {n: picked.length}),
        {discard: cards.filter(value => picked.includes(value))});
    }
    if (active && exchange && view.canFold) control('fold', text('table_fold'), {fold: true});
    if (page > 0) control('earlier', text('table_cards_before'));
    if (page + 1 < pages && TABLE.action_table) control('later', text('table_cards_after'));
    for (const [index, move] of options.entries()) {
      const value = handCard(move);
      if (value !== undefined && (!TABLE.action_table || permitted.get(value) === move)) {
        if (!TABLE.archived_table || cards.includes(value)) continue;
      }
      const label = (TABLE.action_table && describeAction(move)) || (move.trump !== undefined ? move.trump === 4 && TABLE.auction ? text('table_no_trump') :
        text('table_trump', {suit: suit(move.trump)}) :
        move.accept === true ? text('table_accept') : move.dark ? text('table_dark') :
        typeof move.bid === 'number' ? bidLabel(move.bid) :
          TABLE.contract === 'swedish_whist' && typeof move.bid === 'string' ? text(move.bid) : text('table_pass'));
      control('option_' + index, label, move);
    }
    const move = active && message.event?.type === 'tap' ? playable.get(message.event.id) : null;
    return {scene, ...(TABLE.multi_discard || TABLE.exchange || TABLE.action_table ? {local_state: {key, picked, page}} : {}),
      ...(move && move.select === undefined ? {make_move: move} : {})};
  }
};
