const SUIT = {S:'♠', H:'♥', D:'♦', C:'♣'};
const RANK = {11:'J', 12:'Q', 13:'K', 14:'A'};

function face(card) {
  if (typeof card === 'string') return card;
  if (card.r === 99) return '★';
  return (RANK[card.r] ?? card.r) + (SUIT[card.s] ?? card.s);
}

const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (id,args={}) => strings[id].replace(/\{(\w+)\}/g, (_, key) => args[key] ?? '');
    const names = state.players.map(p => Array.from(p.name).slice(0,13).join(''));
    const seat = state.acting_for_player_index;
    const turns = state.turn_of_player_indices ?? [];
    const ongoing = state.status === 'ongoing';
    const active = ongoing && !state.replay && turns.includes(seat);
    const over = state.status === 'over';
    const scene = {labels:[], pieces:[], targets:[], controls:[]};
    const commands = new Map();
    const label = (id,text,x,y,font_size=20,color='#f4e7d1') =>
      scene.labels.push({id,text,x,y,font_size,color});
    const button = (id,label,move) => {
      scene.controls.push({id,label,kind:'button'});
      commands.set(id,move);
    };
    const piece = (id,type,x,y,text) => scene.pieces.push({id,type,board:'main',position:{x,y},text,actions:[]});
    const card = (id,value,x,y,action = null) => {
      const text = value == null ? '◇' : face(value);
      const type = value == null ? 'back' : text.endsWith('♦') || text.endsWith('♥') ? 'red' : 'dark';
      piece('body_'+id,type,x,y,text);
      if (action) {
        scene.targets.push({id,board:'main',position:{x,y},aria_label:t('pass_card',{card:text}),
          color:'#00000000',hit_area:{x:-40,y:-49,width:80,height:98}});
        commands.set(id,action);
      }
    };

    label('title',t('title'),23,16,33);
    const status = over ? v.winner >= 0 && v.winner != null ? t('wins',{name:names[v.winner]}) : t('draw') :
      active ? t('your_turn') : t('waiting',{name:turns.length === 1 ? names[turns[0]] : ''});
    label('status',status,24,58,20,'#a9d3c7');
    const counts = v.counts ?? v.handCounts;
    counts.forEach((count,i) => {
      const turn = turns.includes(i);
      const progress = v.letters?.[i];
      const mark = v.spoons?.includes(i) ? ' ◆' : v.passed?.[i] ? ' ✓' : '';
      const caption = names[i]+' · '+(progress || count)+mark;
      label('player_'+i,caption,24+(i%3)*204,98+Math.floor(i/3)*25,16,turn?'#ffc879':'#eee1cb');
    });

    if (BOARD.kind === 'war') {
      label('round',t('round',{count:v.round}),24,186,18);
      label('stock',t('stake',{count:v.potCount}),455,186,18);
      const shown = v.faceUp.some(Boolean) ? v.faceUp : v.lastFaceUp;
      for (let i=0; i<2; i++) {
        card('battle_'+i,shown?.[i],190+i*238,303);
        label('battle_name_'+i,names[i],147+i*238,376,19);
      }
      if (v.warDepth) label('war',t('war'),24,414,20,'#ffc879');
      if (active) button('flip',t(v.warDepth?'flip_war':'flip'),{flip:true});
    } else if (BOARD.kind === 'ers') {
      const pile = v.pile;
      label('pile_count',t('stake',{count:pile.length}),24,186,18);
      if (v.challenge) label('challenge',t('challenge',{count:v.challenge.left}),355,186,18);
      const cards = pile.slice(-4);
      if (pile.length > cards.length) {
        card('bottom',pile[0],72,304);
        label('bottom_label',t('bottom'),31,369,14,'#a9d3c7');
      }
      if (cards.length) cards.forEach((value,i) => card('pile_'+i,value,206+i*101,304));
      else card('pile_empty',null,310,304);
      if (v.slap) label('slap_call',t('slap'),24,404,26,'#ffc879');
      if (active && !v.slap) button('flip',t('flip'),{type:'flip'});
      if (active && pile.length) button('slap',t('slap'),{type:'slap'});
    } else {
      label('round',t('round',{count:v.round}),24,186,18);
      label('spoons',t('spoons_left',{count:v.spoonsLeft}),410,186,18);
      const spoons = Math.max(0,v.aliveCount-1);
      for (let i=0; i<spoons; i++) {
        const x = 49+i*82;
        const color = i < v.spoons.length ? 'spoon_taken' : 'spoon';
        piece('handle_'+i,color+'_handle',x,263);
        piece('bowl_'+i,color+'_bowl',x,230);
      }
      const playerHand = v.hand ?? [];
      if (playerHand.length) label('hand',t('hand'),24,310,19,'#a9d3c7');
      playerHand.forEach((value,i) => card('hand_'+i,value,153+i*103,390,
        active && v.phase === 'pass' ? {kind:'pass',card:value} : null));
      const four = playerHand.length === 4 && playerHand.every(c=>c.slice(0,-1) === playerHand[0].slice(0,-1));
      if (active && (v.phase === 'grab' || (v.phase === 'pass' && four))) button('grab',t('grab'),{kind:'grab'});
      if (active && v.phase === 'roundEnd') button('next',t('next_round'),{kind:'next'});
      if (v.phase === 'roundEnd' && v.loser != null) label('missed',t('missed',{name:names[v.loser]}),24,457,18);
    }
    const move = event?.type === 'tap' ? commands.get(event.id) : null;
    return {scene,...(move ? {make_move:move} : {})};
  },
};
