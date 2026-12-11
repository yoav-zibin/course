import React,{useMemo,useState} from 'react';
import {Image} from 'react-native';
import {useVideoPlayer,VideoView,type VideoSource} from 'expo-video';
import {File,Directory,Paths} from 'expo-file-system';
import {shareAsync} from 'expo-sharing';
import {randomUUID} from 'expo-crypto';
import {Button,usePendingAction} from './components';
import {useApp} from './context';

function Movie({source}:{source:VideoSource}){
  const player=useVideoPlayer(source);
  return <VideoView player={player} nativeControls style={{width:260,height:180}}/>;
}
export function ChatAttachment({url,kind,name}:{url:string;kind:string;name:string}){
  const {p,run}=useApp(),account=p.account!;
  const [playing,setPlaying]=useState(false);
  const {pending,perform}=usePendingAction();
  const source=useMemo(()=>({uri:url,headers:{'X-User-Id':account.id,'X-User-Password':account.password}}),[url,account.id,account.password]);
  if(kind==='photo')return <Image accessibilityLabel={name} source={source} resizeMode="contain" style={{width:240,height:180}}/>;
  if(kind==='movie')return playing?<Movie source={source}/>:<Button compact onPress={()=>setPlaying(true)}>Play video</Button>;
  return <Button compact disabled={pending} onPress={()=>perform(()=>run(async()=>{
    const directory=new Directory(Paths.cache,randomUUID());
    directory.create();
    try{
      const clean=name.replace(/[^\w. -]/g,'_').replace(/^\.+/,'')||'Attachment';
      const file=await File.downloadFileAsync(url,new File(directory,clean),{headers:source.headers});
      await shareAsync(file.uri);
    }finally{directory.delete();}
  }))}>{name}</Button>;
}
