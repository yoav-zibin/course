const SUIT = {S:'♠', H:'♥', D:'♦', C:'♣'};

function cardKey(card) {
  if (card && typeof card === 'object') return (card.rank ?? card.r) + ':' + (card.suit ?? card.s);
  return card;
}

function face(card) {
  if (card === 'JK') return '★';
  if (typeof card === 'string') return card.slice(0, -1) + SUIT[card[card.length - 1]];
  if (card.s === 'SJ') return '★';
  if (card.s === 'BJ') return '✦';
  const rank = typeof card === 'number' ? card % 13 + 2 : card.rank ?? card.r;
  const suit = typeof card === 'number' ? 'CDHS'[Math.floor(card / 13)] : card.s ?? 'SHDC'[card.suit];
  return ({11:'J', 12:'Q', 13:'K', 14:'A',15:'2'}[rank] || rank) + SUIT[suit];
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => (strings[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(p => Array.from(p.name).slice(0, 13).join(''));
    const seat = state.acting_for_player_index;
    const top = v.plays?.[v.plays.length - 1]?.cards ?? v.pile ?? [v.top ?? v.pile_top ?? v.discard_top].filter(c => c != null);
    const hand = v.hand ?? [];
    const turn = state.turn_of_player_indices?.[0] ?? v.seat ?? v.to_move ?? v.turnSeat;
    const counts = v.counts ?? v.hand_counts;
    const active = state.status === 'ongoing' && !state.replay && seat === turn;
    const options = active ? v.portable_options : [];
    const key = state.move_count + ':' + seat + ':' + state.replay;
    let {page, picked, staged} = previous?.key === key ? previous : {page:0,picked:[],staged:null};
    const left = seat ?? 0;
    const row = v.rows?.[left] ?? [];
    const other = 1 - left;
    const cardIndices = new Map(hand.map((card, index) => [cardKey(card), index]));
    const byMove = new Map(options.map(o => [o, Array.isArray(o.play) ? o.play :
      (o.cards ?? []).map(card => cardIndices.get(cardKey(card)))]));
    const group = o => byMove.get(o);
    const includes = (a, b) => b.every(c => a.includes(c));
    const matches = (a, b) => a.length === b.length && includes(a, b);
    const maxPage = Math.max(0, Math.ceil(hand.length / 14) - 1);
    page = Math.min(page, maxPage);
    const scene = {labels:[], pieces:[], targets:[], controls:[]};
    const commands = new Map();
    let move;
    const tap = event?.type === 'tap' ? event.id : null;
    if (tap === 'shed_previous') page = Math.max(0, page - 1);
    if (tap === 'shed_next') page = Math.min(maxPage, page + 1);
    if (tap === 'shed_reset') { picked = []; staged = null; }
    const hit = /^shed_hand_(\d+)$/.exec(tap ?? '');
    if (active && hit) {
      const index = Number(hit[1]);
      const value = hand[index];
      if (v.phase === 'setup' && v.rows && options.some(o => o.swap?.hand === index)) staged = index;
      else if (options.some(o => o.play === index || (o.type === 'play' && o.card === value))) {
        const plays = options.filter(o => o.play === index || (o.type === 'play' && o.card === value));
        if (plays.length === 1) move = plays[0];
        else staged = index;
      } else if (picked.includes(index)) picked = picked.filter(i => i !== index);
      else if (options.some(o => includes(group(o), [...picked,index]))) picked = [...picked,index];
    }

    const label = (id, text, x, y, font_size, color='#f9ecd9') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const button = (id, text, action) => {
      scene.controls.push({id, label:text, kind:'button'});
      if (action) commands.set(id, action);
    };
    const card = (id, value, x, y, enabled = false, selected = false, action = null) => {
      if (value == null) return;
      const position = {x,y};
      const text = face(value);
      const warm = text.endsWith('♥') || text.endsWith('♦');
      const outline = selected ? 'selected' : enabled ? 'available' : 'quiet';
      scene.pieces.push({id:'edge_'+id,type:outline,position,board:'main',actions:[]},
        {id:'face_'+id,type:warm?'red':'dark',position,board:'main',text,actions:[]});
      if (enabled) {
        scene.targets.push({id, position, board:'main', color:'#00000000', aria_label:text,
          hit_area:{x:-34,y:-36,width:68,height:72}});
        if (action) commands.set(id, action);
      }
    };

    label('title', t('title'), 24, 14, 32);
    const winner = v.winner ?? v.matchWinner;
    const status = state.status === 'over' ?
      winner != null ? t(v.round ? 'wins_match' : 'wins',{name:names[winner]}) :
      v.loser != null ? t('loser',{name:names[v.loser]}) : t('shed_draw') :
      active ? t('shed_turn') : t('shed_wait',{name:names[turn] ?? ''});
    label('status', status, 24, 55, 21, '#b0d7ca');
    counts.forEach((count, i) => {
      const place = v.places?.indexOf(i) ?? -1;
      const line = place >= 0 ? t('shed_place',{name:names[i],place:place+1}) : names[i] + ' · ' + count + (v.scores ? ' · ' + v.scores[i] : '');
      label('count_'+i, line, 24 + i%3*200, 97+Math.floor(i/3)*25, 16,
        i === turn ? '#f6cc80' : '#dce9e2');
    });

    label('pile', t('shed_pile'), 24, 159, 20, '#f6cc80');
    if (!top.length) label('empty', t('shed_empty'), 24, 198, 18, '#b0d7ca');
    top.forEach((c,i) => card('pile_'+i, c, 56+i%8*74, 234+Math.floor(i/8)*78));
    const stock = v.stock ?? v.stock_count;
    if (stock != null) label('stock', t('shed_stock',{count:stock}), 445, 159, 16);
    if (v.currentSuit != null || v.top_suit) {
      const suit = SUIT[v.top_suit || 'SHDC'[v.currentSuit]];
      label('suit', t('shed_suit',{suit}), 445, 190, 16, '#b0d7ca');
    }
    if (v.round) label('round', t('round_line',{round:v.round,target:v.target}), 24, 283, 17, '#f6cc80');
    if (v.pending_draw) label('effect', t('pending_draw',{count:v.pending_draw}), 24, 283, 17, '#f6cc80');
    else if (v.demand_rank) label('effect', t(v.demand_rank === 'any' ? 'demand_any_text' : 'demand_rank_text',
      {rank:v.demand_rank}), 24, 283, 17, '#f6cc80');
    else if (v.revolution) label('effect', t('shed_revolution'), 24, top.length > 8 ? 361 : 283, 17, '#f6cc80');
    else if (v.rows && v.phase === 'setup' && active) label('effect', t('shed_swap'), 24, 273, 17, '#f6cc80');
    else if (v.first_move && active) label('effect', t('shed_opening'), 24, 283, 17, '#f6cc80');
    else if (v.opening && active) label('effect', t('opening_hint'), 24, 283, 17, '#f6cc80');

    if (v.rows) {
      label('row_a', seat != null ? t('your_row') : names[left], 24, 290, 17, '#b0d7ca');
      label('row_b', seat != null ? t('opponent_row') : names[other], 318, 290, 17, '#b0d7ca');
      for (const [i, stack] of row.entries()) {
        const id = 'shed_row_'+i;
        const option = options.find(o => o.swap ? o.swap.hand === staged && o.swap.up === i :
          !hand.length && o.cards?.length === 1 && o.cards[0] === stack.top);
        card(id, stack.top, 55+i*74, 353, Boolean(option), false, option);
        if (stack.size) label('size_'+i, String(stack.size), 53+i*74, 391, 14);
      }
      for (const [i, stack] of v.rows[other].entries()) {
        card('other_'+i, stack.top, 350+i*74, 353);
        if (stack.size) label('other_size_'+i, String(stack.size), 348+i*74, 391, 14);
      }
    }

    const handY = v.rows || top.length > 8 ? 425 : 338;
    if (hand.length) label('hand', t('shed_hand'), 24, handY, 20, '#b0d7ca');
    hand.slice(page*14, (page+1)*14).forEach((value,i) => {
      const index = page*14+i;
      const selected = staged === index || picked.includes(index);
      const legal = options.some(o => o.play === index || (o.type === 'play' && o.card === value) ||
        o.swap?.hand === index || includes(group(o), [...picked,index]));
      card('shed_hand_'+index, value, 63+i%7*82, handY+59+Math.floor(i/7)*82, selected || legal, selected);
    });
    if (page > 0) button('shed_previous',t('shed_previous'));
    if (page < maxPage) button('shed_next',t('shed_next'));
    if (picked.length || staged != null) button('shed_reset',t('shed_reset'));
    const selection = picked.length ? options.find(o => matches(group(o), picked)) : null;
    if (selection) button('shed_play',t('shed_play',{count:picked.length}),selection);
    options.forEach((o,i) => {
      if (o.swap || o.cards || Array.isArray(o.play)) return;
      if (o.suit != null || o.rank != null) {
        if (o.play !== staged && o.card !== hand[staged]) return;
        const symbol = SUIT[typeof o.suit === 'number' ? 'SHDC'[o.suit] : o.suit];
        button('shed_option_'+i, o.rank != null ? t('shed_demand',{rank:o.rank === 'any' ? t('rank_any') : o.rank}) :
          t('shed_declare',{suit:symbol}), o);
      } else if (o.draw || o.type === 'draw') button('shed_option_'+i,t('shed_draw_card'),o);
      else if (o.take || o.pickup) button('shed_option_'+i,t('shed_take'),o);
      else if (o.pass || o.type === 'pass') button('shed_option_'+i,t('shed_pass'),o);
      else if (o.ready) button('shed_option_'+i,t('shed_ready'),o);
    });
    if (!move && active) move = commands.get(tap);
    return {scene,local_state:{key,page,picked,staged},...(move ? {make_move:move} : {})};
  },
};
