import {copyText} from '../platform/i18n';
import React, {useEffect, useRef, useState} from 'react';
import {LoadingSpinner, Notice, colors, usePendingAction} from './components';
import type {GoogleLoginProps} from './GoogleLogin';

import {loadGoogleIdentity} from '../platform/google-identity';
export default function GoogleLogin({clientId,onToken}: GoogleLoginProps) {
  const holder=useRef<HTMLDivElement>(null),callback=useRef(onToken);callback.current=onToken;
  const [error,setError]=useState('');
  const {pending,perform}=usePendingAction();
  useEffect(()=>{let active=true;
    void loadGoogleIdentity('id').then(()=>{if(!active||!holder.current)return;const google=(window as any).google.accounts.id;google.initialize({client_id:clientId,callback:(result:any)=>{if(active)void perform(async()=>{setError('');try {await callback.current(result.credential);}catch(e){if(active)setError((e as Error).message);}});}});google.renderButton(holder.current,{theme:'filled_black',size:'large',width:280});}).catch((e:Error)=>active&&setError(copyText(e.message)));
    return()=>{active=false;};
  },[clientId,perform]);
  return <><div style={{display:'flex',alignItems:'center',gap:12}} aria-busy={pending}>
    <div ref={holder} inert={pending} style={{minHeight:44,opacity:pending?.65:1}} />
    {pending&&<LoadingSpinner color={colors.accent}/>}
  </div>{error&&<Notice error>{error}</Notice>}</>;
}
