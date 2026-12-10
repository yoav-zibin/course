function oathBlock(text){
  if(!text.startsWith('b64:'))return text;
  const digits='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let bits=0, data=0, escaped='';
  for(const c of text.slice(4)){
    if(c==='=')break;
    data=data*64+digits.indexOf(c);
    bits+=6;
    if(bits>=8){
      bits-=8;
      escaped+='%'+((data>>bits)&255).toString(16).padStart(2,'0');
      data&=(1<<bits)-1;
    }
  }
  return decodeURIComponent(escaped);
}

function oathRecords(text,adviser=false){
  if(Array.isArray(text))return text;
  const width=adviser?16:15,out=[];
  for(let i=0;i<(text?.length??0);i+=width){
    out.push({
      token:parseInt(text.slice(i,i+8),16),
      card:Number(text.slice(i+8,i+11)),
      faceUp:adviser&&text[i+15]==='1',
    });
  }
  return out;
}

function oathChoices(v){
  const result=[];
  for(const [group,rows] of Object.entries(v.choices??{})){
    const keys=group?group.split(','):[];
    rows.forEach((row,index)=>{
      const move={type:OATH.types[row[0]]};
      keys.forEach((k,i)=>{move[k]=row[i+1];});
      result.push({group,index,move});
    });
  }
  return result;
}

function oathTermsValid(move,v,players){
  const frame=v.decision,source=v.prompt.card, parties=[frame.from,frame.target];
  if(parties.some(i=>!players[i])||parties[0]===parties[1]&&source!==231)return false;
  if(move.future&&(source!==245||!move.text.trim()))return false;
  if(!move.future&&move.futureTerms?.length)return false;
  if(source===231&&!v.reliquary[move.slot]?.card)return false;
  const advisers=new Map(),relics=new Map(),tokens=new Map(),locked=new Set();
  players.forEach((p,i)=>{
    p.relics.forEach(card=>relics.set(card,i));
    p.advisers.forEach(a=>{
      advisers.set(a.token,i);
      if(a.card)tokens.set(a.card,a.token);
      if(a.faceUp&&OATH.locked.includes(a.card))locked.add(a.token);
    });
  });
  const banners=v.banners.map(b=>b.owner);
  const imperial=i=>i===v.chancellor||players[i].citizen;
  const empire=players.flatMap((_,i)=>imperial(i)?[i]:[]);
  const crown=players.findIndex(q=>q.relics.includes(221));
  const lands=v.sites.map(s=>{
    if(!s.faceUp)return [];
    if(s.warbands?.[0])return empire;
    const owner=players.findIndex((p,i)=>!imperial(i)&&s.warbands?.[p.color]>0);
    return owner>=0?[owner]:crown<0?[]:imperial(crown)?empire:[crown];
  });
  let gift=frame.target;
  const pair=t=>parties.includes(t.from)&&parties.includes(t.to)&&t.from!==t.to;
  const resource=t=>t.amount>0&&(t.kind!=='secret'||t.down>=0&&t.down<=t.amount);
  for(const term of move.terms){
    const {kind,from,to,card,slot}=term;
    if(!pair(term)||!frame.allowed_classes.includes(kind))return false;
    if(kind==='favor'||kind==='secret'){if(!resource(term))return false;continue;}
    if(kind==='adviser'){
      const token=term.token??tokens.get(card);
      if(advisers.get(token)!==from||locked.has(token))return false;
      advisers.set(token,to);
    }else if(kind==='relic'){
      if(slot!==undefined){if(source!==231||slot!==move.slot||from!==gift)return false;gift=to;}
      else{if(relics.get(card)!==from)return false;relics.set(card,to);}
    }else if(kind==='banner'){
      if(banners[term.banner]!==from)return false;
      banners[term.banner]=to;
    }else if(kind==='site'){
      const owners=lands[term.site];
      if(!owners?.includes(from)||owners.includes(to))return false;
      lands[term.site]=imperial(to)?empire:[to];
    }
  }
  return (move.futureTerms??[]).every(term=>pair(term)&&resource(term)&&['favor','secret'].includes(term.kind));
}

