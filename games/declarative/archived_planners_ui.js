const BADGES=['◆','●','▲','■','✦'];
const COLORS=['#e5aaa0','#a8bce7','#e7c681','#a7ccac','#c8add3'];
const ZONES=['market','cathedral','studio','workshop','theatre'];
const PIGMENTS=['red','yellow','blue','orange','green','purple'];
const TASKS=['palace','church','trade','grain','tax','recruit5','recruit3','recruit1','combatA','combatB','bid'];
const EXPEDITION=['end_turn','camp','recruit','activate','place','plan','skip','move','gain','choose','complete',
  'choose','choose','choose','choose','choose','choose'];
const m=(type,a=0,b=0,c=0,values='')=>({type,a,b,c,values});

function wallenstein(ctx){
  const {v,t,names,active,actor,event,tap,local,scene,label,piece,hit,button}=ctx;
  const alpha=BOARD.alphabet, at=i=>t('county_'+i);
  const card=c=>{
    const i=alpha.indexOf(c);
    return c==='-'?t('blank'):i<0?t('unknown'):i<45?at(i):t('bid')+' '+(i-45);
  };
  const places=v.provinces.split('/').map(rec=>rec.split(':').map(Number));
  const coord=i=>[58+(i%9)*70,216+Math.floor(i/9)*70];
  label('year',t('year',{year:v.year,n:v.year})+' · '+t(v.phase),23,100,20);
  names.forEach((name,i)=>{
    const [cash,rice]=v.players[i].split(':');
    label('house_'+i,BADGES[i]+' '+name+' · '+v.scores[i]+' / '+cash+' / '+rice,24+i%3*215,138+Math.floor(i/3)*24,15);
  });
  const atRoom=/^county_(\d+)$/.exec(tap);
  if(atRoom)local.site=local.site===+atRoom[1]?null:+atRoom[1];
  const options=active?v.choices.map((text,i)=>{
    const [group,x,y]=text.split(':'),a=+x;
    const loc=group==='d'?(a===2?null:v.offers[a]):['w','m'].includes(group)&&a>=0?a:null;
    const key={d:'pick',r:'recycle',b:'position',w:'riot'}[group]??(a<0?'stay':'move');
    const title=t(key,{county:group==='d'?a===2?t('blind'):at(v.offers[a]):at(a),
      count:y,position:a+1,bonus:t('bonus_'+v.bonuses[a])});
    return {i,loc,title,move:{action:i}};
  }):[];
  for(const [i,p] of places.entries()){
    const [x,y]=coord(i);
    const land=local.site===i?'selected':p[0]===-2?'special':p[0]<0?'unowned':'color_'+p[0];
    piece('province_'+i,land,x,y,p[1]>0?String(p[1]):'');
    label('county_name_'+i,Array.from(at(i)).slice(0,9).join(''),x-28,y+17,12,'#2d3e45');
    if(p[2]>0)label('buildings_'+i,'◆ '+p[2],x+11,y-26,11,'#314247');
    if(active&&options.some(o=>o.loc===i))hit('county_'+i,x,y,67,68,at(i));
  }
  const cards=v.ownCards;
  if(cards)label('your_cards',t('own_cards')+' · '+Array.from(cards).slice(0,11).map(card).join(' / '),24,578,15);
  if(!active)return;
  if(v.phase==='plan'){
    if(!local.plan)local.plan=v.suggestedPlan||v.ownPlan;
    if(event?.type==='change'&&/^campaign_plan_\d+$/.test(event.id)&&typeof event.value==='string'){
      const index=Number(event.id.slice(14));
      if(index>=0&&index<11&&(cards.includes(event.value)||event.value==='-')){
        local.plan=local.plan.slice(0,index)+event.value+local.plan.slice(index+1);
      }
    }
    const choices=[...new Set([...cards,...(v.blankQuota?['-']:[])])].map(value=>({value,label:card(value)}));
    for(let i=0;i<11;i++){
      const chosen=local.plan[i];
      scene.controls.push({id:'campaign_plan_'+i,kind:'choice',label:t(TASKS[i]),value:choices.some(c=>c.value===chosen)?chosen:'_',
        options:[{value:'_',label:t('unknown')},...choices]});
    }
    const marked=[...local.plan].filter(c=>c!=='-');
    const valid=local.plan.length===11&&marked.every(c=>cards.includes(c))&&new Set(marked).size===marked.length&&
      11-marked.length===v.blankQuota&&(alpha.indexOf(local.plan[10])<45||alpha.indexOf(local.plan[10])-45<=+v.players[actor].split(':')[0]);
    if(v.suggestedPlan)button('campaign_recommend',t('suggest_plan'),{plan:v.suggestedPlan});
    if(valid)button('campaign_confirm',t('commit'),{plan:local.plan});
  }else{
    const filtered=options.filter(o=>local.site==null||o.loc===local.site);
    if(local.site!=null)button('campaign_clear',t('campaign_all'));
    paged(filtered,ctx);
  }
}

