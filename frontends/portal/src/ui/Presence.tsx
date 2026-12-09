import React, {createContext, useCallback, useContext, useEffect, useRef, useState} from 'react';
import {AppState, Platform, View} from 'react-native';
import {useApp} from './context';

const Presence = createContext<{watch:(id:string)=>()=>void; online:Set<string>}|null>(null);

export function PresenceProvider({children,enabled}:{children:React.ReactNode;enabled:boolean}) {
  const {p}=useApp();
  const players=useRef(new Map<string,number>());
  const [online,setOnline]=useState(new Set<string>());
  const wake=useRef(()=>{});
  const watch=useCallback((id:string)=>{
    const count=players.current.get(id)||0;
    players.current.set(id,count+1);
    if(!count)wake.current();
    return ()=>{
      const left=(players.current.get(id)||1)-1;
      if(left)players.current.set(id,left);else players.current.delete(id);
    };
  },[]);
  useEffect(()=>{
    setOnline(new Set());
    if(!enabled||!p.account||!p.network)return;
    let active=true,busy=false,again=false,timer:ReturnType<typeof setTimeout>;
    const schedule=(ms:number)=>{clearTimeout(timer);timer=setTimeout(poll,ms);};
    async function poll(){
      if(busy){again=true;return;}
      busy=true;
      try{
        if(AppState.currentState!=='active'||(Platform.OS==='web'&&document.hidden)){setOnline(new Set());return;}
        const ids=Array.from(players.current.keys()),next=new Set<string>();
        for(let i=0;active&&i<Math.max(ids.length,1);i+=100){
          const result=await p.actions.messengerRequest('POST','/messenger/presence',{players:ids.slice(i,i+100)});
          for(const id of result.online)next.add(id);
        }
        if(active)setOnline(next);
      }catch{if(active)setOnline(new Set());}
      finally{busy=false;if(active)schedule(again?100:25000);again=false;}
    }
    wake.current=()=>schedule(100);
    const resume=AppState.addEventListener('change',wake.current);
    schedule(100);
    return()=>{active=false;clearTimeout(timer);resume.remove();wake.current=()=>{};};
  },[enabled,p.account?.id,p.baseUrl,p.network,p.actions]);
  return <Presence.Provider value={{online,watch}}>{children}</Presence.Provider>;
}

export function PresenceDot({id,overlay=false}:{id?:string|null;overlay?:boolean}){
  const context=useContext(Presence),watch=context?.watch;
  useEffect(()=>id&&watch?watch(id):undefined,[id,watch]);
  if(!id||!context)return null;
  const online=context.online.has(id);
  return <View accessible accessibilityLabel={online?'Online':'Offline'} style={[{width:10,height:10,borderRadius:5,
    borderWidth:1,borderColor:'#27313a',backgroundColor:online?'#51d782':'#9198a1'},overlay&&{position:'absolute',right:-1,bottom:-1}]}/>;
}
