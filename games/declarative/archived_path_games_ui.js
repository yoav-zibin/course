const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const view = state.view;
    const mode = BOARD.mode;
    const date = mode === 'date';
    const clue = mode === 'clue';
    const careers = mode === 'careers';
    const mall = mode === 'mall';
    const over = state.status === 'over' || view.over;
    const active = !over && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === view.seat;
    const key = state.move_count + ':' + view.seat;
    let options = active ? view.options : [];
    let selected = active && key === previous?.key ? previous.selected : [null,null,null];
    const picker = /^pick_([012])_([0-5])$/.exec(event);
    if (active && clue && picker) {
      const field = Number(picker[1]), choice = Number(picker[2]);
      selected = selected.map((value,i)=>i===field ? value===choice ? null : choice : value);
    }
    const strings = {...WORDS,...state.strings};
    const t = (key,args={}) => strings[key].replace(/\{(\w+)\}/g,(_,name)=>args[name] ?? '');
    const names = state.players.map(player=>Array.from(player.name).slice(0,15).join(''));
    const scene = {labels:[],pieces:[],controls:[],targets:[],paths:[]};
    const moves = new Map();
    const label = (id,text,x,y,font_size,color='#f6eee5') => scene.labels.push({id,text,x,y,font_size,color});
    const tile = (id,type,x,y,text,chosen=false) => scene.pieces.push({
      id,type,board:'main',position:{x,y},text,selected:chosen,
    });
    const control = (id,label,move,disabled=false) => {
      scene.controls.push({id,kind:'button',label,disabled});
      if (move && !disabled) moves.set(id,move);
    };
    const select = (id,x,y,aria_label,move) => {
      scene.targets.push({id,board:'main',position:{x,y},color:'#ffe7a665',aria_label,
        hit_area:{x:-43,y:-24,width:86,height:48}});
      if (move) moves.set(id,move);
    };
    const status = over ? view.winner != null ? t('wins',{name:names[view.winner]}) : t('draw') :
      active ? t('your_move') : t('waiting_for',{name:names[view.seat]});
    label('title',t('title'),25,18,31);
    label('status',status,25,62,19,'#ccdad5');
    names.forEach((name,i)=>{
      const x=24+i%2*309,y=108+Math.floor(i/2)*48;
      let detail;
      if (date) detail=t('cards_label',{name,n:view.sizes[i]});
      else if (careers) detail=t('score_label',{name,n:view.scores[i]});
      else if (clue) detail=t('pos_label',{name,n:view.pos[i]})+(view.out[i] ? ' · '+t('eliminated') : '');
      else detail=t('cash_label',{name,n:view.cash[i]});
      if (mall) detail+=' · '+t('items_count',{n:view.left_counts[i]});
      label('player_'+i,detail,x,y,16,i===view.seat && !over ? '#ffd893' : '#e8dfd3');
      if (careers) label('career_'+i,view.st[i].map((n,j)=>['★','♥','●'][j]+' '+n).join('   '),x,y+21,14,'#ccdad5');
    });

    if (date) {
      const items = t('cat_names').split('|');
      view.hand.forEach((c,i)=>tile('card_'+i,'card_'+c,72+i%7*82,276+Math.floor(i/7)*75,BOARD.icons[c]));
      label('stock',t('deck_left',{n:view.deck_left}),25,193,17,'#ebcd93');
      options.forEach(move=>{
        if (move.go) control('draw_card',t('draw_word'),move);
        else control('date_'+move.date,t('date_label',{thing:items[move.date]}),move);
      });
    } else {
      const cells = careers ? 20 : mall ? 16 : clue ? 12 : 32;
      const columns = careers ? 5 : mall || clue ? 6 : 8;
      const xStep = (mode === 'payday' ? 72 : 98);
      const start = (640-xStep*(columns-1))/2;
      const coordinates = i => {
        const row=Math.floor(i/columns),col=i%columns;
        return {x:start+(row%2===0?col:columns-1-col)*xStep,y:240+row*(clue ? 84 : 86)};
      };
      const points=Array.from({length:cells},(_,i)=>coordinates(i));
      scene.paths.push({id:'route',points,color:'#d6cb9d',width:4});
      const rooms = clue ? t('place_names').split('|') : [];
      const suspects = clue ? t('who_names').split('|') : [];
      const snacks = clue ? t('snack_names').split('|') : [];
      const remember = new Set(clue ? view.seen : mall ? view.left : []);
      for (const [i,{x,y}] of points.entries()) {
        const known = mall && remember.has(i);
        const highlight = clue && i%2===1;
        const value = clue ? i%2===1 ? String(1+Math.floor(i/2)) : '·' :
          i===0 ? '◆' : String(i);
        tile('space_'+i,known||highlight?'highlight':'step',x,y,value,known);
      }
      view.pos.forEach((location,i)=>{
        const {x,y}=coordinates(location);
        if (!clue || !view.out[i]) tile('pawn_'+i,'pawn_'+i,x-23+i*15,y+28,String(i+1));
      });
      if (mall && view.left.length) {
        label('list',t('shopping_list',{items:view.left.join(' · ')}),24,531,17,'#ebcd93');
      }
      if (clue) {
        const fields = [suspects,snacks,rooms];
        view.facts.forEach(([type,slot],i)=>label('fact_'+i,
          type===3 ? t('here_fact') : t('not_fact',{thing:fields[type][slot]}),
          24+(i%2)*309,431+Math.floor(i/2)*21,14,'#d5e1d7'));
        options = options.filter(move=>move.go || move.accuse);
        if (active) {
          for (const [field,entries] of fields.entries()) {
            for (const [i,value] of entries.entries()) {
              const x=64+i*98,y=541+field*51;
              tile('guess_'+field+'_'+i,'guess',x,y,String(i+1),selected[field]===i);
              select('pick_'+field+'_'+i,x,y,value,null);
              label('option_label_'+field+'_'+i,value,x-42,y+17,11);
            }
          }
          const solution = options.find(move=>!move.go && move.accuse.every((value,i)=>value===selected[i]));
          if (solution) control('accuse',t('accuse_label',
            {who:suspects[selected[0]],snack:snacks[selected[1]],place:rooms[selected[2]]}),solution);
        }
      }
      const roll = options.find(move=>move.go);
      if (roll) control('roll',t('go_word'),roll);
    }
    const move = active ? moves.get(event) : null;
    return {scene,local_state:{key,selected},...(move ? {make_move:move} : {})};
  },
};