function paged(options,{t,tap,local,button}){
  const last=Math.max(0,Math.ceil(options.length/16)-1);
  if(tap==='campaign_previous')local.page=Math.max(0,local.page-1);
  if(tap==='campaign_next')local.page=Math.min(last,local.page+1);
  let index=Math.min(local.page,last);
  const visible=options.slice(index*16,(index+1)*16);
  visible.forEach(o=>button('campaign_pick_'+o.i,o.title,o.move));
  if(index>0)button('campaign_previous','‹');
  if(index<last)button('campaign_next','›');
}

function lewis(ctx){
  const {v,t,names,active,tap,local,label,piece,hit,button,scene}=ctx;
  const cards=s=>s?s.split(',').map(Number):[];
  const card=i=>i==null||i<0?'—':BOARD.cards[i]??String(i+1);
  const steps=16;
  const xy=n=>{
    const i=Math.max(0,Math.min(steps-1,Math.floor(n/(BOARD.finish/(steps-1)))));
    return [52+(i%8)*82,230+Math.floor(i/8)*101];
  };
  v.players.forEach((p,i)=>{
    const x=24+i*326;
    label('party_'+i,BADGES[i]+' '+names[i]+' · '+p.workers+' '+t('workers'),x,99,18);
    label('supplies_'+i,'◒ '+p.resources.split(',').join('  /  '),x,136,16);
  });
  for(let i=0;i<steps;i++){
    const x=52+(i%8)*82,y=230+Math.floor(i/8)*101;
    piece('coast_'+i,i<8?'river':'mountain',x,y,String(i+1));
  }
  v.players.forEach((p,i)=>{
    const [x,y]=xy(p.scout),[u,w]=xy(p.camp);
    piece('scout_'+i,'badge_'+i,x+(i?13:-13),y,'▲');
    piece('camp_'+i,'badge_'+i,u+(i?16:-16),w+24,'◆');
  });
  label('market',t('market'),24,402,20);
  cards(v.market).forEach((id,i)=>{
    const x=75+i*129;
    piece('market_card_'+i,'portfolio',x,465);
    label('market_name_'+i,Array.from(card(id)).slice(0,15).join(''),x-48,454,14,'#304149');
  });
  label('hand',t('hand'),24,544,20);
  cards(v.hand).forEach((id,i)=>{
    const x=61+i%7*91,y=604+Math.floor(i/7)*67;
    piece('exp_card_'+i,'portfolio',x,y);
    label('exp_name_'+i,Array.from(card(id)).slice(0,13).join(''),x-37,y-10,12,'#31424a');
  });
  if(!active)return;
  const options=v.options.map((s,i)=>{
    const [code,text,extra]=s.split('|'),args=cards(text),info=cards(extra);
    const n=Number(code),key=EXPEDITION[n];
    const title=t(key,{time:info[0],scout:info[1],camp:info[2],card:card(info[0]),support:card(info[1]),
      workers:info[2],power:info[3],place:info[0]+1,cost:info.slice(1,5).join(' / '),
      discard:card(info[3]),terrain:info[0]?t('mountain'):t('river'),count:info[1]})+
      (n>=5&&args.length?' · '+args.map(x=>x<0?'—':x).join(' / '):'');
    return {i,title,group:code,move:{code:n,args}};
  });
  const groups=[...new Set(options.map(o=>o.group))];
  if(local.group==null&&options.length>16){
    groups.forEach(g=>button('campaign_group_'+g,t(EXPEDITION[+g])));
  }else paged(options.filter(o=>local.group==null||o.group===local.group),ctx);
  if(local.group!=null)button('campaign_clear',t('campaign_all'));
}

