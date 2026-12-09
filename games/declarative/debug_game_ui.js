const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const event = message.event;
    const view = state.view;
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && state.turn_of_player_indices?.includes(seat);
    const defaults = {new_state:view,next_turn_player_indices:state.move_count >= 19 ?
      null : [(seat+1)%state.players.length]};
    const key = state.move_count + ':' + seat;
    let draft = previous?.key === key ? previous.draft : '';
    let page = previous?.key === key ? previous.page : 0;
    const strings = {...WORDS,...state.strings};
    const t = (key,args={}) => strings[key].replace(/\{(\w+)\}/g,(_,name)=>args[name] ?? '');
    if (active && event?.type === 'change' && event.id === 'command') draft = String(event.value).slice(0,3900);
    if (event?.type === 'tap' && event.id==='reset') draft = '';
    const scene = {
      labels:[],controls:[],
      pieces:[{id:'activity_marker',type:active?'turn':'read_only',board:'main',position:{x:31,y:76}}],
    };
    const label = (id,text,x,y,font_size,color='#e4eef8') => scene.labels.push({id,text,x,y,font_size,color});
    const button = (id,label,disabled=false) => scene.controls.push({id,kind:'button',label,disabled});
    const lines = JSON.stringify(state,null,2).split('\n').flatMap(line => line.match(/.{1,68}/gu) ?? ['']);
    const pages = Math.max(1,Math.ceil(lines.length/16));
    if (event?.type === 'tap' && event.id==='previous') page=Math.max(0,page-1);
    if (event?.type === 'tap' && event.id==='next') page=Math.min(pages-1,page+1);
    label('title',t('title'),25,16,31);
    label('snapshot',t('snapshot'),47,66,18,'#accadc');
    if (pages>1) label('sheet',t('sheet',{n:page+1,total:pages}),465,71,15,'#accadc');
    lines.slice(page*16,page*16+16).forEach((line,i)=>label('line_'+i,line,30,116+i*22,15,'#e6d8be'));
    if (page>0) button('previous',t('previous'));
    if (page+1<pages) button('next',t('next'));
    let move;
    if (active) {
      const example = JSON.stringify(defaults);
      scene.controls.push({id:'command',kind:'text',label:t('command'),value:draft});
      let candidate;
      try { candidate = draft.length ? JSON.parse(draft) : null; } catch (_) {}
      const valid = candidate && !Array.isArray(candidate) &&
        Object.prototype.hasOwnProperty.call(candidate,'new_state') &&
        Object.prototype.hasOwnProperty.call(candidate,'next_turn_player_indices');
      if (draft.length && !valid) label('invalid',t('invalid_json'),25,479,15,'#f5b29e');
      button('submit',t('submit'),!valid);
      button('example',t(defaults.next_turn_player_indices ? 'next_turn' : 'finish'));
      if (draft.length) button('reset',t('reset'));
      if (event?.type === 'tap' && event.id==='example') move = defaults;
      if (event?.type === 'tap' && event.id==='submit' && valid) move = candidate;
      if (!draft.length && example.length <= 3900) label('example_line',example.slice(0,63),25,476,14,'#accadc');
    }
    return {scene,local_state:{key,draft,page},...(move ? {make_move:move} : {})};
  },
};
