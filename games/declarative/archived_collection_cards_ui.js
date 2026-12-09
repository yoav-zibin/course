const gameUI = {
  reduce(message,previous) {
    const event=message.type==='ui_event'?message.event:null;
    const state=event?message.state_changed:message;
    const v=state.view;
    const s={...WORDS,...state.strings};
    const t=(id,args={})=>(s[id]??id).replace(/\{(\w+)\}/g,(_,k)=>args[k]??'');
    const game=BOARD.kind;
    const queens=game==='queens';
    const unicorns=game==='unicorns';
    const seat=state.acting_for_player_index;
    const turn=state.turn_of_player_indices?.[0];
    const active=state.status==='ongoing'&&!state.replay&&seat!=null&&seat===turn;
    const hand=v.hand??[];
    const options=active?v.options:[];
    const names=state.players.map(p=>Array.from(p.name).slice(0,14).join(''));
    const key=state.move_count+':'+seat;
    let {page,picked}=previous?.key===key?previous:{page:0,picked:null};
    const tap=event?.type==='tap'?event.id:'';
    const maxPage=Math.max(0,Math.ceil(hand.length/12)-1);
    if(tap==='earlier')page=Math.max(0,page-1);
    if(tap==='later')page=Math.min(maxPage,page+1);
    const selection=/^hand_(\d+)$/.exec(tap);
    const cardKey=i=>unicorns?hand[i]:i;
    if(active&&selection) {
      const i=Number(selection[1]);
      if(i<hand.length&&options.some(o=>o.card===cardKey(i)))picked=picked===i?null:i;
    }
    const scene={pieces:[],labels:[],controls:[],targets:[]};
    const commands=new Map();
    const label=(id,text,x,y,font_size=19,color='#f8ead6')=>scene.labels.push({id,text,x,y,font_size,color});
    const button=(id,label,move)=>{scene.controls.push({id,label,kind:'button'});if(move)commands.set(id,move);};
    const piece=(id,type,x,y,text)=>scene.pieces.push({id,type,board:'main',position:{x,y},text,actions:[]});
    const target=(id,x,y,aria_label)=>scene.targets.push({id,board:'main',position:{x,y},aria_label,
      hit_area:{x:-44,y:-43,width:88,height:86},color:'#00000000'});
    const propertyNames=t('color_names').split('|');
    const queenNames=t('card_names').split('|');
    const magicName=card=>card<20?'card_unicorn':card<28?'card_draw_two':card<34?'card_steal':card<40?'card_destroy':'card_baby';
    const descriptor=card=>{
      if(queens)return card<100?[String(card),String(card),'card_5']:
        [queenNames[card-100],['♛','⚔','⬟','✦','◈'][card-100],'card_'+(card-100)];
      if(unicorns)return [t(magicName(card)),card<20||card===40?'✦':card<28?'Ⅱ':card<34?'⇄':'×',
        'card_'+(card<20||card===40?0:card<28?1:card<34?2:3)];
      if(card<8)return [propertyNames[card],String(card+1),'card_'+card];
      if(card<20)return [t('collect_money',{n:card-10}),String(card-10),'card_5'];
      return [t(card===20?'rent_word':'steal_word'),card===20?'↗':'⇄','card_'+(card-20)];
    };
    const over=state.status==='over';
    const winner=v.winner??(v.winners?.length===1?v.winners[0]:null);
    const status=over?winner==null?t('collect_draw'):t('collect_wins',{name:names[winner]}):
      active?t('collect_turn'):t('collect_wait',{name:names[turn]});
    label('title',t('title'),24,16,32);
    label('status',status,24,57,20,'#c0d9da');
    let score;
    if(queens)score=v.points;
    else if(unicorns)score=v.stables.map(stable=>stable.length);
    else score=v.sets;
    for(const [i,name] of names.entries()){
      const x=25+i%2*298,y=122+Math.floor(i/2)*102;
      label('name_'+i,name,x,y,19,i===turn?'#f1ca8d':'#faeadc');
      const count=queens?v.queens[i].length:unicorns?v.stables[i].length:0;
      if(queens||unicorns) {
        label('progress_'+i,t(queens?'collect_queens':'collect_stable',{n:queens?score[i]:count}),x,y+28,16,'#c0d9da');
        if(queens&&count)label('tiles_'+i,v.queens[i].join(' · '),x,y+51,15);
      } else {
        const cash=v.banks[i].reduce((a,b)=>a+b,0);
        label('progress_'+i,t('collect_sets',{n:score[i],cash}),x,y+28,16,'#c0d9da');
        const counts=Array.from({length:8},(_,color)=>v.tables[i].filter(c=>c===color).length);
        counts.forEach((n,color)=>{if(n)piece('property_'+i+'_'+color,'dot_'+color,x+14+color*33,y+68,String(n));});
      }
    }
    if(queens)label('stock',t('collect_sleeping',{n:v.sleeping_left}),25,320,20,'#f1ca8d');
    if(unicorns)label('stock',t('collect_deck',{n:v.deckCount}),25,320,20,'#f1ca8d');
    label('hand',t('collect_hand'),25,369,20,'#c0d9da');
    hand.slice(page*12,(page+1)*12).forEach((card,i)=>{
      const index=page*12+i;
      const [name,symbol,color]=descriptor(card);
      const x=58+i%6*100,y=448+Math.floor(i/6)*100;
      if(picked===index)piece('edge_'+index,'selected',x,y);
      piece('card_'+index,color,x,y,symbol);
      label('caption_'+index,Array.from(name??'').slice(0,16).join(''),x-40,y+45,12);
      if(options.some(o=>o.card===cardKey(index)))target('hand_'+index,x,y,name??String(card));
    });
    if(page>0)button('earlier',t('collect_previous'));
    if(page<maxPage)button('later',t('collect_more'));
    if(active&&unicorns&&options.some(o=>o.draw))button('draw',t('draw_button'),{draw:true});
    if(active&&(unicorns&&options.some(o=>o.pass)||!queens&&!unicorns)) {
      button('pass',t(unicorns?'pass_button':'pass_word'),unicorns?{pass:true}:{card:-1,target:-1,take:-1});
    }
    if(picked!=null&&hand[picked]!=null) {
      const choices=options.filter(o=>o.card===cardKey(picked));
      const card=hand[picked];
      choices.forEach((move,i)=>{
        let action=t('collect_play',{card:descriptor(card)[0]});
        if(move.card2>=0)action=t('collect_pair',{card:descriptor(card)[0]});
        else if(move.target>=0)action=unicorns||queens?t('collect_target',{name:names[move.target]}):
          t('collect_take',{name:names[move.target],card:descriptor(v.tables[move.target][move.take])[0]});
        button('action_'+i,action,move);
      });
    }
    const move=active?commands.get(tap):null;
    return {scene,local_state:{key,page,picked},...(move?{make_move:move}:{})};
  },
};
