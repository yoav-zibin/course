const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const input = message.event;
    const event = input?.type === 'tap' ? input.id : '';
    const view = state.view;
    const mode = BOARD.mode;
    const ghost = mode === 'ghost';
    const memory = mode === 'memory';
    const forest = mode === 'forest';
    const seat = view.to_move ?? view.seat;
    const active = state.status === 'ongoing' && !state.replay && state.acting_for_player_index === seat;
    const over = state.status === 'over' || view.over || view.winner != null || view.draw || view.winners?.length;
    const key = state.move_count + ':' + seat;
    let selected = active && previous?.key === key ? previous.selected : [];
    let guessing = active && previous?.key === key ? previous.guessing : false;
    let answer = active && previous?.key === key ? previous.answer : '';
    if (active && input?.type === 'change' && input.id === 'word') answer = String(input.value).slice(0,30);
    if (active && event === 'guess_mode') guessing = true;
    if (event === 'cancel_guess') {
      guessing = false;
      selected = [];
    }
    const pick = /^(?:guess_cell|recall)_(\d+)$/.exec(event);
    if (active && pick && (memory || guessing)) {
      const index = Number(pick[1]);
      if (selected.includes(index)) selected = selected.filter(item=>item!==index);
      else if (selected.length < (memory ? 8 : 4)) selected = [...selected,index];
    }

    const strings = {...WORDS, ...state.strings};
    const t = (key,args={}) => strings[key].replace(/\{(\w+)\}/g,(_, name)=>args[name] ?? '');
    const names = state.players.map(player => Array.from(player.name).slice(0,14).join(''));
    const scene = {labels:[],pieces:[],targets:[],controls:[],paths:[]};
    const moves = new Map();
    const label = (id,text,x,y,font_size,color='#f2e9df') => scene.labels.push({id,text,x,y,font_size,color});
    const piece = (id,type,x,y,text,chosen=false,aria_label) => scene.pieces.push({
      id,type,board:'main',position:{x,y},text,selected:chosen,...(aria_label ? {aria_label} : {}),
    });
    const target = (id,x,y,aria_label,move,size=44) => {
      scene.targets.push({id,board:'main',position:{x,y},aria_label,color:'#eedfa466',
        hit_area:{x:-size/2,y:-size/2,width:size,height:size}});
      if (move) moves.set(id,move);
    };
    const control = (id,label,move,disabled=false) => {
      scene.controls.push({id,kind:'button',label,disabled});
      if (move && !disabled) moves.set(id,move);
    };
    label('heading',t('title'),24,18,32);
    if (ghost) {
      const puzzle = view.challenge;
      const status = over ? t('player_wins',{name:names[view.winner]}) :
        puzzle ? active ? t('challenged',{name:names[puzzle.by]}) : t('waiting_answer',{name:names[seat]}) :
          active ? t(view.fragment ? 'your_turn':'your_turn_first') : t('waiting',{name:names[seat]});
      label('status',status,24,60,17,'#c8d8ef');
      label('round',t('meta',{round:view.round}),24,96,16,'#ecce96');
      view.letters.forEach((amount,i)=>{
        const x = 27 + (i%3)*208, y=134+Math.floor(i/3)*52;
        label('player_'+i,names[i],x,y,16,i===seat ? '#f7d99c':'#d1e1e7');
        label('tally_'+i,'GHOST'.slice(0,amount).padEnd(5,'·'),x,y+22,19,amount===5 ? '#e99b91':'#bdcedb');
      });
      const word = view.fragment.toUpperCase();
      if (word.length) {
        const visible = word.length > 20 ? '…' + word.slice(-19) : word;
        Array.from(visible).forEach((chr,i)=>piece('fragment_'+i,'glyph',
          42+(i%10)*60,285+Math.floor(i/10)*58,chr));
      } else label('empty',t('empty_fragment'),25,272,18,'#c8d8ef');
      if (view.last) {
        const last = view.last;
        label('last',t('last_'+last.reason,{name:names[last.loser],word:last.word}),24,397,16,'#ecce96');
      }
      if (active && !over && puzzle) {
        scene.controls.push({id:'word',kind:'text',label:t('word_placeholder'),value:answer});
        control('answer',t('answer'),{word:answer.trim()},!/^[a-z]{1,30}$/i.test(answer.trim()));
        control('give_up',t('give_up'),{give_up:true});
      } else if (active && !over) {
        Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ').forEach((chr,i)=>{
          const x=46+(i%9)*67, y=455+Math.floor(i/9)*54;
          piece('letter_'+chr,'keyboard',x,y,chr);
          target('write_'+chr.toLowerCase(),x,y,chr,{letter:chr.toLowerCase()});
        });
        if (word.length) control('challenge',t('challenge'),{challenge:true});
      }
    } else if (memory) {
      const showing = view.tray.length > 0;
      const winners = view.winners.map(i=>names[i]).join(' · ');
      const status = over ? t('winners',{names:winners}) : showing ?
        t('memorize') : active ? t('recall_prompt') : t('turn',{name:names[seat]});
      label('status',status,24,62,19,'#c8d8ef');
      view.scores.forEach((score,i)=>{
        const x=25+(i%4)*154, y=110+47*Math.floor(i/4);
        label('player_'+i,names[i],x,y,15,i===seat ? '#f7d99c':'#d1e1e7');
        if (score>=0) label('points_'+i,t('points',{n:score}),x,y+18,14,'#c8d8ef');
      });
      if (showing) {
        view.tray.forEach((item,i)=>piece('object_'+i,'object',82+(i%4)*151,310+Math.floor(i/4)*100,BOARD.items[item]));
        if (active && !over) control('ready',t('ready'),{ready:true});
      } else if (active && !over) {
        BOARD.items.forEach((icon,i)=>{
          const x=70+(i%6)*102, y=282+Math.floor(i/6)*83;
          piece('object_'+i,'object',x,y,icon,selected.includes(i));
          target('recall_'+i,x,y,icon,null,62);
        });
        label('selected',t('memory_count',{n:selected.length}),25,590,17,'#ecce96');
        control('recall_submit',t('recall'),{recall:selected});
      }
    } else if (forest) {
      const items = t('item_names').split('|');
      const symbols = BOARD.treasures;
      const known = new Map(view.seen);
      const status = over ? view.winner != null ? t('wins',{name:names[view.winner]}) : t('draw') :
        active ? t('your_move') : t('waiting_for',{name:names[seat]});
      label('status',status,24,60,19,'#c8d8ef');
      label('target',t('target_label',{thing:items[view.target]}),24,98,19,'#f0d294');
      const coords = i => [73+(Math.floor(i/6)%2 ? 5-i%6 : i%6)*98,175+Math.floor(i/6)*96];
      scene.paths.push({id:'trail',points:Array.from({length:26},(_,i)=>{
        const [x,y] = coords(i); return {x,y};
      }),width:6,color:'#a5aa7a'});
      for (let i=0;i<26;i++){
        const [x,y]=coords(i);
        const tree = i>=2 && i<=24 && i%2===0;
        piece('step_'+i,tree?'tree':i===25?'castle':'waypoint',x,y,
          known.has(i) ? symbols[known.get(i)] : tree ? '♠' : i===25 ? '♜' : String(i));
      }
      view.pos.forEach((cell,i)=>{
        const [x,y]=coords(cell);
        piece('pawn_'+i,'pawn_'+i,x-19+i*12,y+24,String(i+1));
      });
      if (active && !over) for (const move of view.options) {
        if (move.go) control('roll',t('go_word'),move);
        else {
          const [x,y]=coords(move.announce);
          target('tree_'+move.announce,x,y,t('announce_label',{n:move.announce}),move);
        }
      }
      const clues = [...known.entries()];
      clues.forEach(([cell,treasure],i)=>label('clue_'+cell,t('saw_label',{n:cell,thing:items[treasure]}),
        24+(i%2)*311,645+Math.floor(i/2)*22,14,'#e2e2c1'));
    } else {
      const status = over ? view.winner != null ? t('wins',{name:names[view.winner]}) : t('draw') :
        active ? t('your_move',{name:names[seat]}) : t('waiting_for',{names:names[seat]});
      label('status',status,24,61,18,'#c8d8ef');
      label('hint',t(guessing ? 'guess_hint':'fire_hint'),24,92,15,'#ecce96');
      label('ray_count',t('rays_count',{count:view.history.length}),24,124,16,'#c8d8ef');
      const name = i => 'ABCDEFGH'[i%8]+(8-Math.floor(i/8));
      for (let i=0;i<64;i++){
        const x=131+i%8*52, y=218+Math.floor(i/8)*52;
        const atom = view.atoms?.includes(i);
        const picked = selected.includes(i);
        piece('square_'+i,atom ? 'atom' : picked ? 'mark' : (i+Math.floor(i/8))%2?'slot_a':'slot_b',
          x,y,atom ? '✦' : picked ? '×' : '',picked,t(atom ? 'atom_revealed':'square',{name:name(i)}));
        if (active && !over && guessing) target('guess_cell_'+i,x,y,t('guess_pick',{name:name(i)}),null,43);
      }
      const observed = new Map();
      const pairs = new Map();
      for (const shot of view.history) {
        const {entry,outcome} = shot;
        if (outcome.kind==='exit') {
          const link = [entry,outcome.exit].sort((a,b)=>a-b).join(':');
          if (!pairs.has(link)) pairs.set(link,String(pairs.size+1));
          const tag = pairs.get(link);
          observed.set(entry,tag);
          observed.set(outcome.exit,tag);
        } else observed.set(entry,outcome.kind==='hit'?'×':'↶');
      }
      const fired = view.history.map(shot=>shot.entry);
      for (let i=0;i<32;i++){
        const offset=(i%8)*52, side=Math.floor(i/8);
        const [x,y]=[[131+offset,163],[548,218+offset],[131+offset,634],[76,218+offset]][side];
        piece('edge_'+i,observed.has(i)?'observed':'edge',x,y,observed.get(i)??['↓','←','↑','→'][side]);
        if (active && !over && !guessing && !fired.includes(i))
          target('fire_'+i,x,y,t('fire_entry',{entry:i+1}),{fire:i},34);
      }
      if (active && !over && !guessing) control('guess_mode',t('guess_button'));
      if (active && !over && guessing) {
        control('confirm_guess',t('confirm_guess',{count:selected.length}),{guess:selected},selected.length!==4);
        control('cancel_guess',t('cancel'));
      }
    }
    const move = active && !over ? moves.get(event) : null;
    return {scene,local_state:{key,selected,guessing,answer},...(move ? {make_move:move} : {})};
  },
};
