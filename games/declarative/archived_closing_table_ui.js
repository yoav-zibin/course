const gameUI = {
  reduce(message, previous) {
    const event=message.type==='ui_event'?message.event:null;
    const state=event?message.state_changed:message;
    const v=state.view;
    const actor=state.acting_for_player_index;
    const active=state.status==='ongoing'&&!state.replay&&actor!=null&&state.turn_of_player_indices?.includes(actor);
    const tap=event?.type==='tap'?event.id:'';
    const key=state.move_count+':'+actor;
    const local=previous?.key===key?{...previous,fields:{...previous.fields}}:{key,fields:{}};
    const names=state.players.map(p=>Array.from(p.name).slice(0,16).join(''));
    const strings=state.strings??{};
    const t=(name,params={})=>(strings[name]??name??'—').replace(/\{(\w+)\}/g,(_,arg)=>params[arg]??'').trim();
    const scene={pieces:[],targets:[],labels:[],controls:[],paths:[]}, moves=new Map();
    const short=(value,max)=>Array.from(String(value??'')).slice(0,max).join('');
    const label=(id,value,x,y,font_size=18,color='#fff2d9')=>scene.labels.push({
      id,text:short(value,128),x,y,font_size,color,
    });
    const piece=(id,type,x,y,value)=>scene.pieces.push({
      id,type,text:value==null?undefined:short(value,40),position:{x,y},board:'main',actions:[],
    });
    const hit=(id,x,y,width,height,value,move)=>{
      scene.targets.push({id,board:'main',position:{x,y},aria_label:short(value,128),color:'#00000000',
        hit_area:{x:-width/2,y:-height/2,width,height}});
      if(move)moves.set(id,move);
    };
    const line=(id,points,color,width)=>scene.paths.push({id,points:points.map(([x,y])=>({x,y})),color,width});
    const button=(id,value,move)=>{
      scene.controls.push({id,kind:'button',label:short(value,128)});
      if(move)moves.set(id,move);
    };
    const choice=(id,value,entries,fallback)=>{
      if(!entries.length)return null;
      const options=entries.map(([k,name])=>({value:String(k),label:short(name,128)}));
      let val=local.fields[id]??String(fallback);
      if(event?.type==='change'&&event.id===id&&options.some(o=>o.value===String(event.value)))val=String(event.value);
      if(!options.some(o=>o.value===val))val=options[0].value;
      local.fields[id]=val;
      scene.controls.push({id,kind:'choice',label:short(value,128),value:val,options});
      return val;
    };
    const input=(id,value,kind,fallback,min,max)=>{
      let val=local.fields[id]??fallback;
      if(event?.type==='change'&&event.id===id){
        if(kind==='number'&&Number.isFinite(event.value))val=Math.max(min,Math.min(max,Math.trunc(event.value)));
        if(kind==='text'&&typeof event.value==='string')val=short(event.value,max);
      }
      local.fields[id]=val;
      scene.controls.push({id,kind,label:short(value,128),value:val,...(kind==='number'?{min,max}:{})});
      return val;
    };
    label('table_title',t('title'),22,15,32);
    const context={v,t,strings,names,active,actor,tap,event,local,label,piece,hit,button,choice,input,line};
    renderTable(context);
    const move=active?moves.get(tap):null;
    return {scene,local_state:local,...(move?{make_move:move}:{})};
  },
};