function fresco(ctx){
  const {v,t,names,active,actor,event,tap,local,scene,label,piece,hit,button}=ctx;
  const F=BOARD.fresco;
  const index=ch=>F.alphabet.indexOf(ch);
  const work=v.n===4?F.wake4:F.wake3;
  const paint=v.paints?v.paints.split(',').map(Number):Array(6).fill(0);
  const peek=n=>PIGMENTS[n];
  const have=recipe=>recipe.every((n,i)=>paint[i]>=n);
  const dummy=v.n===2&&v.performer===2;
  const cathedral=v.location===1||v.final&&v.location===4;
  const dist=(a,b)=>Math.max(Math.abs(Math.floor(a/5)-Math.floor(b/5)),Math.abs(a%5-b%5));
  const bonus=(b,a)=>a===b?3:dist(a,b)===1?2:0;
  const colors=list=>[...list].map(c=>t(peek(+c))).join(' / ');
  function scoreDirections(amount){
    const target=v.scores[v.performer]+amount;
    const set=new Set(v.scores.filter((_,i)=>i!==v.performer&&v.starts[i]<0));
    if(!amount||!set.has(target))return [0];
    let back=target;
    while(set.has(back))back--;
    return back>=1?[-1,1]:[1];
  }
  if(!local.plan)local.plan=v.recommended?.type==='plan'?[...v.recommended.values].map(Number):[0,0,0,0,0];
  if(active&&event?.type==='change'&&/^worker_\d+$/.test(event.id)){
    const i=Number(event.id.slice(7));
    local.plan=local.plan.map((n,k)=>k===i?Math.max(0,Math.min(3,Math.floor(event.value))):n);
  }
  const focused=/^fresco_(tile|booth)_(\d+)$/.exec(tap);
  if(active&&focused){
    local.site=+focused[2];local.group=focused[1];local.page=0;
  }
  if(tap==='fresco_altar'){local.group='altar';local.site=null;local.page=0;}
  label('round',t('round',{round:v.round,n:v.round})+' · '+(v.final?t('final_round'):t(ZONES[v.location])),24,102,20);
  v.scores.forEach((p,i)=>{
    const name=names[i]??t('leonardo');
    label('artist_'+i,BADGES[i]+' '+name+' · '+p,24+i%2*326,134+Math.floor(i/2)*27,17);
  });
  const legalTiles=(()=>{
    if(!active||v.phase!=='act'||!cathedral)return [];
    const avail=[...v.board].flatMap((ch,i)=>ch==='-'?[]:[i]);
    if(!dummy)return avail.filter(i=>have(F.recipes[index(v.board[i])]));
    const neighbors=avail.filter(i=>[5,1].includes(Math.abs(i-v.leoPos))&&
      (Math.abs(i-v.leoPos)===5||Math.floor(i/5)===Math.floor(v.leoPos/5)));
    if(neighbors.length)return neighbors;
    const lowest=Math.min(...avail.map(i=>F.points[index(v.board[i])]));
    return avail.filter(i=>F.points[index(v.board[i])]===lowest);
  })();
  for(const [i,ch] of [...v.board].entries()){
    const x=95+i%5*115,y=243+Math.floor(i/5)*76;
    const id=index(ch),select=legalTiles.includes(i);
    piece('fresco_'+i,local.group==='tile'&&local.site===i?'selected':select?'available':id<0?'unowned':'portfolio',x,y);
    if(id>=0){
      label('fresco_points_'+i,'★ '+F.points[id],x-33,y-18,16,'#304247');
      F.recipes[id].forEach((n,c)=>{
        if(n)piece('paint_'+i+'_'+c,'pigment_'+c,x-42+c*16,y+15,String(n));
      });
    }
    if(v.bishop===i)piece('bishop','marker',x+37,y-20,'♜');
    if(v.leoPos===i)piece('leo','marker',x+35,y-8,'L');
    if(select)hit('fresco_tile_'+i,x,y,108,70,t('cathedral')+' '+(i+1));
  }
  if(v.paints){
    label('money',t('money')+' · '+v.money,24,621,18);
    paint.forEach((n,i)=>{
      const x=188+i*74;
      piece('own_paint_'+i,'pigment_'+i,x,633);
      label('own_amount_'+i,String(n),x+15,624,16);
    });
  }
  v.market.forEach((stack,i)=>{
    const x=82+i*163;
    if(!stack)return;
    const title=t('booth',{n:i+1});
    piece('booth_'+i,local.group==='booth'&&local.site===i?'selected':'portfolio',x,703);
    label('booth_title_'+i,title,x-50,688,15,'#314247');
    label('booth_available_'+i,'◆ '+stack.length,x-21,711,14,'#314247');
    if(active&&v.phase==='act'&&v.location===0)hit('fresco_booth_'+i,x,703,115,62,title);
  });
  if(!active)return;
  if(v.recommended)button('campaign_recommend',t('suggested',{action:t(v.recommended.type+'_action')}),v.recommended);
  if(v.phase==='wake'){
    work.forEach(([hour,mood,price],i)=>{
      if(!v.wakes.includes(i))button('wake_'+i,t('wake_action',{hour,mood,price}),m('wake',i));
    });
    return;
  }
  if(v.phase==='plan'){
    ZONES.forEach((zone,i)=>scene.controls.push({id:'worker_'+i,kind:'number',label:t(v.final&&i===4?'cathedral_again':zone),
      min:0,max:3,step:1,value:local.plan[i]}));
    if(local.plan.reduce((a,b)=>a+b,0)===v.workers[actor]){
      button('fresco_confirm',t('plan_action'),m('plan',0,0,0,local.plan.join('')));
    }
    return;
  }
  if(!dummy)button('skip',t('skip'),m('skip'));
  const options=[];
  const add=(title,move)=>options.push({i:options.length,title,move});
  if(v.location===0&&local.group==='booth'){
    const i=local.site,stack=v.market[i],price=work[v.wakes[v.performer]][2];
    const max=dummy?0:Math.min(v.remaining,Math.floor(v.money/price));
    let groups=[''];
    for(const c of stack)groups=groups.concat(groups.filter(s=>s.length<max).map(s=>s+c));
    groups.forEach(s=>add(s?t('buy_action',{n:s.length,cost:s.length*price})+' · '+[...s].map(ch=>{
      const card=F.market[index(ch)];return card.map((n,i)=>n?n+' '+t(peek(i)):'').filter(Boolean).join(' / ');
    }).join(' + '):t('close_action',{n:i+1}),m('market',i,0,0,s)));
  }else if(cathedral&&local.group==='tile'&&legalTiles.includes(local.site)){
    const i=local.site,c=index(v.board[i]);
    const positions=dummy?[-1]:[-1,...(v.money?[...v.board].flatMap((_,p)=>dist(p,v.bishop)===1?[p]:[]):[])];
    positions.forEach(b=>{
      const points=F.points[c]+bonus(b<0?v.bishop:b,i);
      scoreDirections(points).forEach(direction=>add(t(dummy?'leo_action':'restore_action',{tile:i+1,points,bishop:b<0?'—':b+1})+
        ' · '+points+(b>=0?' · ♜ '+(b+1):'')+(direction?' · '+(direction<0?'↶':'↷'):''),
        m(dummy?'leo':'restore',i,dummy?0:b,direction)));
    });
  }else if(cathedral&&!dummy&&local.group==='altar'){
    for(let a=0;a<6;a++)for(let b=a;b<6;b++)for(let c=b;c<6;c++)for(const mode of [0,1]){
      const values=''+a+b+c,recipe=frAltar(values,mode);
      if(recipe&&have(recipe.counts))scoreDirections(recipe.points).forEach(direction=>add(
        colors(values)+' · '+recipe.points+(direction?' · '+(direction<0?'↶':'↷'):''),m('altar',mode,0,direction,values)));
    }
  }else if(v.location===2||v.location===4&&!v.final){
    for(let n=0;n<=v.remaining;n++)add(t(v.location===2?'studio_action':'theatre_action',{n,count:n})+' · '+n,m(v.location===2?'studio':'theatre',n));
  }else if(v.location===3){
    const max=2*v.remaining;
    for(let o=0;o<=max;o++)for(let g=0;g<=max-o;g++)for(let p=0;p<=max-o-g;p++){
      if(!have([o+p,o+g,g+p,0,0,0]))continue;
      add(t('blend_action',{n:o+g+p})+' · '+[o,g,p].join(' / '),m('blend',0,0,0,''+o+g+p));
    }
  }
  if(cathedral&&!dummy&&local.group!=='altar')button('fresco_altar',t('altar'));
  if(local.group!=null)button('campaign_clear',t('campaign_all'));
  paged(options,ctx);
}

