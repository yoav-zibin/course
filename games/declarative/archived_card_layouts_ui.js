const SUIT = {S:'♠', H:'♥', D:'♦', C:'♣'};
const RANK = {11:'J',12:'Q',13:'K',14:'A'};

function face(card) {
  if (typeof card === 'string') return card.slice(0,-1) + SUIT[card[card.length - 1]];
  return (RANK[card.rank] ?? card.rank) + SUIT['SHDC'[card.suit]];
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args={}) => (strings[key] ?? key).replace(/\{(\w+)\}/g,(_,name)=>args[name] ?? '');
    const names = state.players.map(p=>Array.from(p.name).slice(0,15).join(''));
    const turn = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && seat === turn && seat != null;
    const displaySeat = v.my_seat ?? v.you ?? seat ?? 0;
    const other = 1-displaySeat;
    const key = state.move_count+':'+seat+':'+v.phase;
    const local = previous?.key===key ? previous : {picked:[],summary:Boolean(v.last_round&&state.status==='over')};
    let {picked,summary} = local;
    const tap = event?.type==='tap' ? event.id : '';
    if (tap==='summary') summary=!summary;
    const scene = {labels:[],pieces:[],targets:[],controls:[]};
    const commands = new Map();
    const label = (id,text,x,y,font_size=19,color='#fbecdc') =>
      scene.labels.push({id,text,x,y,font_size,color});
    const piece = (id,type,x,y,text) => scene.pieces.push({id,type,position:{x,y},board:'main',text,actions:[]});
    const button = (id,label,move) => {
      scene.controls.push({id,label,kind:'button'});
      if (move) commands.set(id,move);
    };
    const card = (id,value,x,y,{usable=false,choice=false,move=null,slot=1,labelText}={}) => {
      const shown = value == null ? '◇' : face(value);
      if (choice || usable) piece('edge_'+id,choice?'selected':'available',x,y);
      const type = value == null ? 'back' : shown.endsWith('♥') || shown.endsWith('♦') ? 'red' : 'dark';
      piece('body_'+id,type,x,y,shown);
      if (usable || move) {
        scene.targets.push({id,board:'main',position:{x,y},color:'#00000000',
          aria_label:labelText ?? t('layout_choose',{n:slot,card:value==null?'':shown}),
          hit_area:{x:-39,y:-44,width:78,height:88}});
        if (move) commands.set(id,move);
      }
    };
    const over = state.status==='over';
    const status = over ? v.winner!=null && v.winner>=0 ? t('wins',{name:names[v.winner]}) : t('layout_draw') :
      active ? t('layout_turn') : t('layout_wait',{name:names[turn]});
    label('title',t('title'),24,15,32);
    label('status',status,24,55,21,'#b6d6c9');
    names.forEach((name,i)=>{
      const points = v.scores?.[i];
      const detail = v.lives ? ' · '+t('layout_lives',{n:v.lives[i]}) : '';
      const pointsLine = points==null ? '' : ' · '+points;
      label('seat_'+i,name+detail+pointsLine,24+i*301,98,16,i===turn?'#ffce7d':'#f2ded0');
    });

    if (BOARD.kind==='golf') {
      label('stock_label',t('stock_count',{count:v.stock}),24,141,17);
      if (v.stockOut) label('final',t('stock_out_line'),24,173,17,'#ffce7d');
      const layouts = v.layouts;
      const base = [v.discardTop,v.drawn?.card];
      base.forEach((value,i)=>{
        const y=268+i*152;
        label('pocket_'+i,t(i?'drawn_label':'layout_discard'),254,y-76,17,'#b6d6c9');
        card('table_'+i,value,304,y);
      });
      for (const [g,row] of layouts.entries()) {
        label('layout_'+g,names[g],g===displaySeat?32:404,333,17,'#b6d6c9');
        row.forEach((value,i)=>{
          const playable=active&&g===seat&&v.phase==='swap';
          const x=(g===displaySeat?53:408)+i%3*79;
          const y=393+Math.floor(i/3)*102;
          card('layout_'+g+'_'+i,value,x,y,{usable:playable,move:playable?{swap:i}:null,slot:i+1});
        });
      }
      if (active && v.phase==='draw') {
        if (v.stock>0) button('stock',t('draw_stock_button'),{draw:'stock'});
        if (v.discardTop) button('discard',t('take_discard_button'),{draw:'discard'});
      }
      if (active && v.phase==='swap' && v.drawn?.from==='stock') {
        v.layouts[seat].forEach((value,i)=>{
          if (value==null) button('flip_'+i,t('flip_button',{position:i+1}),{flip:i});
        });
      }
    } else if (BOARD.kind==='cabo') {
      label('round',t('round_line',{round:v.round}),24,134,18,'#ffce7d');
      if (v.cabo_by!=null) label('decision',t('cabo_note',{name:names[v.cabo_by]}),329,134,18,'#ffce7d');
      const grid = summary && v.last_round ? v.last_round.grids : v.grids;
      const ownInput = /^own_(\d+)$/.exec(tap);
      const candidate = ownInput ? Number(ownInput[1]) : null;
      if (active && !summary && candidate!=null && v.phase==='decide') {
        const shown = v.grids[seat][candidate];
        if (picked.includes(candidate)) picked=picked.filter(i=>i!==candidate);
        else if (shown!=null && picked.length && picked.every(i=>v.grids[seat][i]!=null&&
          v.grids[seat][i].slice(0,-1)===shown.slice(0,-1))) picked=[...picked,candidate];
        else picked=[candidate];
      } else if (active && !summary && candidate!=null && v.phase==='power' && ['swap','king'].includes(v.power)) {
        picked=picked.includes(candidate)?[]:[candidate];
      }
      grid[other].forEach((value,i)=>{
        const action = !active || summary || v.phase!=='power' ? null :
          v.power==='spy'?{action:'use_spy',index:i} :
          picked.length && ['swap','king'].includes(v.power) ? {action:'use_'+v.power,index:picked[0],opp_index:i} : null;
        card('opponent_'+i,value,133+i*118,239,{usable:Boolean(action),move:action,slot:i+1});
      });
      grid[displaySeat].forEach((value,i)=>{
        const power=active&&!summary&&v.phase==='power';
        const usable=active&&!summary&&(v.phase==='decide'||power&&v.power!=='spy');
        const move=power&&v.power==='peek'?{action:'use_peek',index:i}:null;
        card('own_'+i,value,133+i*118,514,{usable,move,choice:!summary&&picked.includes(i),slot:i+1});
      });
      const last=v.last_round;
      if (summary && last) {
        label('record',t('last_round_title'),24,318,21,'#ffce7d');
        for (let i=0;i<2;i++) label('total_'+i,names[i]+' · '+last.sums[i]+' → '+last.points[i],
          24+i*300,366,20);
      } else {
        label('stock_label',t('stock_count',{count:v.stock_count}),27,324,18);
        label('discard_label',t('layout_discard'),238,303,16,'#b6d6c9');
        label('drawn_label',t('drawn_label'),405,303,16,'#b6d6c9');
        card('discard',v.discard_top,271,373);
        card('drawn',v.drawn,442,373);
      }
      if (last) button('summary',t(summary?'layout_return':'last_round_title'));
      if (active && !summary) {
        const stock=v.stock_count>0;
        if (v.phase==='draw') {
          if (stock || !v.discard_top) button('stock',t('draw_stock'),{action:'draw_stock'});
          if (v.discard_top) button('discard',t('draw_discard'),{action:'draw_discard'});
          if (v.cabo_by==null) button('cabo',t('call_cabo'),{action:'call_cabo'});
        } else if (v.phase==='decide') {
          if (v.drawn_from==='stock') button('drop',t('discard_drawn'),{action:'discard_drawn'});
          if (picked.length) button('swap',t('swap_selected'),picked.length===1 ?
            {action:'swap',index:picked[0]} : {action:'swap',indices:[...picked].sort((a,b)=>a-b)});
        } else if (v.phase==='power') {
          label('power',t('prompt_'+v.power),24,566,18,'#ffce7d');
          button('skip',t('skip_power'),{action:'skip_power'});
        } else if (v.phase==='king_decide') {
          button('swap',t('king_swap'),{action:'king_swap'});
          button('keep',t('king_pass'),{action:'king_pass'});
        }
      }
    } else {
      label('round',t('layout_round',{n:v.hand_number}),24,146,18,'#ffce7d');
      if (v.closing!=null && !over) label('closing',t('knocked',{name:names[v.closing]}),191,146,17,'#ffce7d');
      const ownInput = /^own_(\d+)$/.exec(tap);
      if (active&&v.phase==='play'&&ownInput) {
        const i=Number(ownInput[1]);
        picked=picked.includes(i)?[]:[i];
      }
      const middle=v.middle;
      label('center',t('layout_middle'),24,225,19,'#b6d6c9');
      const shown = v.phase==='choose'?Array.from({length:v.extra_count},()=>null):middle;
      shown.forEach((value,i)=>{
        const move=active&&v.phase==='play'&&picked.length?
          {action:'swap_one',hand_index:picked[0],middle_index:i}:null;
        card('middle_'+i,value,148+i*152,301,{usable:Boolean(move),move,slot:i+1});
      });
      const hand=v.hands?.[displaySeat] ?? v.hand;
      label('hand',t('layout_hand'),24,415,19,'#b6d6c9');
      hand.forEach((value,i)=>card('own_'+i,value,148+i*152,490,
        {usable:active&&v.phase==='play',choice:picked.includes(i),slot:i+1}));
      if (over && v.hands) {
        label('other_hand',names[other],24,554,18,'#b6d6c9');
        label('other_cards',v.hands[other].map(face).join('   '),250,554,22);
      }
      if (active&&v.phase==='choose') {
        button('keep',t('keep_hand'),{action:'keep'});
        button('take',t('take_hand'),{action:'take'});
      }
      if (active&&v.phase==='play') {
        button('swap_all',t('swap_all'),{action:'swap_all'});
        button('pass',t('pass'),{action:'pass'});
        if (v.closing==null&&v.scores[seat]>=20) button('knock',t('knock'),{action:'knock'});
      }
    }
    const move=active?commands.get(tap):null;
    return {scene,local_state:{key,picked,summary},...(move?{make_move:move}:{})};
  },
};
