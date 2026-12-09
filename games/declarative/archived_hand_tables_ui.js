const GESTURES=['P','S','D','W','F','C'];
const GOITA_KIND=[0,0,1,1,2,2,3,3,3,3,4,4,4,4,5,5,5,5,6,6,6,6,7,7,7,7,7,7,7,7,7,7];
const GOITA_GLYPH=['王','飛','角','金','銀','桂','香','歩'];
const BONUSES=[[21,1],[9,2],[49,3],[37,4],[18,5]];
const RANK='A23456789'.split('').concat(['10','J','Q','K']);
const SUIT='♣♦♥♠';

function cardFace(card) {
  return RANK[(card%13+1)%13] + SUIT[Math.floor(card/13)];
}

const gameUI={
  reduce(message,previous) {
    const event=message.type==='ui_event'?message.event:null;
    const state=event?message.state_changed:message;
    const v=state.view;
    const mode=BOARD.kind;
    const spell=mode==='spellbinder';
    const goita=mode==='goita';
    const s={...WORDS,...state.strings};
    const t=(key,args={})=>(s[key]??key).replace(/\{(\w+)\}/g,(_,id)=>args[id]??'');
    const names=state.players.map(p=>Array.from(p.name).slice(0,14).join(''));
    const turn=state.turn_of_player_indices?.[0];
    const seat=state.acting_for_player_index;
    const active=state.status==='ongoing'&&!state.replay&&seat!=null&&turn===seat;
    const over=state.status==='over';
    const key=state.move_count+':'+seat;
    let [left,right]=previous?.key===key?previous.picked:[null,null];
    let page=previous?.key===key?previous.page:0;
    const tap=event?.type==='tap'?event.id:'';
    const commands=new Map();
    const scene={pieces:[],targets:[],labels:[],controls:[]};
    const label=(id,text,x,y,font_size=20,color='#f7e8d9')=>scene.labels.push({id,text,x,y,font_size,color});
    const tile=(id,type,text,x,y,hit)=>{
      scene.pieces.push({id:'tile_'+id,type,text,board:'main',position:{x,y},actions:[]});
      if(hit) {
        scene.targets.push({id,board:'main',position:{x,y},aria_label:hit.label,color:'#00000000',
          hit_area:{x:-36,y:-39,width:72,height:78}});
        if(hit.move)commands.set(id,hit.move);
      }
    };
    const button=(id,label,move)=>{
      scene.controls.push({id,label,kind:'button'}); if(move)commands.set(id,move);
    };
    const winner=goita&&v.winner>=0&&v.winner!=null?[v.winner,v.winner+2]:v.winners??[];
    const status=over?winner.length&&(!spell||winner.length===1)?
      t('table_wins',{name:winner.map(i=>names[i]).join(' · ')}):t('table_draw'):
      active?t('table_turn'):t('table_wait',{name:names[turn]});
    label('title',t('title'),24,15,33);
    label('status',status,24,57,21,'#c0dcd6');

    if(spell) {
      v.hp.forEach((hp,i)=>{
        const x=25+i*300;
        label('wizard_'+i,names[i],x,97,18);
        label('hp_'+i,'♥'.repeat(hp)+'♡'.repeat(6-hp),x,128,27,i?'#8ac5d2':'#eb9298');
        const [first,second]=v.history[i];
        label('history_'+i,[first,second].filter(Boolean).join('  ·  '),x,168,22,'#edd693');
      });
      label('rules_1','PP · '+t('shield')+'    SD · '+t('missile'),24,226,20);
      label('rules_2','WFP · '+t('wounds'),24,259,20);
      const selection=/^(left|right)_(\d)$/.exec(tap);
      if(active&&selection) {
        if(selection[1]==='left')left=Number(selection[2]);
        else right=Number(selection[2]);
      }
      if(active) {
        for(const [side,current,y] of [['left',left,358],['right',right,489]]) {
          label('hand_'+side,t('hand_'+side),24,y-65,20,'#c0dcd6');
          GESTURES.forEach((gesture,i)=>tile(side+'_'+i,i===current?'selected':'cool',gesture,
            65+i*98,y,{label:t('hand_'+side)+' · '+gesture}));
        }
        if(left!=null&&right!=null)button('cast',t('cast'),{gesture:left*6+right});
      }
    } else {
      const options=active?(goita?v.options:v.choices):[];
      const hand=goita?v.your_hand:v.hand;
      const counts=v.counts;
      const pieceNames=goita?t('types').split('|'):[];
      const glyph=card=>goita?GOITA_GLYPH[GOITA_KIND[card]]:cardFace(card);
      const color=card=>goita?'cool':/[♦♥]$/.test(cardFace(card))?'red':'cool';
      counts.forEach((count,i)=>{
        const score=goita?v.scores[i%2]:v.bonuses[i];
        label('seat_'+i,names[i]+' · '+count+(score?' · +'+score:''),24+i%3*198,96+Math.floor(i/3)*23,15,
          i===turn?'#efd693':'#f7e8d9');
      });
      const top=goita?v.attack:v.last;
      if(top>=0)tile('top',color(top),glyph(top),304,234);
      if(goita) {
        if(top>=0)label('attack',t('attack_line',{name:names[v.attack_by],piece:pieceNames[GOITA_KIND[top]],
          passes:v.passes}),24,187,16,'#efd693');
      } else {
        label('required',v.need<0?t('table_lead'):t('table_need',{rank:RANK[v.need]}),24,178,18,'#efd693');
        BONUSES.forEach(([card,value],i)=>{
          const x=41+i*120;
          label('bonus_'+i,cardFace(card)+'  +'+value,x,298,19,'#efd693');
        });
      }
      if(tap==='earlier')page=Math.max(0,page-1);
      const lastPage=Math.max(0,Math.ceil(hand.length/14)-1);
      if(tap==='later')page=Math.min(lastPage,page+1);
      label('hand',t('table_hand'),24,347,20,'#c0dcd6');
      hand.slice(page*14,(page+1)*14).forEach((card,i)=>{
        const action=options.find(o=>(o.attack??o.defend??o.card)===card);
        const id='hand_'+(page*14+i), x=58+i%7*85, y=420+Math.floor(i/7)*88;
        if(action)tile('highlight_'+id,'edge','',x,y);
        tile(id,color(card),glyph(card),x,y,action?
          {label:goita?pieceNames[GOITA_KIND[card]]:glyph(card),move:action}:null);
      });
      if(page>0)button('earlier',t('table_previous'));
      if(page<lastPage)button('later',t('table_more'));
      if(options.some(m=>m.pass))button('pass',t(goita?'pass_word':'pass'),{pass:true});
    }
    const move=active?commands.get(tap):null;
    return {scene,local_state:{key,picked:[left,right],page},...(move?{make_move:move}:{})};
  },
};
