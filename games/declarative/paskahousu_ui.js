const rank = card => card % 13 + 2;
const face = card => (({11:'J', 12:'Q', 13:'K', 14:'A'})[rank(card)] ?? rank(card))
  + '♣♦♥♠'[Math.floor(card / 13)];
const PAGE_SIZE = 14;

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(p => {
      const chars = Array.from(p.name);
      return chars.length > 13 ? chars.slice(0, 12).join('') + '…' : p.name;
    });
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0] ?? v.seat;
    const over = state.status === 'over' || v.loser != null || v.turns >= 200;
    const active = state.status === 'ongoing' && !over && !state.replay && seat === turn;
    const options = active ? v.choices : [];
    const legalRanks = new Set(options.filter(o => o.cards).map(o => rank(o.cards[0])));
    const hand = v.hand;
    const pages = Math.max(1, Math.ceil(hand.length / PAGE_SIZE));
    const key = [state.move_count, seat, active, Boolean(state.replay)].join(':');
    let {page, picked} = previous?.key === key ? previous : {page:0, picked:[]};
    const selectionRank = () => picked.length ? rank(hand[picked[0]]) : null;
    const canPick = card => legalRanks.has(rank(card)) &&
      (selectionRank() === null || rank(card) === selectionRank());
    const tap = event?.type === 'tap' ? event.id : null;
    let move;
    if (tap === 'shed_previous') page = Math.max(0, page - 1);
    if (tap === 'shed_next') page = Math.min(pages - 1, page + 1);
    if (active && tap === 'shed_reset') picked = [];
    const hit = /^shed_hand_(\d+)$/.exec(tap ?? '');
    if (active && hit) {
      const index = Number(hit[1]);
      if (index >= page * PAGE_SIZE && index < (page + 1) * PAGE_SIZE &&
          index < hand.length && canPick(hand[index])) {
        picked = picked.includes(index) ? picked.filter(i => i !== index) : [...picked, index];
      }
    }
    if (active) {
      if (tap === 'shed_play' && picked.length)
        move = {cards:[...picked].sort((a,b) => a-b).map(i => hand[i])};
      if (tap === 'draw') move = options.find(o => o.draw);
      if (tap === 'take') move = options.find(o => o.take);
    }

    const scene = {labels:[], pieces:[], targets:[], controls:[]};
    const label = (id, text, x, y, font_size, color = '#f9ecd9') =>
      scene.labels.push({id,text,x,y,font_size,color});
    const button = (id, text) => scene.controls.push({id,label:text,kind:'button'});
    const card = (id, value, x, y, enabled = false, selected = false) => {
      const position = {x,y};
      const text = face(value);
      scene.pieces.push(
        {id:'edge_'+value,type:selected?'selected':enabled?'available':'quiet',position,board:'main',actions:[]},
        {id:'face_'+value,type:Math.floor(value/13)%3?'red':'dark',position,board:'main',text,actions:[]});
      if (enabled) scene.targets.push({id,position,board:'main',color:'#00000000',
        aria_label:selected?t('ph_selected',{card:text}):text,
        hit_area:{x:-28,y:-32,width:56,height:64}});
    };

    const result = v.loser != null ? t('loser',{name:names[v.loser]}) : t('shed_draw');
    label('status', over ? result : active ? t('shed_turn') : t('turn',{name:names[turn]}),
      16, 14, 27, '#ffdc91');
    for (const [i, count] of v.counts.entries()) {
      const current = !over && i === turn;
      label('seat_'+i, (current ? '▶ ' : '') + names[i] + ' · ' + count,
        16 + i%2*210, 62 + Math.floor(i/2)*25, 18, current?'#ffdc91':'#dce9e2');
    }

    label('pile', t('shed_pile') + ' · ' + (v.pile_count ?? Number(v.top != null)),
      22, 158, 20, '#ffdc91');
    label('stock', t('shed_stock',{count:v.stock_count}), 247, 158, 20, '#ffdc91');
    if (v.top == null) label('empty', t('shed_empty'), 22, 202, 18);
    else card('top', v.top, 52, 219);
    const last = v.last;
    if (last) {
      const args = {name:names[last.seat], count:last.count, rank:last.card == null ? '' : face(last.card).slice(0,-1)};
      label('last', t('ph_'+last.kind,args), 16, 265, 17, '#b0d7ca');
      if (last.cleared) label('clear', t('ph_clear'), 16, 290, 17, '#ffdc91');
    }

    if (hand.length) {
      label('hand', t('shed_hand') + ' · ' + hand.length, 16, 324, 20);
      if (pages > 1) label('page', (page+1) + ' / ' + pages, 353, 324, 20);
    }
    if (active) {
      const prompt = picked.length ? 'ph_match' : !legalRanks.size ? 'ph_no_cards' :
        v.top == null ? 'ph_lead' : 'ph_choose';
      label('hint', t(prompt), 16, 354, 17, '#b0d7ca');
    }
    hand.slice(page*PAGE_SIZE, (page+1)*PAGE_SIZE).forEach((value,i) => {
      const index = page*PAGE_SIZE+i;
      card('shed_hand_'+index,value,34+i%7*62,414+Math.floor(i/7)*70,
        active && canPick(value),picked.includes(index));
    });

    if (picked.length && active) {
      button('shed_play',t('shed_play',{count:picked.length}));
      button('shed_reset',t('shed_reset'));
    }
    if (options.some(o => o.draw)) button('draw',t('ph_try'));
    if (options.some(o => o.take)) button('take',t('shed_take'));
    if (page > 0) button('shed_previous',t('shed_previous'));
    if (page < pages-1) button('shed_next',t('shed_next'));
    return {scene,local_state:{key,page,picked},...(move ? {make_move:move} : {})};
  },
};
