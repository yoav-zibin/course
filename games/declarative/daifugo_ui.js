const SUITS = {S:'♠', H:'♥', D:'♦', C:'♣'};

function face(card) {
  return card === 'JK' ? '★' : card.slice(0, -1) + SUITS[card.slice(-1)];
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(player => Array.from(player.name).slice(0, 16).join(''));
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0] ?? view.to_move;
    const top = view.plays[view.plays.length - 1];
    const over = state.status === 'over' || view.phase === 'over';
    const active = state.status === 'ongoing' && !over && !state.replay && seat === turn;
    const options = active ? view.portable_options ?? [] : [];
    const plays = options.filter(option => option.type === 'play');
    const pass = options.find(option => option.type === 'pass');
    const key = state.move_count + ':' + seat + ':' + Boolean(state.replay);
    let picked = active && previous?.key === key ? previous.picked : [];
    const extendsSelection = (option, cards) => cards.every(card => option.cards.includes(card));
    const canPick = card => plays.some(option => extendsSelection(option, [...picked, card]));
    const tap = event?.type === 'tap' ? event.id : null;
    const hit = /^shed_hand_(\d+)$/.exec(tap ?? '');
    if (active && hit) {
      const card = view.hand[Number(hit[1])];
      if (picked.includes(card)) picked = picked.filter(value => value !== card);
      else if (card && canPick(card)) picked = [...picked, card];
    }
    if (tap === 'shed_reset') picked = [];
    const play = plays.find(option => picked.length === option.cards.length && extendsSelection(option, picked));
    const move = tap === 'shed_play' ? play : tap === 'shed_pass' ? pass : null;

    const scene = {labels:[], pieces:[], targets:[], controls:[]};
    const label = (id, text, x, y, fontSize, color = '#f9ecd9') =>
      scene.labels.push({id, text, x, y, font_size:fontSize, color});
    const button = (id, text, enabled) =>
      scene.controls.push({id, label:text, kind:'button', disabled:!enabled});
    const card = (id, value, x, y, outline, selectable, scale = 1) => {
      const position = {x,y};
      const text = face(value);
      const type = value === 'JK' ? 'joker' : /[♥♦]$/.test(text) ? 'red' : 'dark';
      scene.pieces.push({id:'edge_'+id,type:outline,position,board:'main',scale,actions:[]},
        {id:'face_'+id,type,position,board:'main',scale,text,actions:[]});
      if (selectable) scene.targets.push({id, position, board:'main', color:'#00000000',
        aria_label:t('play_card',{card:text}), hit_area:{x:-34,y:-29,width:68,height:58}});
    };

    label('title', t('title'), 20, 9, 30);
    const status = over ? view.winner == null ? t('over') : t('wins',{name:names[view.winner]}) :
      active ? t('your_move',{name:names[seat]}) : t('shed_wait',{name:names[turn] ?? ''});
    label('status', status, 20, 45, 22, '#ffcf80');
    view.hand_counts.forEach((count, index) => {
      const place = (view.places ?? view.finished).indexOf(index);
      const text = place >= 0 ? t('finished_place',{name:names[index],place:place+1}) :
        t('player_cards',{name:names[index],count});
      label('count_'+index, text, 20, 78+index*24, 19, !over && index === turn ? '#ffcf80' : '#e0eee8');
    });

    const last = view.last_action;
    const pileTitle = top ? t('daifugo_top',{name:names[top.seat]}) : t('shed_empty');
    label('pile', pileTitle, 20, 157, 20, '#ffcf80');
    const cards = top?.cards ?? last?.cards ?? [];
    cards.forEach((value,index) => card('pile_'+index,value,40+index%7*65,203+Math.floor(index/7)*46,
      top ? 'available' : 'quiet',false,.75));
    if (last?.cleared === 'eight') {
      label('feedback', t('daifugo_cut',{name:names[last.seat]}), 20, 276, 18);
    } else if (last?.cleared === 'passes') {
      label('feedback', t('daifugo_clear'), 20, 276, 18);
    } else if (last?.skipped != null) {
      label('feedback', t('daifugo_skip',{name:names[last.skipped]}), 20, 276, 18);
    } else if (last && !last.cards) {
      label('feedback', t('daifugo_passed',{name:names[last.seat]}), 20, 276, 18);
    }
    label('ranks', t(view.revolution ? 'shed_revolution' : 'daifugo_ranks'), 20, 302, 18, '#ffcf80');
    if (view.pending_rev && !over) label('pending', t('daifugo_pending'), 20, 326, 18, '#ffcf80');

    if (active) {
      const hint = view.first_move ? 'shed_opening' : !top ? 'daifugo_lead' :
        plays.length ? 'daifugo_beat' : 'daifugo_no_beat';
      label('hint', t(hint), 20, 354, 19, '#c3ecdf');
    } else if (seat == null && !state.replay && !over) {
      label('hint', t('spectating'), 20, 354, 19, '#c3ecdf');
    }
    if (view.hand.length) label('hand', picked.length ? t('selected_count',{count:picked.length}) : t('hand_label'),
      20, 382, 18, '#c3ecdf');
    view.hand.forEach((value,index) => {
      const selected = picked.includes(value);
      const legal = canPick(value);
      card('shed_hand_'+index,value,44+index%6*77,433+Math.floor(index/6)*62,
        selected ? 'selected' : legal ? 'available' : 'quiet', selected || legal);
    });
    if (active) {
      button('shed_play', picked.length ? t('play_selected_count',{count:picked.length}) : t('play_selected'), Boolean(play));
      if (top) button('shed_pass',t('pass'),Boolean(pass));
      if (picked.length) button('shed_reset',t('shed_reset'),true);
    }
    return {scene, local_state:{key,picked}, ...(move ? {make_move:move} : {})};
  },
};
