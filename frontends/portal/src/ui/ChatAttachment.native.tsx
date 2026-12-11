import React,{useEffect,useMemo,useState} from 'react';
import {Image} from 'react-native';
import {useVideoPlayer,VideoView} from 'expo-video';
import {File,Directory,Paths} from 'expo-file-system';
import {shareAsync} from 'expo-sharing';
import {randomUUID} from 'expo-crypto';
import {Button,usePendingAction} from './components';
import {useApp} from './context';

function Movie({uri}:{uri:string}){
  const player=useVideoPlayer(uri);
  return <VideoView player={player} nativeControls style={{width:260,height:180}}/>;
}
export function ChatAttachment({url,kind,name}:{url:string;kind:string;name:string}){
  const {p,run}=useApp(),account=p.account!;
  const [movie,setMovie]=useState<File|null>(null);
  const {pending,perform}=usePendingAction();
  const source=useMemo(()=>({uri:url,headers:{'X-User-Id':account.id,'X-User-Password':account.password}}),[url,account.id,account.password]);
  useEffect(()=>()=>{if(movie?.exists)movie.delete();},[movie]);
  if(kind==='photo')return <Image accessibilityLabel={name} source={source} resizeMode="contain" style={{width:240,height:180}}/>;
  if(movie)return <Movie uri={movie.uri}/>;
  return <Button compact disabled={pending} onPress={()=>perform(()=>run(async()=>{
    const directory=new Directory(Paths.cache,'chat-attachments');
    directory.create({idempotent:true});
    // External file receivers may still be reading after the share sheet closes.
    for(const item of directory.list())if(item instanceof File && item.modificationTime && item.modificationTime<Date.now()-86400000)item.delete();
    const clean=name.replace(/[^\w. -]/g,'_').replace(/^\.+/,'')||'Attachment';
    const file=await File.downloadFileAsync(url,new File(directory,randomUUID()+'-'+clean),{headers:source.headers});
    if(kind==='movie')setMovie(file);
    else await shareAsync(file.uri);
  }))}>{pending?'Loading attachment…':kind==='movie'?'Play video':name}</Button>;
}
