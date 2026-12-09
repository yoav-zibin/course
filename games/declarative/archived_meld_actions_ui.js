const SUIT = {S:'♠', H:'♥', D:'♦', C:'♣', O:'●', E:'†', B:'╱'};
const RANK = {11:'J',12:'Q',13:'K',14:'A'};
const SPANISH = {O:'●', C:'♨', E:'†', B:'╱'};

function face(card) {
  if(typeof card==='number') {
    if(card>=52)return '★';
    const rank=card%13+1;
    return (rank===1?'A':RANK[rank]??rank) + '♣♦♥♠'[Math.floor(card/13)];
  }
  if(typeof card==='string') return card.slice(0,-1)+(BOARD.kind==='chinchon'?SPANISH:SUIT)[card[card.length - 1]];
  return (card.rank===1?'A':RANK[card.rank]??card.rank)+SUIT['SHDC'[card.suit]];
}

const gameUI = {
  reduce(message, previous) {
    const event=message.type==='ui_event'?message.event:null;
    const state=event?message.state_changed:message;
    const v=state.view;
    const strings={...WORDS,...state.strings};
    const t=(key,args={})=>(strings[key]??key).replace(/\{(\w+)\}/g,(_,n)=>args[n]??'');
    const style=BOARD.kind;
    const yaniv=style==='yaniv';
    const tonk=style==='tonk';
    const phom=style==='phom';
    const seat=state.acting_for_player_index;
    const turn=state.turn_of_player_indices?.[0];
    const active=state.status==='ongoing'&&!state.replay&&seat!=null&&turn===seat;
    const realSeat=active ? seat : state.my_player_index;
    const names=state.players.map(p=>Array.from(p.name).slice(0,14).join(''));
    const hand=(yaniv?v.hands[realSeat]:v.hand)??[];
    const options=active?v.board_options:[];
    const byValue=value=>hand.indexOf(value);
    const used=o=>o.phoms?[]:o.hit?[o.hit.card]:o.spread??(Array.isArray(o.cards)?o.cards.map(byValue):
      typeof o.discard==='number'?[o.discard]:typeof o.knock==='number'?[o.knock]:
      o.card!=null?[byValue(o.card)]:[]);
    const contains=(all,part)=>part.every(i=>all.includes(i));
    const eligible = options.map((move,i)=>({move,i,indices:used(move)}));
    const key=state.move_count+':'+seat;
    let {picked,page}=previous?.key===key?previous:{picked:[],page:0};
    const tap=event?.type==='tap'?event.id:'';
    const maxPage=Math.max(0,Math.ceil(hand.length/14)-1);
    if(tap==='meld_back')page=Math.max(0,page-1);
    if(tap==='meld_next')page=Math.min(maxPage,page+1);
    if(tap==='meld_clear')picked=[];
    const hit=/^meld_hand_(\d+)$/.exec(tap);
    if(active&&hit) {
      const i=Number(hit[1]);
      if(picked.includes(i))picked=picked.filter(value=>value!==i);
      else if(eligible.some(o=>contains(o.indices,[...picked,i])))picked=[...picked,i];
      else if(eligible.some(o=>o.indices.includes(i)))picked=[i];
    }

    const scene={pieces:[],labels:[],controls:[],targets:[]};
    const commands=new Map();
    const label=(id,text,x,y,font_size=19,color='#f9eddb')=>scene.labels.push({id,text,x,y,font_size,color});
    const button=(id,label,move)=>{scene.controls.push({id,label,kind:'button'});if(move)commands.set(id,move);};
    const piece=(id,type,x,y,text)=>scene.pieces.push({id,type,board:'main',position:{x,y},text,actions:[]});
    const card=(id,value,x,y,enabled=false,selected=false)=>{
      const name=value==null?'◇':face(value);
      if(enabled||selected)piece('edge_'+id,selected?'selected':'available',x,y);
      piece('card_'+id,value==null?'back':/[♥♦]$/.test(name)?'red':'dark',x,y,name);
      if(enabled)scene.targets.push({id,board:'main',position:{x,y},color:'#00000000',aria_label:name,
        hit_area:{x:-38,y:-42,width:76,height:84}});
    };
    const over=state.status==='over';
    const winner=v.winner??(v.winners?.length===1?v.winners[0]:null);
    const status=over?winner>=0&&winner!=null?t('meld_wins',{name:names[winner]}):t('meld_draw'):
      active?t('meld_turn'):t('meld_wait',{name:names[turn]});
    label('title',t('title'),24,16,33);
    label('status',status,24,56,20,'#b8d4cd');
    const counts=v.counts??v.hand_counts;
    counts.forEach((n,i)=>{
      const score=yaniv?v.scores[i]:null;
      const shown=score==null?n:n+' · '+score;
      label('count_'+i,names[i]+' · '+shown,24+i*297,100,17,i===turn?'#eac48a':'#f9eddb');
    });
    const top=yaniv?v.last:[v.top??v.discard_top].filter(c=>c!=null);
    label('pile',t('meld_pile'),24,151,20,'#eac48a');
    label('stock',t('meld_stock',{n:v.stock_count??v.stock}),430,151,16);
    top.forEach((value,i)=>card('pile_'+i,value,64+i*82,227));
    const groups=tonk?v.spreads:phom?v.shown:[];
    for(const [i,table] of groups.entries()){
      if(!table.length)continue;
      const values=table.map(group=>group.map(face).join(' ')).join(' · ');
      label('spreads_'+i,names[i]+' · '+Array.from(values).slice(0,46).join(''),165,200+i*35,15,'#b8d4cd');
    }
    const deadwood=v.my_deadwood;
    if(deadwood!=null)label('deadwood',t('meld_deadwood',{n:deadwood}),24,319,17);
    if(yaniv&&v.totals)label('round_totals',names.map((name,i)=>name+' · '+v.totals[i]).join('     '),24,319,17);
    if(hand.length)label('hand',t('meld_hand'),24,361,20,'#b8d4cd');
    hand.slice(page*14,(page+1)*14).forEach((value,i)=>{
      const index=page*14+i;
      card('meld_hand_'+index,value,63+i%7*83,433+Math.floor(i/7)*93,
        eligible.some(o=>o.indices.includes(index)),picked.includes(index));
    });
    if(page>0)button('meld_back',t('meld_back'));
    if(page<maxPage)button('meld_next',t('meld_next'));
    if(picked.length)button('meld_clear',t('meld_clear'));
    const labels=o=>{
      if(o.claim)return t('claim_button');
      if(o.draw)return t(o.draw==='stock'?'draw_stock_button':'draw_discard_button');
      if(o.hit)return t('meld_extend',{n:o.hit.spread+1});
      if(o.spread)return t('lay_spread_button');
      if(o.knock!=null)return t('knock_button');
      if(o.discard!=null)return t('meld_discard');
      if(o.type==='call'||o.type==='next')return t(o.type);
      if(o.type==='play')return t(o.take===-1?'meld_draw_after':'meld_take_after',{card:o.take===-1?'':face(o.take)});
      if(o.action==='eat')return t('eat_button');
      if(o.action==='show')return t('meld_show',{groups:o.phoms.map(g=>g.map(face).join(' ')).join(' · ')||'—'});
      if(o.action==='draw')return t('draw_button');
      if(o.action==='draw_stock'||o.action==='draw_discard')return t(o.action+'_button');
      if(o.action==='close')return t('meld_close');
      return t('meld_discard');
    };
    for(const {move,indices,i} of eligible) {
      if(indices.length && (indices.length!==picked.length || !contains(indices,picked)))continue;
      button('meld_option_'+i,labels(move),move);
    }

    const move=active?commands.get(tap):null;
    return {scene,local_state:{key,picked,page},...(move?{make_move:move}:{})};
  },
};