function oathExchange(ctx,players,word,card,site){
  const {v,t,names,tap,local,button,choice,input}=ctx;
  const frame=v.decision;
  if(frame.kind!=='exchange_draft')return;
  if(tap==='oath_exchange_panel')local.exchange=!local.exchange;
  button('oath_exchange_panel',t('exchange_title'));
  if(!local.exchange)return;
  const futureAllowed=v.prompt.card===245, scepter=v.prompt.card===231;
  const slots=v.reliquary.flatMap((r,i)=>r.card?[[i,(i+1)+' · '+card(oathRecords(r.card)[0]?.card)]]:[]);
  const slot=scepter?+choice('exchange_slot',word('slot'),slots,frame.slot):frame.slot;
  const parties=[...new Set([frame.from,frame.target])].filter(i=>players[i]);
  const seats=parties.map(i=>[i,names[i]]);
  const kind=choice('exchange_kind',word('kind'),(frame.allowed_classes??[]).map(k=>[k,word(k)]),'favor');
  if(!kind||!seats.length)return;
  const from=+choice('exchange_from',word('from'),seats,frame.from);
  const to=+choice('exchange_to',word('to'),seats,frame.target);
  const term={kind,from,to};
  let selectable=true;
  if(kind==='favor'||kind==='secret'){
    term.amount=input('exchange_amount',word('amount'),'number',1,1,99);
    if(kind==='secret')term.down=input('exchange_down',word('facedown secret'),'number',0,0,99);
  }else{
    const cards={
      adviser:()=>players.flatMap((p,i)=>p.advisers.map(a=>['adviser:'+a.token,card(a.card)+' · '+names[i]])),
      relic:()=>[...players.flatMap((p,i)=>p.relics.map(c=>['relic:'+c,card(c)+' · '+names[i]])),
        ...(scepter&&slots.length?[['slot:'+slot,t('hidden_card')+' · '+(slot+1)]]:[])],
      site:()=>v.sites.map((s,i)=>['site:'+i,site(i)]),
      banner:()=>v.banners.map((_,i)=>['banner:'+i,card(i===0?262:260)]),
    };
    const value=choice('exchange_item',word('card'),cards[kind]?.()??[],'');
    selectable=value!==null;
    if(value){
      const [field,id]=value.split(':');
      if(field==='adviser'){
        const a=players.flatMap(p=>p.advisers).find(a=>a.token===Number(id));
        if(a.card)term.card=a.card;else term.token=a.token;
      }else if(field==='relic')term.card=Number(id);
      else if(field==='slot'){term.card=0;term.slot=Number(id);}
      else term[field]=Number(id);
    }
  }
  const future=futureAllowed&&choice('exchange_future',word('future'),[[0,word('no')],[1,word('yes')]],0)==='1';
  const timing=future?choice('exchange_timing',t('when_label'),[
    ['now',t('timing_now')],['fulfilled',t('timing_fulfilled')],['broken',t('timing_broken')],
  ],'now'):'now';
  const text=futureAllowed?input('exchange_text',t('promise_label'),'text','',0,1000):'';
  if(tap==='exchange_clear')local.terms=[];
  if(!local.terms)local.terms=[];
  if(tap==='exchange_add'&&selectable&&from!==to&&local.terms.length<24){
    if(timing==='now')local.terms=[...local.terms,term];
    else if(['favor','secret'].includes(kind))local.terms=[...local.terms,{...term,when:timing}];
  }
  const removed=/^exchange_remove_(\d+)$/.exec(tap);
  if(removed)local.terms=local.terms.filter((t,i)=>i!==Number(removed[1]));
  if(selectable&&from!==to&&(timing==='now'||['favor','secret'].includes(kind)))button('exchange_add',t('add_term'));
  if(local.terms.length)button('exchange_clear',t('clear_terms'));
  local.terms.forEach((term,i)=>button('exchange_remove_'+i,'× '+names[term.from]+' → '+names[term.to]+' · '+
    word(term.kind)+' '+(term.amount??(term.card?card(term.card):term.site!==undefined?site(term.site):''))));
  const terms=local.terms.filter(t=>!t.when),futureTerms=local.terms.filter(t=>t.when);
  const move={type:'propose_exchange',future,text,terms};
  if(slot>=0)move.slot=slot;
  if(futureTerms.length)move.futureTerms=futureTerms;
  if(oathTermsValid(move,v,players))button('exchange_propose',t('propose'),move);
}

