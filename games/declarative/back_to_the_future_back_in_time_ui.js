const SEATS = ['◆', '●', '▲', '■'];
const GROUPS = {
  0:'prompt_character', 1:'prompt_first', 3:'end_turn', 4:'filter_move', 5:'filter_move',
  7:'special', 8:'items', 9:'filter_challenge', 10:'add_dice', 12:'reroll_dice',
  13:'modify_dice', 14:'items', 15:'ask_helpers', 18:'resolve_all', 25:'discard_tiles',
  26:'prompt_reward',
};

function describeHillValley(v, t, names) {
  const list = value => value ? value.split(',').map(Number) : [];
  const location = i => t('location'+i);
  const character = i => v.chars[i] === '-' ? '' : t('character'+v.chars[i]);
  const color = i => t('color'+i);
  const symbols = values => values.map((n,i) => n ? t('symbol_count',{n,symbol:color(i)}) : '')
    .filter(Boolean).join(' + ');
  const diceColors = colors => [...colors].map(color).join(' + ');
  const power = id => {
    if(id < 20) return t('power_roll',{dice:color(BOARD.starter[id])});
    const type = BOARD.advanced[id-20];
    if(BOARD.dual[type]?.length)
      return t('power_roll',{dice:diceColors(BOARD.dual[type])});
    if(type===15) return t('power_move6');
    if(type===16) return t('power_any');
    if(type===17) return t('power_reroll');
    if(type===14) return t('power_double');
    return t('power_convert',{symbol:color(BOARD.convert[type])});
  };
  const item = id => t('item'+id);
  const challenge = (kind,target) => {
    if(kind<3) return t('challenge'+kind);
    if(kind===3) return t('part_need',{part:t('part'+target),
      n:BOARD.parts[target].knowledge+(v.trouble===3?1:0)});
    const trouble = kind===4;
    const card = (trouble?BOARD.trouble:BOARD.opportunities)[target];
    return t((trouble?'trouble':'op')+target)+' · '+symbols(card.requires);
  };
  const movement = id => {
    const card = BOARD.movement[id];
    const moves = card.moves.map(([person,n,place]) => {
      const parent=t(person===0?'george':'lorraine');
      return place>=0?t('npc_place',{parent,location:location(place)}):
        t('npc_move',{parent,n:Math.abs(n),direction:t(n>0?'clockwise':'counterclockwise')});
    }).join(' · ');
    return t('movement_desc',{moves,n:card.biffs});
  };
  const dice = v.dice ? v.dice.split(',') : [];
  const face = ([die,value,bonus]) => {
    if(value==='?') return color(die);
    const count = value==='W'||value==='d'?2:1;
    const symbol=value==='w'||value==='W'?t('wild'):
      color(value==='c'?2:v.magazine&&die==='1'?3:die);
    return value==='b'?t(v.suit?'ignored_biff':'locked_biff'):
      t('symbol_count',{n:count,symbol})+(+bonus?' + '+t('symbol_count',{n:bonus,symbol:t('wild')}):'');
  };
  const options = v.options.map((move,index) => {
    const [x,y,z] = list(move.values);
    const key=move.code;
    let text;
    switch(key) {
      case 0: text=t('choose_character',{character:t('character'+x)}); break;
      case 1: text=t('choose_first',{player:names[x]}); break;
      case 2: text=t(x?'helmet_two':'draw_movement'); break;
      case 3: text=t('end_turn'); break;
      case 4: text=t('move_power',{power:power(x),n:BOARD.advanced[x-20]===15?6:3}); break;
      case 5: text=t(y?'step_escort':'step',{location:location(x),parent:t(y===1?'george':'lorraine')}); break;
      case 6: text=t('stop_moving'); break;
      case 7: text=t('special'+v.chars[v.active],{
        player:names[x],location:location(BOARD.route[v.car])}); break;
      case 8: case 19: text=t('use_item',{item:item(x)}); break;
      case 9: text=t(z>=0?'attempt_item':'attempt',{challenge:challenge(x,y),item:item(z)}); break;
      case 10: text=t('select_dice',{power:power(x),dice:diceColors(move.values.split(',')[1])}); break;
      case 11: text=t(v.phase===7?'finish_assist':v.offers?'offer_help':'roll_selected'); break;
      case 12: text=t('reroll',{dice:dice.flatMap((_,i)=>x&(1<<i)?[i+1]:[]).join(', ')}); break;
      case 13: text=y<0?power(x):t('modify',{power:power(x),n:y+1}); break;
      case 14: text=y<0?t('use_item',{item:item(x)}):t('item_die',{item:item(x),n:y+1}); break;
      case 15: text=t('ask_assist',{player:names[x]}); break;
      case 16: text=t('finish_assist'); break;
      case 18: text=t(x===undefined?'resolve_all':'resolve_wilds',{n:x}); break;
      case 20: text=t('ask_recorder',{player:names[x]}); break;
      case 21: text=t('decline'); break;
      case 22: text=t('finish_challenge'); break;
      case 23: text=t('refresh',{power:power(x)}); break;
      case 24: text=t('finish_refresh'); break;
      case 25: text=t('discard_power',{power:power(x)}); break;
      case 26:
        if(v.rewardKind===1||v.rewardKind===5) text=x?t('use_item',{item:item(2)}):t('decline');
        if(v.rewardKind===2) text=t('keep_power',{power:power(x)});
        if(v.rewardKind===3) text=t('gift_power',{keep:power(x),gift:power(y),player:names[z]});
        if(v.rewardKind===4) text=t(x<0?'leave_biff':'place_biff',{location:location(x)});
        break;
      case 27: text=t('choose_movement',{card:movement(x)}); break;
    }
    return {move,index,text,group:String(key),location:key===5?x:null};
  });
  return {location,character,challenge,movement,options,dice,face,list,item};
}

