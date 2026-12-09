import React,{useEffect,useState} from 'react';
import {Text} from 'react-native';
import {copyText} from '../platform/i18n';

export function TurnClock({deadline,serverTime,compact=false}: {
  deadline?:string|null;serverTime?:string|null;compact?:boolean;
}) {
  const [clock,setClock]=useState('');
  const expires=Date.parse(deadline || '');
  useEffect(()=>{
    if(!Number.isFinite(expires)){setClock('');return;}
    const serverNow=Date.parse(serverTime || '');
    const offset=Number.isFinite(serverNow)?serverNow-Date.now():0;
    const update=()=>{
      const seconds=Math.max(0,Math.ceil((expires-Date.now()-offset)/1000));
      setClock(`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`);
    };
    update();
    const timer=setInterval(update,1000);
    return()=>clearInterval(timer);
  },[expires,serverTime]);
  if(!Number.isFinite(expires)||!clock)return null;
  const remaining=copyText(' · {v0} remaining',{v0:clock});
  if(!compact)return <Text>{remaining}</Text>;
  return <Text testID="match-turn-clock" accessibilityLabel={remaining.trim().replace(/^·\s*/,'')}
    style={{fontSize:13,lineHeight:16,color:'#ffcf61',fontVariant:['tabular-nums']}}>{clock}</Text>;
}