function renderOath(ctx){
  const {v,t,strings,names,active,tap,local,label,piece,hit,button,choice,input}=ctx;
  const seats=v.players.map(p=>({...p,relics:p.relics??[],advisers:oathRecords(p.advisers,true)}));
  const blocks=(key,length)=>Array.from({length},(_,i)=>oathBlock(strings[key+i]??'')).join('|').split('|');
  const cardNames=blocks('names',12), words=blocks('words',11);
  const wordsByKey=Object.fromEntries(OATH.roots.map((key,i)=>[key,words[i]]));
  const card=i=>i>0?cardNames[i-1]||t('card_number',{n:i}):t('hidden_card');
  const word=value=>{
    const phrase=OATH.phrases[value]??String(value??'');
    return phrase.replace(/([a-z])([A-Z])/g,'$1_$2').replace(/#(\d+)|[A-Za-z]+|_/g,(part,id)=>{
      if(id)return card(Number(id));
      if(part==='_')return ' ';
      const key=part.toLowerCase();
      const resolved=OATH.aliases[key]??key;
      return resolved[0]==='#'?card(Number(resolved.slice(1))):wordsByKey[resolved]||part;
    });
  };
  const site=i=>v.sites[i]?.card?card(v.sites[i].card):word('site')+' '+(i+1)+' · '+t('hidden_card');
  const decisionSeat=ctx.state.turn_of_player_indices?.[0]??v.active_seat;
  const status=v.over?t('session_winner',{player:names[v.winner]??'—'}):
    active?t('your_turn'):t('waiting',{player:names[decisionSeat]??'—'});
  label('turn',status,22,58,24,'#f3d591');
  label('chronicle',t('round_game',{game:v.game_no,round:v.round}),22,88,18);
  if(!v.over&&v.decision&&v.chronicle_winner<0&&v.actor_seat!==decisionSeat&&names[v.actor_seat]){
    label('turn_owner',t('turn_owner',{player:names[v.actor_seat]}),315,88,18);
  }
  if(!v.over&&v.chronicle_winner>=0&&!v.phase.startsWith('setup')){
    label('game_winner',t('game_winner',{player:names[v.chronicle_winner]}),22,113,20,'#f3d591');
    label('decision',word(v.prompt.key||v.phase),22,511,18);
  }else if(!v.over){
    const decision=v.decision;
    label('decision',[word(decision?.action||v.prompt.key||v.phase),word(decision?.stage)].filter(Boolean).join(' · '),22,113,19);
  }
  const goal=({supremacy:265,people:266,protection:264,devotion:263})[v.oath.goal];
  label('oath',card(goal)+' · '+(names[v.oath.owner]??'—')+(v.oath.usurper?' · '+word('usurper'):''),22,139,16);
  const focus=/^oath_site_hit_(\d+)$/.exec(tap);
  if(focus)local.site=local.site===+focus[1]?null:+focus[1];
  const regions=['cradle','provinces','hinterland'];
  regions.forEach((region,i)=>label('region_'+i,word(region),28+i*217,165,18,'#f3d591'));
  v.sites.forEach((s,i)=>{
    const region=i<2?0:i<5?1:2;
    const x=122+region*217,y=241+(i-[0,2,5][region])*113;
    const selected=local.site===i;
    piece('site_'+i,selected?'oath_focused':s.faceUp?'oath_site':'oath_hidden',x,y);
    label('site_name_'+i,site(i),x-91,y-46,15,'#284447');
    label('site_stock_'+i,(s.favor?'◉ '+s.favor+'  ':'')+(s.secrets?'✦ '+s.secrets:'')+
      Object.entries(s.warbands??{}).filter(([,n])=>n).map(([color,n])=>'  '+['◆','●','▲','■','◇','○'][color]+' '+n).join(''),x-91,y-22,14,'#485b59');
    (s.denizens??[]).slice(0,3).forEach((c,j)=>label('site_denizen_'+i+'_'+j,'· '+card(c),x-89,y-1+j*15,12,'#324b4b'));
    seats.forEach((p,j)=>{if(p.pawn===i&&p.color>=0)piece('pawn_'+j,'oath_'+p.color,x+81-j*21,y+36,String(j+1));});
    hit('oath_site_hit_'+i,x,y,202,108,site(i));
  });
  seats.forEach((p,i)=>{
    const x=22+i%2*325,y=606+Math.floor(i/2)*39;
    const highlighted=i===(v.over?v.winner:decisionSeat);
    piece('marker_'+i,p.color>=0?'oath_'+p.color:'oath_marker',x+9,y+12,String(i+1));
    label('seat_'+i,names[i]+' · '+word(i===v.chancellor?'chancellor':p.citizen?'citizen':'exile'),x+25,y,16,highlighted?'#f3d591':undefined);
    label('seat_stock_'+i,'◉ '+p.favor+'   ✦ '+p.secrets+(p.downSecrets?' (+'+p.downSecrets+'↓)':'')+'   ▲ '+p.warbands+'   ▥ '+p.supply,x+25,y+18,14);
  });
  const mine=seats[v.my_seat];
  if(mine){
    label('advisers',word('adviser')+' · '+mine.advisers.map(a=>card(a.card)).join(' / '),22,693,15);
    if(v.peeked)label('peeked',word('peek')+' · '+oathRecords(v.peeked).map(a=>card(a.card)).join(' / '),22,721,14,'#f3d591');
  }
  if(local.site!=null){
    const s=v.sites[local.site], relics=oathRecords(s.relics);
    if(relics.length)label('site_relics',site(local.site)+' · '+relics.map(r=>card(r.card)).join(' / '),22,746,13);
  }
  const banks=[...(v.banks??'')].map(c=>'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-'.indexOf(c));
  const suits=['discord','arcane','order','hearth','beast','nomad'];
  if(banks.length)label('economy',word('banks')+' · '+banks.map((n,i)=>word(suits[i])+' '+n).join(' / '),22,571,13);
  if(v.prompt.text)label('prompt_text',v.prompt.text,22,550,14,'#f3d591');
  if(v.prompt.numbers?.length)label('prompt_numbers',word('roll')+' · '+v.prompt.numbers.join(' / '),22,511,18,'#f3d591');
  if(v.decision?.battle){
    const battle=v.decision.battle;
    label('battle_info',word('battle')+' · '+word(v.decision.stage)+' · '+(battle.targets?.sites??[]).map(site).join(' / '),22,530,14);
  }
  if(!active)return;
  const options=oathChoices(v);
  const targetName=i=>names[i]??word('bandits');
  function moveLabel(move){
    if(move.type==='begin')return word(move.action);
    if(move.type==='rest')return t('rest_action');
    const fields=Object.entries(move).flatMap(([k,value])=>{
      if(k==='type')return [];
      if(k==='site'||k==='target'&&['travel_site','brass_travel','shrouded_destination'].includes(move.type))return [site(value)];
      if(k==='card'||k==='edifice')return [card(value)];
      if(k==='banner')return [card(value===0?262:260)];
      if(['target','user','first','second','from','to'].includes(k)&&move.type!=='level_banks')return [targetName(value)];
      if(Array.isArray(value))return [value.map(i=>typeof i==='number'?i+1:String(i)).join('/')];
      if(k==='index')return [String(value+1)];
      return [typeof value==='string'?word(value):String(value)];
    });
    return (move.type==='delegate_action'?t('delegate_title'):word(move.type))+
      (fields.length?' · '+fields.join(' · '):'');
  }
  const rec=v.recommended_choice;
  const recommended=rec&&options.find(x=>x.group===rec.group&&x.index===rec.index);
  if(v.decision?.kind==='exchange_draft')oathExchange(ctx,seats,word,card,site);
  const manual=options.filter(o=>o.move.type!=='delegate_action');
  if(manual.length<=18){
    manual.forEach((o,i)=>button('oath_move_'+i,moveLabel(o.move),o.move));
    if(recommended?.move.type==='delegate_action'||!manual.length&&recommended){
      button('table_recommend',moveLabel(recommended.move),recommended.move);
    }
    return;
  }
  if(recommended)button('table_recommend',recommended.move.type==='delegate_action'?moveLabel(recommended.move):
    t('recommended')+' · '+moveLabel(recommended.move),recommended.move);
  const types=[...new Set(manual.map(o=>o.move.type))];
  if(tap==='oath_clear_filter'){
    delete local.fields.oath_filter;
    delete local.fields.oath_action_type;
    local.page=0;
  }
  const action=choice('oath_action_type',word('action'),[['',t('table_all')],...types.map(k=>[k,word(k)])],'');
  if(ctx.event?.type==='change'&&['oath_filter','oath_action_type'].includes(ctx.event.id))local.page=0;
  const query=input('oath_filter',t('manual_filter'),'text','',0,80).toLowerCase();
  const found=manual.filter(o=>(action===''||o.move.type===action)&&moveLabel(o.move).toLowerCase().includes(query));
  let page=local.page??0;
  if(tap==='oath_previous')page--;
  if(tap==='oath_next')page++;
  const max=Math.max(0,Math.ceil(found.length/18)-1);
  local.page=Math.max(0,Math.min(max,page));
  if(!found.length)button('oath_clear_filter',t('clear_filter'));
  found.slice(local.page*18,(local.page+1)*18).forEach((o,i)=>button('oath_move_'+i,moveLabel(o.move),o.move));
  if(local.page>0)button('oath_previous','‹ '+t('table_page',{n:local.page,total:max+1}));
  if(local.page<max)button('oath_next',t('table_page',{n:local.page+2,total:max+1})+' ›');
}
