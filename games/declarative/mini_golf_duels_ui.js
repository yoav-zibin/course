const COURSE_TOP = 112;

function shotBearing(from, to) {
  return (Math.round(Math.atan2(to[1]-from[1],to[0]-from[0])*1800/Math.PI)+3600)%3600/10;
}

const gameUI = {
  reduce(message, previous) {
    const event=message.type==='ui_event'?message.event:null;
    const state=event?message.state_changed:message;
    const v=state.view;
    const strings={...WORDS,...state.strings};
    const t=(key,args={})=>strings[key].replace(/\{(\w+)\}/g,(_,name)=>args[name]??'');
    const seat=state.acting_for_player_index;
    const turn=state.turn_of_player_indices?.[0];
    const active=state.status==='ongoing'&&!state.replay&&seat!=null&&seat===turn;
    const names=state.players.map(p=>Array.from(p.name).slice(0,15).join(''));
    const over=state.status==='over';
    const key=state.move_count+':'+seat;
    const ball=v.pos[seat ?? 0];
    const initialAngle=shotBearing(ball,v.course.cup);
    let {angle,power}=previous?.key===key?previous:{angle:initialAngle,power:6};
    const tap=event?.type==='tap'?event.id:'';
    const byAngle=(delta)=>(Math.round((angle+delta)*10)+3600)%3600/10;
    if(active&&event?.type==='change') {
      if(event.id==='angle'&&Number.isFinite(event.value))angle=event.value;
      if(event.id==='power'&&Number.isFinite(event.value))power=event.value;
    }
    if(active&&tap==='left')angle=byAngle(-5);
    if(active&&tap==='right')angle=byAngle(5);
    if(active&&tap==='weaker')power=Math.max(.5,power-.25);
    if(active&&tap==='stronger')power=Math.min(14,power+.25);
    if(active&&tap==='cup')angle=initialAngle;
    const scene={pieces:[],labels:[],paths:[],controls:[]};
    const title=(id,text,x,y,font_size=20,color='#f1ebd3')=>scene.labels.push({id,text,x,y,font_size,color});
    const piece=(id,type,x,y,asset)=>scene.pieces.push({id,type,board:'course',position:{x,y},
      ...(asset?{asset}:{}),actions:[]});
    title('title',t('title'),25,11,31);
    const status=over?v.winner>=0?t('wins',{name:names[v.winner]}):t('draw'):
      active?t('turn'):t('wait',{name:names[turn]});
    title('status',status,25,50,20,'#c1ddbf');
    title('hole',t('hole',{hole:v.hole+1,par:v.par}),434,50,20,'#ecca8b');
    v.cur.forEach((strokes,i)=>title('player_'+i,t('line',{name:names[i],strokes,total:v.tot[i]+(over?0:strokes)}),
      26+308*i,83,16,i===turn?'#ffdc97':'#f1ebd3'));
    piece('fairway','course',320,205,'hole_'+v.hole);
    v.pos.forEach(([x,y],i)=>{
      if(!v.sunk[i]||i===v.lastShot?.seat)piece('ball_'+i,'ball_'+i,x,y);
    });
    if(active) {
      const theta=angle*Math.PI/180, length=36+power*6;
      const start={x:ball[0],y:COURSE_TOP+ball[1]};
      const end={x:start.x+Math.cos(theta)*length,y:start.y+Math.sin(theta)*length};
      scene.paths.push({id:'aim',points:[start,end],color:'#fff9cf',width:3});
      for(const [id,label] of [['left','aim_left'],['right','aim_right'],['cup','aim_cup'],['weaker','less_power'],['stronger','more_power']]) {
        scene.controls.push({id,label:t(label),kind:'button'});
      }
      scene.controls.push({id:'angle',kind:'number',label:t('angle'),value:angle,min:0,max:359.9,step:.1},
        {id:'power',kind:'number',label:t('power'),value:power,min:.5,max:14,step:.25},
        {id:'putt',kind:'button',label:t('putt')});
    }
    const move=active&&tap==='putt'?{angle,power}:null;
    return {scene,local_state:{key,angle,power},...(move?{make_move:move}:{})};
  },
  getLastMoveAnimations(view,scene) {
    const shot=view.lastShot;
    if(!shot||shot.hole!==view.hole||shot.frames.length<2)return null;
    const id='ball_'+shot.seat;
    if(!scene.pieces?.some(p=>p.id===id))return null;
    const count=Math.min(shot.frames.length,64);
    const path=Array.from({length:count},(_,i)=>{
      const [x,y]=shot.frames[Math.round(i*(shot.frames.length-1)/(count-1))];
      return {board:'course',position:{x,y}};
    });
    return [{piece_id:id,path,duration_ms:Math.min(1600,200+shot.frames.length*17)}];
  },
};
