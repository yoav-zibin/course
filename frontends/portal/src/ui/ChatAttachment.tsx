import React,{useEffect,useState} from 'react';
import {Image,View} from 'react-native';
import {Button,Notice} from './components';
import {useApp} from './context';

export type AttachmentProps={url:string;kind:string;name:string};
export function ChatAttachment({url,kind,name}:AttachmentProps){
  const {p}=useApp();
  const [load,setLoad]=useState(kind==='photo'),[src,setSrc]=useState(''),[error,setError]=useState('');
  const account=p.account!;
  useEffect(()=>{
    if(!load)return;
    let active=true,objectUrl='';
    void (async()=>{
      const res=await fetch(url,{headers:{'X-User-Id':account.id,'X-User-Password':account.password}});
      if(!res.ok)throw new Error('Attachment unavailable');
      const blob=await res.blob();
      if(active){objectUrl=URL.createObjectURL(blob);setSrc(objectUrl);}
    })().catch(e=>{if(active){setError(e.message);setLoad(false);}});
    return ()=>{active=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[load,url,account.id,account.password]);
  if(!src)return <View>{!!error&&<Notice error>{error}</Notice>}<Button secondary compact disabled={load} onPress={()=>{setError('');setLoad(true);}}>{load?'Loading attachment…':kind==='movie'?'Play video':name}</Button></View>;
  if(kind==='movie')return React.createElement('video',{src,controls:true,playsInline:true,style:{width:260,maxWidth:'100%'}});
  if(kind==='photo')return <Image accessibilityLabel={name} source={{uri:src}} resizeMode="contain" style={{width:240,height:180}}/>;
  return React.createElement('a',{href:src,download:name,style:{color:'white'}},'Download '+name);
}
