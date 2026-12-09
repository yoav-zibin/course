const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view;
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const mode = BOARD.mode;
    const set = mode === 'set';
    const expedition = mode === 'diamant';
    const bar = mode === 'bar';
    const over = state.status === 'over' || view.winners?.length > 0;
    const active = !over && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === view.seat;
    const key = state.move_count + ':' + view.seat;
    let selected = active && key === previous?.key ? previous.selected : [];
    let mask = active && key === previous?.key ? previous.mask : 0;
    const card = /^set_card_(\d+)$/.exec(event);
    if (active && set && card) {
      const id=Number(card[1]);
      if (selected.includes(id)) selected=selected.filter(n=>n!==id);
      else if (selected.length<3) selected=[...selected,id];
    }
    const die = /^keep_([0-4])$/.exec(event);
    if (active && bar && die && view.dice.includes(1) && view.rolls<3) mask^=1<<Number(die[1]);
    if (event==='reset') selected=[];
    const w = {...WORDS,...state.strings};
    const t = (key,args={}) => w[key].replace(/\{(\w+)\}/g,(_,name)=>args[name] ?? '');
    const names = state.players.map(player=>Array.from(player.name).slice(0,15).join(''));
    const scene = {labels:[],pieces:[],targets:[],controls:[]};
    const moves = new Map();
    const label=(id,text,x,y,font_size,color='#f4ecdf')=>scene.labels.push({id,text,x,y,font_size,color});
    const tile=(id,type,x,y,extra)=>scene.pieces.push({id,type,board:'table',position:{x,y},...extra});
    const target=(id,x,y,aria_label,width,height)=>scene.targets.push({
      id,board:'table',position:{x,y},aria_label,color:'#f6df8c60',
      hit_area:{x:-width/2,y:-height/2,width,height},
    });
    const control=(id,label,move,disabled=false)=>{
      scene.controls.push({id,label,kind:'button',disabled});
      if (move&&!disabled) moves.set(id,move);
    };
    const top = Math.max(...view.scores);
    const winners = view.winners?.length ? view.winners :
      view.scores.flatMap((score,i)=>score===top?[i]:[]);
    const who = names[view.seat];
    const status = over ? t(set||expedition?'winners':'winner',{names:winners.map(i=>names[i]).join(' · ')}) :
      t('turn',{name:who,rolls:view.rolls ?? ''});
    label('title',t('title'),25,19,32);
    label('status',status,25,61,19,'#c6dfd6');
    view.scores.forEach((score,i)=>{
      const x=24+i%3*208,y=114+Math.floor(i/3)*46;
      let number=score>=0 ? String(score) : '—';
      if (expedition && view.explorers.includes(i)) number+=' · +'+view.carry[i];
      label('score_'+i,names[i]+' · '+number,x,y,17,i===view.seat&&!over?'#f9d897':'#ede8d9');
    });
    if (set) {
      const attrs = id=>[1,3,9,27].map(divisor=>Math.floor(id/divisor)%3);
      view.table.forEach((id,i)=>{
        const [n,shape,ink,background]=attrs(id);
        const x=62+i%6*101,y=246+Math.floor(i/6)*80;
        tile('patterns_'+id,'set_'+ink+'_'+background,x,y,
          {text:['◆','●','▲'][shape].repeat(n+1), selected:selected.includes(id)});
        if (active) target('set_card_'+id,x,y,t('set_card',{n:n+1,shape:shape+1,color:ink+1,shade:background+1}),82,58);
      });
      label('stock',t('stock',{n:view.remaining}),25,177,17,'#c6dfd6');
      const valid = selected.length===3 && [1,3,9,27].every(divisor =>
        selected.reduce((sum,id)=>sum+Math.floor(id/divisor)%3,0)%3===0);
      if (active) {
        control('claim',t('claim'),{cards:selected},!valid);
        if (selected.length) control('reset',t('reset'));
        if (selected.length===3&&!valid) label('invalid',t('invalid_set'),25,562,16,'#f3c3a0');
      }
    } else if (expedition) {
      label('round',t('expedition',{n:Math.min(5,view.round+1)}),24,220,18,'#f5d494');
      label('trail',t('loose',{n:view.loose,relics:view.trailRelics}),24,249,17,'#c6dfd6');
      view.path.forEach((card,i)=>{
        const x=54+(i%9)*67,y=315+Math.floor(i/9)*63;
        tile('trail_'+i,card===0?'relic':card>0?'treasure':'hazard_'+(-card),x,y,
          {text:card===0?'★':card>0?String(card):BOARD.hazards[-card-1]});
      });
      if (active) {
        control('explore',t('explore'),{leave:false});
        control('leave',t('leave'),{leave:true});
      }
    } else {
      const count=view.dice.length;
      label('hint',t('hint'),25,222,16,'#c6dfd6');
      if (!bar) label('unbanked',t('unbanked',{n:view.points}),25,256,17,'#f5d494');
      view.dice.forEach((value,i)=>{
        const x=316+(i-(count-1)/2)*106,y=342;
        const selected=!!(mask&(1<<i));
        tile('die_'+i,bar?'dice':'cube',x,y,bar?{die_value:value,selected}:{text:value===0?'★':String(value)});
        if (active&&bar&&view.dice.includes(1)&&view.rolls<3)
          target('keep_'+i,x,y,t('keep',{n:i+1,face:value}),75,73);
      });
      if (active&&bar) {
        control('roll',t('roll'),{keep:mask},view.rolls>=3||mask===31);
        control('bank',t('bank'),{bank:true},view.rolls===0);
      } else if (active) {
        const canBank=!view.forced&&view.points>=(view.scores[view.seat]?5:35);
        control('roll',t('roll'),{roll:true});
        control('bank',t('bank'),{bank:true},!canBank);
      }
    }
    const move=active ? moves.get(event) : null;
    return {scene,local_state:{key,selected,mask},...(move ? {make_move:move} : {})};
  },
};
