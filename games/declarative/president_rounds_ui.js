const SUIT = {S:'♠', H:'♥', D:'♦', C:'♣'};
const PAGE_SIZE = 14;
const rankName = rank => ({11:'J', 12:'Q', 13:'K', 14:'A', 15:'2', 16:'★', 17:'✦'}[rank] ?? rank);
const face = card => rankName(card.r) + (SUIT[card.s] ?? '');
const cardKey = card => card.r + ':' + card.s;

const FEEDBACK = {
  'Dealt. 3 of clubs leads.':'opening_lead',
  'BOMB double-joker':'bomb_jokers',
  'QUAD BOMB':'bomb_quad',
  '2 clears':'bomb_two',
  'COMPLETION BOMB':'bomb_complete',
  'Match! skip next':'skip_feedback',
  'Trick won - lead':'trick_cleared',
  'Everyone passed - lead':'trick_cleared',
  'Round cap - leader wins':'round_limit',
  'Cap - leader wins':'move_limit',
};

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(p => Array.from(p.name).slice(0, 16).join(''));
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const over = state.status === 'over';
    const active = state.status === 'ongoing' && !state.replay && seat != null && seat === turn;
    const options = active ? v.portable_options ?? [] : [];
    const hand = v.hand ?? [];
    const indices = new Map(hand.map((card, i) => [cardKey(card), i]));
    const plays = options.filter(o => o.cards).map(move => ({
      move, indices: move.cards.map(card => indices.get(cardKey(card))),
    }));
    const key = state.move_count + ':' + seat + ':' + Boolean(state.replay);
    let {page, picked} = previous?.key === key ? previous : {page:0, picked:[]};
    const maxPage = Math.max(0, Math.ceil(hand.length / PAGE_SIZE) - 1);
    page = Math.min(page, maxPage);
    const canAdd = i => plays.some(play => play.indices.includes(i) &&
      picked.every(index => play.indices.includes(index)));
    const tap = event?.type === 'tap' ? event.id : null;
    if (tap === 'shed_previous') page = Math.max(0, page - 1);
    if (tap === 'shed_next') page = Math.min(maxPage, page + 1);
    if (tap === 'shed_reset') picked = [];
    const hit = /^shed_hand_(\d+)$/.exec(tap ?? '');
    if (active && hit) {
      const i = Number(hit[1]);
      if (i >= page * PAGE_SIZE && i < Math.min(hand.length, (page + 1) * PAGE_SIZE)) {
        if (picked.includes(i)) picked = picked.filter(index => index !== i);
        else if (canAdd(i)) picked = [...picked, i];
      }
    }

    const scene = {labels:[], pieces:[], targets:[], controls:[]};
    const label = (id, text, x, y, font_size, color='#f9ecd9') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const button = (id, text) => scene.controls.push({id, label:text, kind:'button'});
    const card = (id, value, x, y, enabled = false, selected = false) => {
      const position = {x,y};
      const warm = value.s === 'H' || value.s === 'D';
      const outline = selected ? 'selected' : enabled ? 'available' : 'quiet';
      scene.pieces.push({id:'edge_'+id,type:outline,position,board:'main',actions:[]},
        {id:'face_'+id,type:warm?'red':'dark',position,board:'main',text:face(value),actions:[]});
      if (enabled) {
        const aria = value.s === 'SJ' ? t('joker_small') : value.s === 'BJ' ? t('joker_big') : face(value);
        scene.targets.push({id, position, board:'main', color:'#00000000', aria_label:aria,
          hit_area:{x:-34,y:-36,width:68,height:72}});
      }
    };

    const status = over ?
      (v.matchWinner != null ? t('wins_match',{name:names[v.matchWinner]}) : t('match_finished')) :
      turn == null ? t('waiting') : t(v.pileCount ? 'turn_named' : 'lead_named',{name:names[turn]});
    label('status', status, 24, 12, 30);
    label('round', t('round_progress',{round:v.round, target:v.target}), 24, 48, 19, '#f6cc80');
    v.counts.forEach((count, i) => {
      const x = 24 + i%2*302;
      const y = 80 + Math.floor(i/2)*43;
      const place = v.finished.indexOf(i);
      const color = !over && i === turn ? '#f6cc80' : '#f9ecd9';
      label('name_'+i, place < 0 ? names[i] : t('shed_place',{name:names[i],place:place+1}), x, y, 20, color);
      label('count_'+i, t(v.passed[i] && place < 0 && !over ? 'score_cards_passed' : 'score_cards',
        {score:v.scores[i], count}), x, y+22, 16, '#b0d7ca');
    });

    const passSeat = /^P(\d+) passed$/.exec(v.lastEvent);
    const feedback = FEEDBACK[v.lastEvent];
    if (feedback) label('feedback', t(feedback), 24, 260, 20, '#f6cc80');
    else if (passSeat) label('feedback', t('pass_feedback',{name:names[Number(passSeat[1])-1]}), 24, 260, 20, '#f6cc80');
    else if (/^Round \d+ taxed$/.test(v.lastEvent)) label('feedback', t('exchange_done'), 24, 260, 20, '#f6cc80');

    if (!over) {
      label('pile', v.pileCount ? t('pile_from',{name:names[v.leader]}) : t('shed_empty'), 24, 300, 21, '#b0d7ca');
      v.pile.forEach((c,i) => card('pile_'+i, c, 59+i*76, 366));
      if (active) label('action_hint', t(!v.pileCount ? 'lead_hint' : !plays.length ? 'pass_only' : 'follow_hint',
        {count:v.pileCount}), 24, v.pileCount ? 407 : 350, 19);
    }

    if (hand.length && !over) {
      label('hand', t('hand_page',{page:page+1,pages:maxPage+1}), 24, 440, 20, '#b0d7ca');
      if (picked.length) label('selection', t('selected_faces',{cards:picked.map(i => face(hand[i])).join(' ')}),
        315, 440, 20, '#f6cc80');
      hand.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).forEach((value,i) => {
        const index = page * PAGE_SIZE + i;
        const selected = picked.includes(index);
        card('shed_hand_'+index, value, 59+i%7*82, 501+Math.floor(i/7)*79,
          active && (selected || canAdd(index)), selected);
      });
      if (page > 0) button('shed_previous',t('shed_previous'));
      if (page < maxPage) button('shed_next',t('shed_next'));
    }
    if (picked.length && active) button('shed_reset',t('shed_reset'));
    const selection = picked.length && plays.find(play => play.indices.length === picked.length &&
      picked.every(i => play.indices.includes(i)));
    const pass = options.find(o => o.pass);
    if (selection) button('shed_play',t('shed_play',{count:picked.length}));
    if (pass) button('shed_pass',t('shed_pass'));
    const move = active && (tap === 'shed_play' ? selection?.move : tap === 'shed_pass' ? pass : null);
    return {scene,local_state:{key,page,picked},...(move ? {make_move:move} : {})};
  },
};