const gameUI = {
  reduce(message,previous) {
    const event=message.type==='ui_event'?message.event:null;
    const state=event?message.state_changed:message;
    const tap=event?.type==='tap'?event.id:'';
    const v=state.view,actor=state.turn_of_player_indices?.[0];
    const active=state.status==='ongoing'&&!state.replay&&actor!=null&&actor===state.acting_for_player_index;
    const names=state.players.map(p=>Array.from(p.name).slice(0,18).join(''));
    const strings={...WORDS,...state.strings};
    const t=(key,args={})=>(strings[key]??'').replace(/\{(\w+)\}/g,(_,arg)=>args[arg]??'').trim();
    const {location,character,challenge,movement,options,dice,face,list,item}=describeHillValley(v,t,names);
    const key=state.move_count+':'+actor+':'+state.acting_for_player_index;
    const local=previous?.key===key?{...previous}:{key,group:null,location:null,page:0,card:null};
    const scene={pieces:[],targets:[],controls:[],labels:[],paths:[]},moves=new Map();
    const label=(id,text,x,y,size=21,width=576,color='#f9ebd4')=>{
      if(!text) return;
      const font_size=Math.min(size,width/(Array.from(text).length*0.62));
      scene.labels.push({id,text,x,y,font_size:Math.max(11,Math.floor(font_size)),color});
    };
    const piece=(id,type,x,y,text,aria_label)=>scene.pieces.push({
      id,type,position:{x,y},board:'main',text,aria_label,actions:[],
    });
    const button=(id,label,move)=>{
      scene.controls.push({id,label,kind:'button'});
      if(move)moves.set(id,move);
    };
    const choose=/^campaign_(group|loc)_(\d+)$/.exec(tap);
    if(active&&choose){
      local.group=choose[1]==='group'?choose[2]:null;
      local.location=choose[1]==='loc'?Number(choose[2]):null;
      local.page=0;
    }
    if(tap==='campaign_clear') Object.assign(local,{group:null,location:null,page:0});
    if(tap.startsWith('inspect_')) local.card=local.card===tap.slice(8)?null:tap.slice(8);
    const filtered=options.filter(o=>(local.group===null||local.group===o.group)&&
      (local.location===null||local.location===o.location));
    const groups=[...new Set(options.map(o=>o.group))];
    const max=Math.max(0,Math.ceil(filtered.length/18)-1);
    if(tap==='campaign_previous') local.page=Math.max(0,local.page-1);
    if(tap==='campaign_next') local.page=Math.min(max,local.page+1);

    const win=v.result===1,over=state.status==='over';
    const status=over?t(win?'victory':v.photo===0?'photo_lost':'defeat'):
      t(active?'your_turn':'waiting',{player:names[actor]});
    label('status',status,18,12,29);
    const prompts=['prompt_character','prompt_first','prompt_helmet','prompt_action','prompt_move','prompt_move',
      'prompt_dice','prompt_assist','prompt_roll','prompt_mod_help','prompt_reward','prompt_failed',
      'prompt_failed','prompt_discard','helmet_two','prompt_guitar'];
    if(!over) label('prompt',t(prompts[v.phase],{
      player:names[v.active],n:v.moveRemaining,
      challenge:v.challenge>=0?challenge(v.challenge,v.target):'',
    }),18,46,21);

    label('time',t('time_goal')+(over?'':' · '+t('turns_left',{n:BOARD.track[v.n===3?'3':'2/4'].length-v.tick})),
      18,82,23);
    const good='#aaf1c8';
    label('love',t('love')+' '+v.love+' · '+t(v.love>=13?'heart_zone':'need_heart'),
      18,113,19,295,v.love>=13?good:undefined);
    label('photo',t('photo')+' · '+t('photo_count',{n:v.photo}),320,113,19,277);
    label('car',t('car')+' '+v.car+'/16 · '+t(v.car>=14?'ready_zone':'car_goal'),
      18,141,19,295,v.car>=14?good:undefined);
    label('parts',t('parts')+' '+[1,2,4].filter(bit=>v.parts&bit).length+'/3',320,141,19,277);
    const destinations=new Set(active?options.map(o=>o.location).filter(i=>i!==null):[]);
    for(const [i,next] of BOARD.adj.entries()) for(const j of next) if(i<j){
      const [[x,y],[a,b]]=[BOARD.coords[i],BOARD.coords[j]];
      scene.paths.push({id:'street_'+i+'_'+j,points:[{x,y},{x:a,y:b}],color:'#bb9f78',width:4});
    }
    for(const [i,[x,y]] of BOARD.coords.entries()){
      const dest=destinations.has(i),name=location(i);
      piece('building_'+i,dest?'highlight':i===9?'square':'building',x,y-8,undefined,name);
      label('place_'+i,name,x-64,y+31,17,130);
      if(dest) scene.targets.push({
        id:'campaign_loc_'+i,board:'main',position:{x,y:y-8},aria_label:t('step',{location:name}),
        color:'#00000000',hit_area:{x:-58,y:-35,width:116,height:70},
      });
      const occupants=[
        ...(v.george===i?[['george','marker',t('george_short'),t('george')]]:[]),
        ...(v.lorraine===i?[['lorraine','marker',t('lorraine_short'),t('lorraine')]]:[]),
        ...(v.biff===i?[['biff','danger',t('biff_short'),v.down?t('biff_down',{n:v.knock}):t('biff')]]:[]),
        ...(BOARD.route[v.car]===i?[['car_marker','car_marker','»',t('car')]]:[]),
      ];
      occupants.forEach(([id,type,text,aria],j)=>piece(id,type,x+(j-(occupants.length-1)/2)*27,y-20,text,aria));
      const players=[...v.positions].flatMap((pos,seat)=>+pos===i&&character(seat)?[seat]:[]);
      players.forEach((seat,j)=>piece('teammate_'+seat,'banner_'+seat,x+(j-(players.length-1)/2)*27,
        y+6,SEATS[seat],names[seat]+' · '+character(seat)));
    }
    for(let i=0;i<names.length;i++){
      const ready=[...v.powers].filter(owner=>owner==='abcd'[i]).length;
      const owned=[...v.powers].filter(owner=>owner.toLowerCase()==='abcd'[i]).length;
      label('member_'+i,SEATS[i]+' '+names[i]+(character(i)?' · '+character(i)+' · '+ready+'/'+owned:''),
        18+i%2*302,535+Math.floor(i/2)*24,20,278,i===actor?'#ffdf9a':undefined);
    }
    const carLine=t('car')+' · '+location(BOARD.route[v.car])+(v.car===9&&v.parts!==7?' · '+t('gate'):'');
    label('car_location',carLine+'   |   '+(v.down?t('biff_down',{n:v.knock}):t('biff'))+' · '+location(v.biff),
      18,588,19);
    const [kind,a,b,c]=v.log.split(':');
    let feedback;
    if(kind==='move') feedback=(+a>=0?character(+a):t(+a===-2?'george':+a===-3?'lorraine':'biff'))+
      ' → '+location(+b)+(+c?' + '+t(+c===1?'george':'lorraine'):'');
    if(kind==='challenge') feedback=t(+b?'challenge_passed':'challenge_missed');
    if(kind==='movement') feedback=movement(+a);
    if(kind==='special') feedback=t('special0',{location:location(BOARD.route[v.car])});
    if(feedback&&!over) label('latest',feedback,18,615,18);

    dice.forEach((die,i)=>{
      const left=18+i%4*150,y=646+Math.floor(i/4)*26;
      label('die_'+i,(i+1)+'. '+face(die),left,y,19,140,die[1]==='b'?'#ffc1b6':good);
    });

    if(active){
      if(options.length>18&&local.group===null&&local.location===null){
        groups.forEach(group=>button('campaign_group_'+group,t(GROUPS[group]??'')||options.find(o=>o.group===group).text));
      }else{
        if(local.group!==null||local.location!==null) button('campaign_clear',t('campaign_all'));
        filtered.slice(local.page*18,(local.page+1)*18).forEach(o=>button('campaign_pick_'+o.index,o.text,o.move));
        if(local.page>0) button('campaign_previous','‹');
        if(local.page<max) button('campaign_next','›');
      }
    }
    if(!over) {
      const cardButtons=[
        ...(v.trouble>=0?[[ 'trouble',t('trouble'+v.trouble) ]]:[]),
        ...list(v.opportunities).map(id=>['op'+id,t('op'+id)]),
      ];
      cardButtons.forEach(([id,name])=>button('inspect_'+id,(local.card===id?'▾ ':'▸ ')+name));
      if(local.card==='trouble'&&v.trouble>=0) {
        label('card_meta',challenge(4,v.trouble)+' · '+location(BOARD.trouble[v.trouble].location),18,704,19);
        const effect=t('effect'+v.trouble);
        const split=effect.length>62?effect.lastIndexOf(' ',65):-1;
        const lines=split>25?[effect.slice(0,split),effect.slice(split+1)]:[effect];
        lines.forEach((line,i)=>label('card_effect_'+i,line,18,730+i*20,16));
      } else if(local.card?.startsWith('op')&&list(v.opportunities).includes(+local.card.slice(2))) {
        const id=+local.card.slice(2),card=BOARD.opportunities[id];
        label('card_meta',challenge(5,id)+' · '+location(card.location),18,704,19);
        const parents=card.parents?t('requires_parent',{parents:t(['','george','lorraine','both_parents'][card.parents])}):'';
        const reward=card.reward_power===2?t('reward_gift'):t('reward_power');
        label('card_reward',[parents,reward,card.item>=0?t('reward_item',{item:item(card.item)}):'',
          card.love?t('reward_love',{n:card.love}):''].filter(Boolean).join(' · '),18,730,16);
      }
    }
    const move=active?moves.get(tap):null;
    return {scene,local_state:local,...(move?{make_move:move}:{})};
  },
};
