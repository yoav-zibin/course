const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const view = state.view;
    const mode = BOARD.mode;
    const marbles = mode === 'zertz';
    const insert = mode === 'gipf';
    const types = mode === 'tzaar';
    const seat = view.to_move ?? view.seat;
    const over = state.status === 'over' || view.over || view.winner != null || view.draw;
    const active = !over && state.status === 'ongoing' && !state.replay && seat === state.acting_for_player_index;
    const key = state.move_count + ':' + seat;
    let from = active && key === previous?.key ? previous.from : null;
    let at = active && key === previous?.key ? previous.at : null;
    let color = active && key === previous?.key ? previous.color : null;
    const source = /^from_(\d+)$/.exec(event);
    if (active && source) {
      const cell = Number(source[1]);
      from = from === cell ? null : cell;
    }
    const colors = ['white','grey','black'];
    const colorTap = /^color_(white|grey|black)$/.exec(event);
    if (active && colorTap) {
      color = colorTap[1];
      at = null;
    }
    const place = /^place_(\d+)$/.exec(event);
    const drop = active && marbles && place ? view.drops.find(move => move.at === Number(place[1])) : null;
    if (drop?.remove.length) at = drop.at;
    if (event === 'cancel') {
      at = null;
      from = null;
      color = null;
    }

    const w = {...WORDS, ...state.strings};
    const t = (key,args={}) => w[key].replace(/\{(\w+)\}/g, (_,name) => args[name] ?? '');
    const names = state.players.map(player => Array.from(player.name).slice(0,15).join(''));
    const scene = {labels:[],pieces:[],targets:[],controls:[],paths:[]};
    const moves = new Map();
    const label = (id,text,x,y,font_size,color='#f6e8d7') => scene.labels.push({id,text,x,y,font_size,color});
    const piece = (id,type,position,extra) => scene.pieces.push({id,type,board:'main',position,...extra});
    const pos = i => ({cell:String(i)});
    const point = i => BOARD.points[i];
    const target = (id,position,aria_label,move,size=38,visible=true) => {
      scene.targets.push({id,board:'main',position,aria_label,color:visible ? '#f9d88ba0' : '#00000000',
        hit_area:{x:-size/2,y:-size/2,width:size,height:size}});
      if (move) moves.set(id,move);
    };
    const button = (id,label,move) => {
      scene.controls.push({id,label,kind:'button'});
      if (move) moves.set(id,move);
    };
    const namesFor = {name:names[seat],names:names[seat]};
    const winnerName = {name:names[view.winner]};
    const won = types ? view.reason === 'blocked' ? 'blocked_win' : view.reason ? 'type_win' : 'wins' : 'wins';
    const status = over ? (view.winner != null ? t(won,winnerName) : t('board_draw')) :
      active ? t(types ? 'your_turn' : 'your_move',namesFor) : t(types ? 'waiting' : 'waiting_for',namesFor);
    label('title',t('title'),24,16,31);
    label('status',status,24,53,18,'#b7d9cd');
    let move;
    if (marbles) {
      const counts = ([white,grey,black]) => ({white,grey,black});
      const jumps = view.jumps.map(([from,to]) => ({from,to}));
      const jumping = jumps.length > 0;
      if (view.chain >= 0) from = view.chain;
      const pool = view.pool.some(Boolean) ? view.pool : view.captured[seat];
      const help = jumping ? (view.chain >= 0 ? 'hint_chain' : 'hint_capture') :
        at !== null ? 'hint_remove' : color ? 'hint_place' : 'hint_colour';
      if (active) label('hint',t(help),24,81,17,'#e8cc91');
      label('pool',t(view.pool.some(Boolean) ? 'pool_line' : 'captured_line',counts(pool)),
        24,BOARD.height-64,16,'#b7d9cd');
      view.captured.forEach((taken,i) => label('captured_'+i,
        t('player_captured',{name:names[i],...counts(taken)}),24+i*301,BOARD.height-37,15));
      view.rings.forEach((ring,i) => {
        if (!ring) {
          piece('empty_' + i,'hole',pos(i));
          return;
        }
        piece('ring_' + i,'ring',pos(i));
        const value = at === i && color ? colors.indexOf(color)+1 : view.board[i];
        if (value) piece('marble_' + i,'marble_' + value,pos(i),{selected:i === from || i === at,
          aria_label:t('marble_here',{colour:t('colour_'+colors[value-1]),ring:i+1})});
      });
      if (active && jumping) {
        const origins = [...new Set(jumps.map(jump=>jump.from))];
        for (const i of origins) if (i !== from) target('from_'+i,pos(i),t('jump_from',{ring:i+1}),null);
        for (const jump of jumps) if (jump.from === from) {
          target('to_'+jump.to,pos(jump.to),t('jump_to',{ring:jump.to+1}),{from:jump.from,to:jump.to});
        }
      } else if (active && !jumping) {
        for (const [i,name] of colors.entries()) {
          if (pool[i] > 0) button('color_'+name,t('play_colour',{colour:t('colour_'+name),count:pool[i]}));
        }
        if (color && at === null) {
          for (const placement of view.drops) target('place_'+placement.at,pos(placement.at),
            t('place_here',{ring:placement.at+1}),null);
          if (drop && !drop.remove.length) move = {place:color,at:drop.at};
        } else if (color && at !== null) {
          const placement = view.drops.find(item=>item.at===at);
          for (const remove of placement?.remove ?? []) target('remove_'+remove,pos(remove),
            t('remove_this',{ring:remove+1}),{place:color,at,remove});
        }
      }
    } else if (insert) {
      label('stock',t('reserve_label',{a:view.reserve[0],b:view.reserve[1]}),24,82,17,'#e8cc91');
      view.cells.forEach((value,i) => {
        if (value) piece('stone_'+i,'stone_'+((value-1)%2),pos(i),{text:value > 2 ? '◆' : '',selected:from === i});
      });
      if (active) {
        for (const cell of new Set(view.options.map(move=>move.at))) {
          if (cell !== from) target('from_'+cell,pos(cell),t('enter_label',{cell:cell+1}),null,30);
        }
        for (const option of view.options) {
          if (option.at !== from) continue;
          const next = BOARD.neighbors[from][option.dir];
          const a = point(from), b = point(next);
          const position = {x:(a.x + b.x)/2,y:(a.y + b.y)/2};
          const arrow = ['→','←','↘','↖','↗','↙'][option.dir];
          piece('arrow_'+option.dir,'arrow',position,{text:arrow});
          target('dir_'+option.dir,position,t('push_direction',{arrow}),option,24,false);
        }
      }
    } else {
      const board = types ? view.board : view.cells;
      const options = !active ? [] : types ? view.legal_moves.map(([from,to])=>({type:'move',from,to})) : view.options;
      if (types) {
        label('phase',t(view.phase === 'choice' ? 'choice_phase' : 'capture_phase'),24,82,17,'#e8cc91');
        view.top_counts.forEach(([tzaar,tzarra,tott],i) =>
          label('score_'+i,names[i]+' · '+t('counts',{tzaar,tzarra,tott}),24+i*301,BOARD.height-34,15));
      } else label('score',t('stacks_label',{a:view.score[0],b:view.score[1]}),24,82,17,'#e8cc91');
      const symbols = ['✦','◆','●'];
      for (const [i, stack] of board.entries()) {
        if (!stack.length) continue;
        const top = stack[stack.length-1];
        const owner = types ? Math.floor(top/3) : 'abx'.indexOf(top);
        piece('stack_'+i,'stone_'+owner,pos(i),{
          text:types ? symbols[top%3]+stack.length : String(stack.length),selected:i===from,
        });
        if (!types && stack.includes('x') && top !== 'x') {
          const {x,y} = point(i);
          piece('anchor_'+i,'anchor',{x:x+15,y:y-14});
        }
      }
      for (const i of new Set(options.filter(move=>move.from>=0).map(move=>move.from))) {
        if (i !== from) target('from_'+i,pos(i),t('select_stack',{n:i+1}),null);
      }
      for (const option of options) if (option.from === from) {
        const targetName = types ? t(Math.floor(board[option.to][board[option.to].length - 1]/3) === seat ? 'stack_move' : 'capture_move',
          {from:from+1,to:option.to+1}) : t('move_label',{from:from+1,to:option.to+1});
        target('to_'+option.to,pos(option.to),targetName,option);
      }
      const pass = types && active && view.can_pass ? {type:'pass'} : options.find(move=>move.pass);
      if (pass) button('pass',t(types ? 'pass' : 'pass_word'),pass);
    }
    if (active && (at !== null || from !== null && (!marbles || view.chain < 0))) button('cancel',t('clear_selection'));
    move = active ? move ?? moves.get(event) : null;
    return {scene,local_state:{key,from,at,color},...(move ? {make_move:move} : {})};
  },
};
