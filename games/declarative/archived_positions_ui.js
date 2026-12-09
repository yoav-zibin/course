const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view;
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const star = BOARD.mode === 'star';
    const seat = view.to_move;
    const over = state.status === 'over' || view.winner != null || view.draw;
    const active = !over && state.status === 'ongoing' && !state.replay && state.acting_for_player_index === seat;
    const key = state.move_count + ':' + seat;
    let from = active && previous?.key === key ? previous.from : null;
    let to = active && previous?.key === key ? previous.to : null;
    const start = /^origin_(\d+)$/.exec(event);
    if (active && start) {
      const cell = Number(start[1]);
      from = from === cell ? null : cell;
      to = null;
    }
    if (event === 'cancel') {
      from = null;
      to = null;
    }
    const w = {...WORDS,...state.strings};
    const t = (key,args={}) => w[key].replace(/\{(\w+)\}/g,(_,name)=>args[name] ?? '');
    const names = state.players.map(player=>Array.from(player.name).slice(0,16).join(''));
    const scene = {labels:[],pieces:[],targets:[],paths:[],controls:[]};
    const moves = new Map();
    const label = (id,text,x,y,font_size,color='#f6eddc') => scene.labels.push({id,text,x,y,font_size,color});
    const position = index => ({cell:String(star ? index : (7-Math.floor(index/9))*9+index%9)});
    const piece = (id,type,index,extra) => scene.pieces.push({id,type,board:'main',position:position(index),...extra});
    const target = (id,index,aria_label,move,size=42) => {
      scene.targets.push({id,board:'main',position:position(index),aria_label,color:'#f6dfa166',
        hit_area:{x:-size/2,y:-size/2,width:size,height:size}});
      if (move) moves.set(id,move);
    };
    const control = (id,label,move) => {
      scene.controls.push({id,kind:'button',label});
      if (move) moves.set(id,move);
    };
    const status = over ? view.winner != null ? t('wins',{name:names[view.winner]}) : t('draw') :
      active ? t(star ? 'your_move':'your_turn') : t(star ? 'waiting_for':'turn_of',{name:names[seat]});
    label('title',t('title'),24,17,32);
    label('status',status,24,61,19,'#b7dfd2');
    if (star) {
      label('score',t('score_count',{black:view.score_b,white:view.score_w}),24,93,18,'#f5d693');
      for (const [index,value] of Array.from(view.board).entries()) {
        if (value !== '0') piece('stone_'+index,'stone_'+value,index,{selected:view.last===index});
        else if (active) target('cell_'+index,index,t('board_cell',{cell:BOARD.names[index]}),{at:index},31);
      }
      if (active) {
        control('pass',t('pass_button'),{pass:true});
        if (view.can_swap) control('swap',t('swap_button'),{swap:true});
      }
    } else {
      const operations = active ? view.options : [];
      const choices = operations.filter(move=>move.from===from);
      const routes = new Map();
      for (const move of choices) {
        const entries = routes.get(move.to) ?? [];
        routes.set(move.to,[...entries,move]);
      }
      const destination = /^land_(\d+)$/.exec(event);
      if (active && destination && (routes.get(Number(destination[1]))?.length ?? 0)>1) to = Number(destination[1]);
      label('hint',t(to !== null ? 'bend_hint':from !== null ? 'move_hint':'select_hint'),24,89,16,'#e7ca93');
      view.captured.forEach((count,i)=>label('score_'+i,names[i]+' · '+t('captured',{count}),24+i*302,120,15));
      for (const [i,space] of view.key_spaces.entries()) piece('goal_'+i,'goal',space);
      for (const die of view.pieces) {
        const square = BOARD.names[die.sq];
        const owner = die.seat === 0 ? 'south':'north';
        const aria_label = t(owner+(die.king?'_key_on_square':'_die_on_square'),{square,top:die.top});
        const options = operations.some(move=>move.from===die.sq);
        piece('die_'+die.sq,die.king ? 'key_'+die.seat : 'die_'+die.seat,die.sq,
          {selected:die.sq===from,die_value:die.top,aria_label});
        if (active && options && to === null) target('origin_'+die.sq,die.sq,aria_label,null);
      }
      if (to === null) {
        for (const [cell,entries] of routes) target('land_'+cell,cell,
          t('board_cell',{cell:BOARD.names[cell]}),entries.length===1 ? entries[0] : null);
      } else {
        for (const move of routes.get(to) ?? []) {
          const bend = move.bend;
          if (bend !== undefined) {
            const points = [from,bend,to].map(index=>BOARD.points[index]);
            scene.paths.push({id:'route_'+bend,color:'#b7d8b370',points,width:4});
            target('bend_'+bend,bend,t('board_cell',{cell:BOARD.names[bend]}),move);
          }
        }
      }
      if (active && from !== null) control('cancel',t('board_cancel'));
    }
    const move = active ? moves.get(event) : null;
    return {scene,local_state:{key,from,to},...(move ? {make_move:move} : {})};
  },
};
