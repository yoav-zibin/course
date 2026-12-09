const CATEGORY = ['ones','twos','threes','fours','fives','sixes','three_of_a_kind','four_of_a_kind',
  'full_house','small_straight','large_straight','yahtzee','chance'];
const FLOWER = ['red','yellow','blue','violet','white'];
const DIE = '□⚀⚁⚂⚃⚄⚅';

const gameUI = {
  reduce(message, previous) {
    const event = message.type==='ui_event'?message.event:null;
    const state = event?message.state_changed:message;
    const v=state.view;
    const orchard=BOARD.kind==='orchard';
    const strings={...WORDS,...state.strings};
    const t=(id,args={})=>(strings[id]??id).replace(/\{(\w+)\}/g,(_,n)=>args[n]??'');
    const turn=state.turn_of_player_indices?.[0];
    const seat=state.acting_for_player_index;
    const active=state.status==='ongoing'&&!state.replay&&seat!=null&&seat===turn;
    const names=state.players.map(p=>Array.from(p.name).slice(0,15).join(''));
    const key=state.move_count+':'+seat;
    const prior=previous?.key===key?previous:{holds:v.holds,raven:v.raven_start,ranking:v.ranking,starter:v.starter};
    let {holds,raven,ranking,starter}=prior;
    const tap=event?.type==='tap'?event.id:'';
    const scene={labels:[],pieces:[],targets:[],controls:[]};
    const commands=new Map();
    const label=(id,text,x,y,font_size=19,color='#faead6')=>scene.labels.push({id,text,x,y,font_size,color});
    const piece=(id,type,x,y,text)=>scene.pieces.push({id,type,board:'main',position:{x,y},text,actions:[]});
    const button=(id,label,move)=>{scene.controls.push({id,label,kind:'button'});if(move)commands.set(id,move);};
    const target=(id,x,y,label,move)=>{scene.targets.push({id,board:'main',position:{x,y},aria_label:label,
      color:'#00000000',hit_area:{x:-44,y:-44,width:88,height:88}});if(move)commands.set(id,move);};
    const finished=state.status==='over';
    label('title',t('title'),24,15,31);
    if (!finished) label('status',active?t('sheet_turn'):t('sheet_wait',{name:names[turn]}),24,56,20,'#c3ded4');

    if (orchard) {
      if (finished) label('status',t(v.team_result==='win'?'win':'loss'),24,56,20,'#f8d799');
      const marks=v.scores;
      marks.forEach((n,i)=>label('score_'+i,names[i]+'  ♦ '+n,24+i%3*194,91+Math.floor(i/3)*24,17));
      if (v.phase==='setup'&&active) {
        if (tap==='raven_next') raven=(raven+1)%4;
        if (tap==='leader_next') starter=(starter+1)%names.length;
        if (tap==='ranking') ranking=!ranking;
        label('setup',t('setup'),24,158,24,'#f8d799');
        label('distance',t('raven_start')+' · '+raven,24,225,21);
        label('starter',t('starter')+' · '+names[starter],24,268,21);
        label('ranking_status',t(ranking?'ranking_on':'ranking_off'),24,311,21);
        button('raven_next',t('raven_start')+' · '+raven);
        if (names.length>1) button('leader_next',t('starter')+' · '+names[starter]);
        button('ranking',t(ranking?'ranking_on':'ranking_off'));
        button('prepare',t('prepare'),{type:'configure',raven_start:raven,ranking,starter});
      } else {
        const stock=Array.from(v.colors);
        const face=Array.from(v.faces);
        const legal=new Set((active?v.actions:[]).filter(m=>m.type==='flip').map(m=>m.card));
        label('garden',t('garden'),24,148,23,'#f8d799');
        stock.forEach((color,i)=>{
          const x=79+i%5*114,y=231+Math.floor(i/5)*100;
          const ready=legal.has(i);
          if (ready) piece('edge_'+i,'edge',x,y);
          const item=face[i];
          const symbol=({c:'●',r:'◆',s:'✦'})[item]??'✿';
          piece('flower_'+i,color==='.'?'unrolled':'flower_'+color,x,y,symbol);
          if (ready) target('flower_pick_'+i,x,y,(color==='.'?'':t(FLOWER[Number(color)]))+' '+(i+1),{type:'flip',card:i});
        });
        for(let i=0;i<=5;i++) piece('track_'+i,i<=v.raven?'progress':'unrolled',70+i*96,560,
          i===v.raven?'◆':String(i));
        if(v.die>=0) label('die',v.die===5?t('sun'):t(FLOWER[v.die]),424,148,20,'#f8d799');
        if(v.last>=0) label('revealed',t(({c:'card_cherry',r:'card_raven',s:'card_sleeper'})[face[v.last]]??'card_hidden'),
          24,491,18,'#f8d799');
        if(active) for(const move of v.actions) {
          if(['start','roll','continue'].includes(move.type)) button(move.type,t(move.type),move);
        }
      }
    } else {
      const best=Math.max(...v.totals);
      const winners=v.totals.flatMap((n,i)=>n===best?[i]:[]);
      if(finished) label('status',winners.length===1?t('sheet_wins',{name:names[winners[0]],score:best}):t('tie_line'),
        24,56,20,'#f8d799');
      v.totals.forEach((n,i)=>label('score_'+i,names[i]+' · '+n,24+i%3*194,94+Math.floor(i/3)*24,16,
        i===turn?'#f8d799':'#faead6'));
      label('round',t('sheet_round',{n:v.round,rolls:v.rolls_left}),24,150,19,'#f8d799');
      const hit=/^die_(\d+)$/.exec(tap);
      if(active&&v.phase==='decide'&&v.rolls_left>0&&hit) {
        holds=holds.slice();const i=Number(hit[1]);holds[i]=!holds[i];
      }
      const changed=holds.some((held,i)=>held!==v.holds[i]);
      v.dice.forEach((n,i)=>{
        const x=89+i*110;
        piece('die_box_'+i,holds[i]?'die_hold':'die',x,233,DIE[n]);
        if(active&&v.phase==='decide'&&v.rolls_left>0) target('die_'+i,x,233,t('sheet_die',{n:i+1,value:n}));
      });
      if(active&&changed) button('hold',t('sheet_hold'),{action:'hold',dice:holds});
      if(active&&!changed&&v.rolls_left>0) button('roll',t('roll'),{action:'roll'});
      CATEGORY.forEach((category,i)=>{
        const x=i<6?27:327, y=342+(i<6?i:i-6)*36;
        const scored=v.active_scores[i];
        const preview=v.preview?.[i];
        const name=t('cat_'+category);
        label('category_'+i,name,x,y,17,scored==null?'#fbead7':'#b1cbbe');
        label('points_'+i,scored==null?preview==null?'·':String(preview):String(scored),x+242,y,17,
          scored==null?'#ecc688':'#b1cbbe');
        if(active&&v.phase==='decide'&&scored==null) button('score_'+category,
          preview==null?name:name+' · '+preview,{action:'score',category});
      });
    }
    const move=active?commands.get(tap):null;
    return {scene,local_state:{key,...(orchard?{raven,ranking,starter}:{holds})},...(move?{make_move:move}:{})};
  },
};
