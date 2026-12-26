import {useEffect,useState} from 'react';
import {copyText} from '../platform/i18n';

const second=1000;
const minute=60*second;
const hour=60*minute;

export function useTournamentCountdown(startsAt:string|undefined, locale:string) {
  const deadline=startsAt?Date.parse(startsAt):NaN;
  const [clock,setClock]=useState(()=>({deadline,now:Date.now()}));
  const now=clock.deadline===deadline?clock.now:Date.now();
  const remaining=deadline-now;
  useEffect(()=>{
    if(!Number.isFinite(deadline))return;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const tick=()=>{
      const current=Date.now();
      setClock({deadline,now:current});
      const left=deadline-current;
      if(left<=0)return;
      const delay=left>=minute?left%(left>=hour?hour:minute)+1:left%second||second;
      timer=setTimeout(tick,Math.max(250,delay));
    };
    tick();
    return ()=>clearTimeout(timer);
  },[deadline]);
  if(!Number.isFinite(remaining)||remaining<=0)return '';

  const unit=remaining>=hour?'hour':remaining>=minute?'minute':'second';
  const count=unit==='second'?Math.ceil(remaining/second):Math.floor(remaining/(unit==='hour'?hour:minute));
  let duration:string;
  try {
    duration=new Intl.NumberFormat(locale,{style:'unit',unit,unitDisplay:'long'}).format(count);
  }catch{
    duration=unit==='hour'?`${count} h`:copyText(unit==='minute'?'{v0} min':'{v0} sec',{v0:count});
  }
  return copyText('Starts in {v0}',{v0:duration});
}
