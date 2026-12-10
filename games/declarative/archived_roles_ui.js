const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const input = message.event;
    const event = input?.type === 'tap' ? input.id : '';
    const view = state.view;
    const mode = BOARD.mode;
    const code = mode === 'codenames';
    const mafia = mode === 'mafia';
    const spy = mode === 'spyfall';
    const over = state.status === 'over' || view.over;
    const privateNight=mafia&&view.seat<0;
    const acting=state.acting_for_player_index;
    const active = !over && state.status === 'ongoing' && !state.replay &&
      (privateNight?state.turn_of_player_indices?.includes(acting)&&view.options.length>0:acting===view.seat);
    const key = state.move_count + ':' + view.seat + ':' + view.phase;
    let draft = active && key === previous?.key ? previous.draft : '';
    const field = code ? 'clue_text' : view.phase === 'hint' ? 'hint' : 'guess_location';
    if (input?.type === 'change' && input.id === field && active) draft=String(input.value).slice(0,code?30:40);
    const w={...WORDS,...state.strings};
    const t=(key,args={})=>w[key].replace(/\{(\w+)\}/g,(_,name)=>args[name] ?? '');
    const names=state.players.map(player=>Array.from(player.name).slice(0,15).join(''));
    const scene={labels:[],pieces:[],targets:[],controls:[]};
    const moves=new Map();
    const label=(id,text,x,y,font_size,color='#f1e9de')=>scene.labels.push({id,text,x,y,font_size,color});
    const tile=(id,type,x,y,text)=>scene.pieces.push({id,type,board:'main',position:{x,y},text});
    const target=(id,x,y,aria_label,move,width=100,height=55)=>{
      scene.targets.push({id,board:'main',position:{x,y},aria_label,color:'#f7d99358',
        hit_area:{x:-width/2,y:-height/2,width,height}});
      moves.set(id,move);
    };
    const control=(id,label,move,disabled=false)=>{
      scene.controls.push({id,label,kind:'button',disabled});
      if (!disabled) moves.set(id,move);
    };
    const textbox=(caption,submit)=>{
      scene.controls.push({id:field,kind:'text',label:t(caption),value:draft});
      control('submit',t(submit),{[field]:draft.trim()},!draft.trim());
    };
    const team=n=>t(n===0?'team_red':'team_blue');
    const role=(n,sty)=>label('role',n,25,94,17,sty ?? '#f3d38e');
    const placeNames=()=>names.forEach((name,i)=>{
      const x=107+i*143,y=202;
      tile('seat_'+i,mafia && !view.alive[i]?'dim':i===view.seat?'selected':'badge',x,y,String(i+1));
      label('name_'+i,name,x-53,y+40,15);
    });
    label('title',t('title'),25,18,32);
    let status;
    if (over) {
      if (view.draw) status=t('board_draw');
      else if (code) status=t('won_line',{team:team(view.winner_team)});
      else if (mafia) status=t(view.mafia_won?'mafia_wins':'village_wins',{name:view.mafia_name});
      else status=t(view.spy_won?'spy_wins':spy?'group_wins':'resistance_wins',{name:view.spy_name ?? names[view.spy]});
    } else {
      if (code) status=active?t(view.phase==='clue'?'clue_turn':'guess_turn'):t('waiting',{name:names[view.seat]});
      else if (mafia) {
        if(privateNight)status=t(!active||view.your_role==='villager'?'night_wait':'night_'+view.your_role+'_turn');
        else status=active?t(view.phase+'_turn'):view.phase.startsWith('night')?t('night_wait'):t('waiting',{name:names[view.seat]});
      }
      else if (spy) status=t(active?view.phase+'_turn':'waiting_'+view.phase,{name:names[view.seat]});
      else status=active?t(view.phase+'_turn'):t('waiting',{name:names[view.seat]});
    }
    label('status',status,25,61,17,'#bfdbd6');
    if (code) {
      if (view.your_team!=null) role(t('your_team',{team:team(view.your_team)})+' · '+
        t(view.you_are_spymaster?'role_spymaster':'role_operative'));
      label('remaining',t('remaining_label',{red:view.remaining[0],blue:view.remaining[1]}),25,126,17);
      if (view.clue) label('clue',t('clue_line',{word:view.clue.word,count:view.clue.count}),25,156,20,'#f3d38e');
      const choices=new Map((active?view.options:[]).filter(m=>m.guess!==undefined).map(m=>[m.guess,m]));
      for (const [i,word] of view.words.entries()) {
        const x=75+(i%5)*123,y=225+Math.floor(i/5)*65;
        const color=(view.key??view.key_masked)?.[i];
        tile('word_'+i,color==null?'word':'word_'+color,x,y,word);
        if (view.revealed[i]) tile('revealed_'+i,'seal',x+42,y-16,'✓');
        if (choices.has(i)) target('guess_'+i,x,y,word,choices.get(i),112,48);
      }
      if (active && view.phase==='clue') textbox('placeholder','submit');
      if (active && view.options.some(move=>move.pass)) control('pass',t('pass_label'),{pass:true});
    } else if (mafia) {
      if (view.your_role) role(t('role_'+view.your_role));
      placeNames();
      if (view.last_night_victim!=null) label('night',t('night_result',{name:names[view.last_night_victim]}),25,300,16);
      if (view.last_day) {
        const eliminated=view.last_day.eliminated;
        const desc=eliminated==null?t('day_result_tie'):t('day_result_eliminated',
          {name:names[eliminated],role:t('name_'+view.last_day.role)});
        label('day',desc,25,330,16);
      }
      const history=view.investigations.slice(-5);
      history.forEach((result,i)=>label('case_'+i,t('investigation_line',
        {name:names[result.seat],result:t(result.mafia??result.is_mafia?'result_mafia':'result_not_mafia')}),
        25,365+i*24,16,'#e5cd9a'));
      if (active) for (const move of view.options) {
        if(privateNight&&move.pick===acting)control('ready',t('night_ready'),move);
        else target('pick_'+move.pick,107+move.pick*143,202,names[move.pick],move,84,65);
      }
    } else if (spy) {
      if (view.you_are_spy) role(t('you_are_spy'));
      else if (view.your_location) role(t('your_location',{loc:view.your_location}));
      placeNames();
      view.hints.slice(-6).forEach((hint,i)=>label('hint_'+i,t('hint_line',
        {name:names[hint.seat],word:hint.hint??hint.word}),25,287+i*28,16,'#ebd4a4'));
      if (active && view.text_entry) textbox(view.phase==='hint'?'placeholder_hint':'placeholder_guess',
        view.phase==='hint'?'submit_hint':'submit_guess');
      if (active) for (const move of view.options) {
        if (move.vote!==undefined) target('vote_'+move.vote,107+move.vote*143,202,names[move.vote],move,84,65);
      }
    } else {
      if (view.your_seat>=0) role(t(view.you_are_spy?'your_role_spy':'your_role_resistance'));
      placeNames();
      label('mission',t('mission_label',{n:view.mission+1,size:view.mission_size,
        results:view.results.map(x=>x?'✓':'×').join(' ')||'—'}),25,291,17,'#e5cd9a');
      label('team',t('team_label',{names:view.team.map(i=>names[i]).join(' · ')||'—'}),25,329,17);
      view.votes.forEach((vote,i)=>label('vote_'+i,t('vote_line',{name:names[vote.seat],
        vote:t(vote.approve?'approve':'reject')}),25,371+i*24,16,'#bfdbd6'));
      if (active) for (const move of view.options) {
        if (move.pick!==undefined) target('pick_'+move.pick,107+move.pick*143,202,names[move.pick],move,84,65);
        else if (move.approve!==undefined) {
          const id=move.approve?'approve':'reject';
          control(id,t(id),move);
        } else if (move.card) control(move.card,t(move.card+'_card'),move);
      }
    }
    const move=active?moves.get(event):null;
    return {scene,local_state:{key,draft},...(move?{make_move:move}:{})};
  },
};