const gameUI={
  reduce(message,previous){
    const event=message.type==='ui_event'?message.event:null;
    const state=event?message.state_changed:message;
    const v=state.view,actor=state.acting_for_player_index,turn=state.turn_of_player_indices?.[0];
    const active=state.status==='ongoing'&&!state.replay&&actor!=null&&actor===turn;
    const tap=event?.type==='tap'?event.id:'';
    const names=state.players.map(p=>Array.from(p.name).slice(0,14).join(''));
    const strings={...WORDS,...state.strings};
    const t=(key,args={})=>(strings[key]??key??'—').replace(/\{(\w+)\}/g,(_,arg)=>args[arg]??'').trim();
    const key=state.move_count+':'+actor;
    const local=previous?.key===key?{...previous}:{key,group:null,site:null,page:0,plan:null};
    const group=/^campaign_group_(\w+)$/.exec(tap);
    if(group){local.group=group[1];local.page=0;}
    if(tap==='campaign_clear'){local.group=null;local.site=null;local.page=0;}
    const scene={pieces:[],targets:[],controls:[],labels:[],paths:[]},moves=new Map();
    const label=(id,text,x,y,font_size=18,color='#f7ead4')=>scene.labels.push({id,text,x,y,font_size,color});
    const piece=(id,type,x,y,text)=>scene.pieces.push({id,type,text,position:{x,y},board:'main',actions:[]});
    const hit=(id,x,y,width,height,aria_label)=>scene.targets.push({id,board:'main',position:{x,y},aria_label,color:'#00000000',
      hit_area:{x:-width/2,y:-height/2,width,height}});
    const button=(id,label,move)=>{
      scene.controls.push({id,label,kind:'button'});
      if(move)moves.set(id,move);
    };
    const render={wallenstein,lewis_and_clark:lewis,fresco};
    const winning=(v.winners??(v.winner>=0?[v.winner]:[])).map(i=>names[i]??t('leonardo')).join(' · ');
    const endKey=BOARD.kind==='lewis_and_clark'?(v.winner<0?'race_draw':'win'):'winner';
    const status=state.status==='over'?t(endKey,{name:winning,names:winning,player:winning}):
      t(active?'your_turn':'waiting',{name:names[turn],player:names[turn]});
    label('title',t('title'),24,14,35);
    label('status',status,24,64,20,'#f0d297');
    render[BOARD.kind]({v,state,t,names,actor,active,tap,event,local,scene,label,piece,hit,button});
    const move=active?moves.get(tap):null;
    return {scene,local_state:local,...(move?{make_move:move}:{})};
  },
};
