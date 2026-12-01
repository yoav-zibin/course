const RANK = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const SUIT = '♠♥♦♣';

function face(card) {
  return typeof card==='number' ? RANK[Math.floor(card/4)]+SUIT[card%4] :
    RANK[card.rank===14?0:card.rank-1]+SUIT[card.suit];
}

const gameUI = {
  reduce(message, previous) {
    const event=message.type==='ui_event'?message.event:null;
    const state=event?message.state_changed:message;
    const v=state.view;
    const strings={...WORDS,...state.strings};
    const t=(id,args={})=>strings[id].replace(/\{(\w+)\}/g,(_,name)=>args[name]??'');
    const multi=BOARD.multi;
    const seat=state.acting_for_player_index;
    const turns=state.turn_of_player_indices??[];
    const active=state.status==='ongoing'&&!state.replay&&seat!=null&&turns.includes(seat);
    const over=state.status==='over';
    const phase=multi?v.phase:'play';
    const hand=(multi?v.myHand:v.hand)??[];
    const names=state.players.map(p=>Array.from(p.name).slice(0,14).join(''));
    const key=state.move_count+':'+seat;
    const before=previous?.key===key?previous:{page:0,selected:[]};
    let {page,selected}=before;
    const tap=event?.type==='tap'?event.id:'';
    const maxPage=Math.max(0,Math.ceil(hand.length/14)-1);
    if(tap==='bluff_back')page=Math.max(0,page-1);
    if(tap==='bluff_more')page=Math.min(maxPage,page+1);
    if(tap==='bluff_clear')selected=[];
    const hit=/^bluff_card_(\d+)$/.exec(tap);
    if(active&&phase==='play'&&hit) {
      const i=Number(hit[1]);
      if(i<hand.length) {
        if(selected.includes(i))selected=selected.filter(index=>index!==i);
        else if(selected.length<4)selected=[...selected,i];
      }
    }

    const scene={pieces:[],labels:[],targets:[],controls:[]};
    const commands=new Map();
    const label=(id,text,x,y,font_size=18,color='#f6ead6')=>scene.labels.push({id,text,x,y,font_size,color});
    const button=(id,text,move)=>{scene.controls.push({id,label:text,kind:'button'});if(move)commands.set(id,move);};
    const paint=(id,type,text,x,y)=>scene.pieces.push({id,type,text,board:'main',position:{x,y},actions:[]});
    const card=(id,value,x,y,selected=false,hit=false)=>{
      const name=value==null?'◇':face(value);
      if(selected)paint('edge_'+id,'chosen','',x,y);
      paint('body_'+id,value==null?'back':/[♥♦]$/.test(name)?'red':'dark',name,x,y);
      if(hit)scene.targets.push({id,board:'main',position:{x,y},aria_label:name,color:'#00000000',
        hit_area:{x:-36,y:-39,width:72,height:78}});
    };
    label('title',t('title'),24,16,32);
    const status=over?v.winner>=0&&v.winner!=null?t('bluff_win',{name:names[v.winner]}):t('bluff_draw'):
      active?t(multi&&phase==='challenge'?'bluff_respond':'bluff_turn'):t('bluff_wait');
    label('status',status,24,57,21,'#bbd9d5');
    v.counts.forEach((count,i)=>label('count_'+i,names[i]+' · '+count,24+i%3*195,97+Math.floor(i/3)*24,16,
      turns.includes(i)?'#edc77e':'#f6ead6'));

    const rank=multi?RANK[v.reqRank]:v.claimRank==null?'':RANK[v.claimRank===14?0:v.claimRank-1];
    const claim=v.pending;
    label('pile',t('bluff_pile',{n:multi?v.pileCount:v.pile}),24,163,19,'#edc77e');
    if(!over&&phase==='play')label('rank',t('bluff_rank',{rank}),24,195,18);
    if(claim) {
      const claimed=multi?RANK[claim.claimed]:RANK[claim.rank===14?0:claim.rank-1];
      label('claim',t('bluff_claim',{name:names[claim.player??claim.seat],count:claim.count,rank:claimed}),24,227,19);
    }
    const reveal=multi?v.lastResult?.cards:v.revealed_claim;
    if(reveal?.length) {
      const lie=multi?v.lastResult.bluff:!v.lastEvent.truthful;
      label('reveal',t(lie?'bluff_lie':'bluff_true'),24,262,19,'#edc77e');
      reveal.forEach((value,i)=>card('reveal_'+i,value,169+83*i,333));
    } else {
      for(let i=0;i<Math.min(claim?.count??0,4);i++)card('claim_'+i,null,169+83*i,333);
    }

    if(hand.length)label('hand',t('bluff_hand'),24,399,20,'#bbd9d5');
    hand.slice(page*14,(page+1)*14).forEach((value,i)=>{
      const index=page*14+i;
      card('bluff_card_'+index,value,62+i%7*82,459+Math.floor(i/7)*90,selected.includes(index),
        active&&phase==='play'&&(selected.length<4||selected.includes(index)));
    });
    if(page>0)button('bluff_back',t('bluff_back'));
    if(page<maxPage)button('bluff_more',t('bluff_more'));
    if(active&&selected.length) {
      button('bluff_clear',t('bluff_clear'));
      if(multi)button('bluff_play',t('bluff_play',{count:selected.length,rank}),
        {kind:'play',cards:selected.map(index=>hand[index])});
      else {
        button('bluff_play',t('bluff_play',{count:selected.length,rank}),{challenge:false,play:{cards:selected}});
        if(claim)button('bluff_challenge_play',t('bluff_challenge_play'),{challenge:true,play:{cards:selected}});
      }
    }
    if(active&&claim)button('bluff_challenge',t('bluff_challenge'),multi?{kind:'bs'}:{challenge:true,play:null});
    if(active&&multi&&phase==='challenge')button('bluff_pass',t('bluff_pass'),{kind:'pass'});
    const move=active?commands.get(tap):null;
    return {scene,local_state:{key,page,selected},...(move?{make_move:move}:{})};
  },
};
