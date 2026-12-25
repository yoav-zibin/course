import React from 'react';
import type {MatchTiming} from '../core/types';
import {copyText} from '../platform/i18n';
import {Button,Card,Choices,Copy,Field,Row} from './components';

type ExtraTime = 'none' | 'increment' | 'delay';
export type SpeedOptions = {ready:string; bank:string; move:string; extra:ExtraTime; seconds:string};

export const defaultSpeedOptions:SpeedOptions = {
  ready:'300',bank:'600',move:'60',extra:'none',seconds:'0',
};

// A zero allowance removes that clock. An untimed match omits the whole timing object.
export function speedTiming(speed:number, options:SpeedOptions):MatchTiming|null|undefined {
  if(speed===0)return null;
  const ready=Number(options.ready),bank=Number(options.bank);
  const turn=speed===-1?0:speed===-2?Number(options.move):speed;
  const extra=options.extra==='none'?0:Number(options.seconds);
  if(![ready,bank,turn].every(value=>Number.isInteger(value)&&value>=0&&value<=86400)||
     !Number.isInteger(extra)||extra<0||extra>3600||(!turn&&!bank)||(extra>0&&!bank))return undefined;
  return {ready_seconds:ready,turn_seconds:turn||null,bank_seconds:bank||null,
    increment_seconds:options.extra==='increment'?extra:0,delay_seconds:options.extra==='delay'?extra:0};
}

export function SpeedMatchOptions({label,speed,onSpeed,options,onChange,help,onHelp}:{
  label:string;speed:number;onSpeed:(speed:number)=>void;
  options:SpeedOptions;onChange:(options:SpeedOptions)=>void;
  help:boolean;onHelp:()=>void;
}) {
  const update=(key:'ready'|'bank'|'move'|'seconds')=>(value:string)=>{
    onChange({...options,[key]:value.replace(/[^0-9]/g,'')});
  };
  return <>
    <Row><Button secondary compact expanded={help} label={copyText('How speed match clocks work')} onPress={onHelp}>?</Button></Row>
    {help&&<Card>
      <Copy>{copyText('The Ready window starts when all players have joined, or when the host opens check-in early. Play begins when everyone is ready. Set the window to 0 to start immediately.')}</Copy>
      <Copy>{copyText('Time per move resets after each move. The time bank is each player’s total thinking time. If both clocks are on, the first one to expire ends the match and the player who ran out of time loses.')}</Copy>
      <Copy>{copyText('Increment adds seconds to your bank after a completed move. Delay gives you free seconds before your bank counts down. Unused delay expires, and the move limit still applies.')}</Copy>
      <Copy>{copyText('If anyone misses check-in, they lose and any stakes are returned to all players. If nobody checks in, the match ends in a draw.')}</Copy>
    </Card>}
    <Choices label={label} value={speed} options={[
      {value:0,label:copyText('No clock')},...[60,180,300,600].map(value=>({value,label:`${value/60} min`})),
      {value:-1,label:copyText('Bank only')},{value:-2,label:copyText('Custom')},
    ]} onChange={onSpeed}/>
    {speed!==0&&<>
      {speed===-2&&<Field label={copyText('Move limit in seconds')} value={options.move} keyboardType="number-pad" maxLength={5} onChangeText={update('move')}/>}
      <Field label={copyText('Ready window in seconds')} value={options.ready} keyboardType="number-pad" maxLength={5} onChangeText={update('ready')}/>
      <Field label={copyText('Time bank per player in seconds')} value={options.bank} keyboardType="number-pad" maxLength={5} onChangeText={update('bank')}/>
      <Choices<ExtraTime> label={copyText('Extra time')} value={options.extra} options={[
        {value:'none',label:copyText('None')},{value:'increment',label:copyText('Increment')},
        {value:'delay',label:copyText('Delay')},
      ]} onChange={extra=>onChange({...options,extra})}/>
      {options.extra!=='none'&&<Field label={copyText('Extra seconds per move')} value={options.seconds} keyboardType="number-pad" maxLength={4} onChangeText={update('seconds')}/>}
    </>}
  </>;
}
