const SUIT = '♣♦♥♠';
const COLORS = {R:'row_red', Y:'row_yellow', G:'row_green', B:'row_blue'};

function face(card) {
  if (typeof card === 'string') return card.slice(1);
  const rank = card % 13 + 2;
  return (({11:'J',12:'Q',13:'K',14:'A'}[rank]) || rank) + SUIT[Math.floor(card / 13)];
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const strings = {...WORDS,...state.strings};
    const t = (id,args={}) => strings[id].replace(/\{(\w+)\}/g,(_,x)=>args[x] ?? '');
    const names = state.players.map(p=>Array.from(p.name).slice(0,15).join(''));
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && state.turn_of_player_indices?.includes(seat);
    const rowGame = BOARD.kind === 'elfer_raus';
    const spit = BOARD.kind === 'spit';
    const hand = v.hand ?? v.row ?? [];
    const available = active ? v.legal ?? v.choices : [];
    const winners = v.winners ?? (v.winner == null ? [] : [v.winner]);
    const turn = v.seat ?? v.to_move;
    const key = state.move_count+':'+seat;
    const prior = previous?.key === key ? previous : {page:0,picked:null};
    let {page,picked} = prior;
    const commandFor = new Map();
    const scene = {labels:[],controls:[],targets:[],pieces:[]};
    const label = (id,text,x,y,font_size=19,color='#f9eddf') =>
      scene.labels.push({id,text,x,y,font_size,color});
    const piece = (id,type,x,y,text) =>
      scene.pieces.push({id,type,board:'main',position:{x,y},text,actions:[]});
    const tap = event?.type === 'tap' ? event.id : '';
    const maxPage = Math.max(0,Math.ceil(hand.length/14)-1);
    if (tap === 'cards_back') page = Math.max(0,page-1);
    if (tap === 'cards_more') page = Math.min(maxPage,page+1);
    const selected = /^hand_(\d+)$/.exec(tap);
    const identity = index => spit ? index : hand[index];
    const matches = (o,value) => rowGame ? o === value : spit ? o.from === value : o.card === value;
    if (!rowGame && active && selected) {
      const value = identity(Number(selected[1]));
      if (available.some(o=>matches(o,value))) picked = picked === value ? null : value;
    }
    const button = (id,label,action) => {
      scene.controls.push({id,label,kind:'button'});
      if (action) commandFor.set(id,action);
    };
    const card = (id,value,x,y,on,labelText,action,chosen=false) => {
      const hidden = value == null || value === -1;
      if (on || chosen) piece('edge_'+id,chosen?'selected':'edge',x,y);
      const name = hidden ? '' : face(value);
      const color = typeof value === 'string' ? value[0] : name.endsWith('♦') || name.endsWith('♥')?'warm':'cool';
      piece('body_'+id,hidden?'empty':'card_'+color,x,y,hidden?'◇':name);
      if (on) {
        scene.targets.push({id,board:'main',position:{x,y},color:'#00000000',aria_label:labelText,
          hit_area:{x:-38,y:-42,width:76,height:84}});
        if (action) commandFor.set(id,action);
      }
    };
    label('title',t('title'),24,15,31);
    const status = state.status === 'over' ?
      winners.length === 1?t('fast_wins',{name:names[winners[0]]}):t('fast_draw') :
      active?t('fast_move'):t('fast_wait',{name:names[turn]});
    label('status',status,24,55,21,'#b7d8cf');
    (v.counts ?? v.hand_counts).forEach((count,i)=>label('count_'+i,names[i]+' · '+count,24+i*296,96,17,
      i===turn?'#ffcf83':'#f9eddf'));
    if (rowGame) {
      Object.keys(COLORS).forEach((color,i)=>{
        const y=165+51*i;
        const row=v.rows[color];
        for (let rank=1; rank<=20; rank++) {
          const placed = row && rank >= row[0] && rank <= row[1];
          if (placed || rank===11) piece('row_'+color+'_'+rank,placed?'row_'+color:'starter',43+(rank-1)*28,y,String(rank));
        }
      });
      label('stock',t('fast_stock',{count:v.stock_count}),24,350,17,'#f3d09a');
    } else {
      label('center',t('fast_center'),24,142,19,'#f3d09a');
      v.tops.forEach((value,i)=>{
        const action=picked==null?null:available.find(o=>matches(o,picked)&&(o.p ?? o.to)===i);
        card('pile_'+i,value,209+i*210,238,Boolean(action),t('fast_place',{n:i+1}),action);
      });
      if (picked!=null) label('place',t('fast_pick_pile'),24,309,18,'#f3d09a');
    }
    if (hand.length) label('hand',t('fast_hand'),24,391,20,'#b7d8cf');
    hand.slice(page*14,(page+1)*14).forEach((value,i)=>{
      const index=page*14+i;
      const action=available.find(o=>matches(o,identity(index)));
      const description = rowGame ? t(COLORS[value[0]])+' '+face(value) : value===-1?'':face(value);
      card('hand_'+index,value,65+(i%7)*83,456+Math.floor(i/7)*94,Boolean(action),
        t('fast_card',{card:description}),rowGame?{type:'play',card:value}:null,picked===identity(index));
    });
    if (page>0) button('cards_back',t('fast_back'));
    if (page<maxPage) button('cards_more',t('fast_more'));
    if (rowGame) {
      if (active && v.can_draw) button('draw',t('fast_draw_card'),{type:'draw'});
      if (active && v.can_end) button('end',t('fast_end'),{type:'end'});
    } else if (active && (available.length===0 || available[0].pass)) button('pass',t('fast_pass'),{pass:true});
    const move=active?commandFor.get(tap):null;
    return {scene,local_state:{key,page,picked},...(move?{make_move:move}:{})};
  },
};
