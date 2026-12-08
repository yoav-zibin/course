import React,{useEffect,useRef,useState} from 'react';
import {Animated,PanResponder,View,useWindowDimensions} from 'react-native';
import {capture,connection,Video} from '../platform/call-media';
import {useApp} from './context';
import {Button,Copy,Row,colors} from './components';

export type Call = {room:string;id:string;video:boolean;members:Record<string,string>};
function Tile({stream,label,local,index}:{stream:any;label:string;local:boolean;index:number}) {
  const {width,height}=useWindowDimensions();
  const pos=useRef(new Animated.ValueXY()).current;
  const origin=useRef({x:0,y:0});
  const startX=(index%Math.max(1,Math.floor(width/116)))*116+4;
  const startY=76+Math.floor(index/Math.max(1,Math.floor(width/116)))*100;
  const drag=React.useMemo(()=>PanResponder.create({
    onStartShouldSetPanResponder:()=>true,
    onPanResponderMove:(_,g)=>pos.setValue({x:origin.current.x+g.dx,y:origin.current.y+g.dy}),
    onPanResponderRelease:(_,g)=>{
      origin.current={x:Math.max(-startX,Math.min(width-112-startX,origin.current.x+g.dx)),
        y:Math.max(-startY,Math.min(height-100-startY,origin.current.y+g.dy))};pos.setValue(origin.current);
    },
  }),[width,height,startX,startY,pos]);
  return <Animated.View {...drag.panHandlers} style={{position:'absolute',left:startX,top:startY,width:110,height:94,
    borderRadius:14,overflow:'hidden',backgroundColor:colors.raised,transform:pos.getTranslateTransform()}}>
    <View pointerEvents="none" style={{flex:1}}><Video stream={stream} local={local}/></View>
    <Copy small numberOfLines={1}>{label}</Copy>
  </Animated.View>;
}

export function CallOverlay({call,hangup,play}:{call:Call;hangup:()=>void;play:()=>void}) {
  const {p,notify}=useApp();
  const me=p.account?.canonical_user_id||p.account!.id;
  const [streams,setStreams]=useState<Record<string,any>>({});
  const [muted,setMuted]=useState(false),[camera,setCamera]=useState(call.video);
  const finish=useRef(hangup);finish.current=hangup;
  const alert=useRef(notify);alert.current=notify;
  useEffect(()=>{
    const path=`/messenger/rooms/${call.room}/calls/${call.id}`;
    let gone=false,local:any,timer:ReturnType<typeof setTimeout>,seq=0,joined=false;
    const peers=new Map<string,any>(),waiting=new Map<string,any[]>();
    const api=p.actions.messengerRequest;
    const send=(peer:string,kind:string,data:any)=>api('POST',path,{peer,kind,data:JSON.stringify(data)});
    function peerFor(id:string,ice:any[]){
      if(peers.has(id))return peers.get(id);
      const pc=connection(ice);peers.set(id,pc);
      local.getTracks().forEach((track:any)=>pc.addTrack(track,local));
      pc.ontrack=(e:any)=>{if(!gone&&e.streams[0])setStreams(s=>({...s,[id]:e.streams[0]}));};
      pc.onicecandidate=(e:any)=>{if(!gone&&e.candidate)void send(id,'candidate',e.candidate.toJSON()).catch(()=>{});};
      return pc;
    }
    async function start(){
      local=await capture(call.video);
      if(gone){local.getTracks().forEach((t:any)=>t.stop());return;}
      setStreams({[me]:local});
      const room=await api('POST',path+'/join');
      joined=true;
      if(gone){await api('DELETE',path);return;}
      async function poll(){
        const page=await api('GET',path+'?after='+seq);
        if(gone)return;
        for(const id of page.peers as string[]){
          if(id===me||peers.has(id))continue;
          const pc=peerFor(id,room.iceServers);
          if(me<id){await pc.setLocalDescription(await pc.createOffer());await send(id,'offer',pc.localDescription);}
        }
        for(const event of page.events){
          seq=event.seq;
          if(!page.peers.includes(event.peer))continue;
          const pc=peerFor(event.peer,room.iceServers),data=JSON.parse(event.data);
          if(event.kind==='candidate'){
            if(pc.remoteDescription)await pc.addIceCandidate(data);else waiting.set(event.peer,[...(waiting.get(event.peer)||[]),data]);
          }else{
            await pc.setRemoteDescription(data);
            for(const candidate of waiting.get(event.peer)||[])await pc.addIceCandidate(candidate);
            waiting.delete(event.peer);
            if(event.kind==='offer'){await pc.setLocalDescription(await pc.createAnswer());await send(event.peer,'answer',pc.localDescription);}
          }
        }
        for(const [id,pc] of peers)if(!page.peers.includes(id)){
          pc.close();peers.delete(id);waiting.delete(id);setStreams(s=>{const next={...s};delete next[id];return next;});
        }
        if(!gone)timer=setTimeout(()=>void poll().catch(fail),900);
      }
      await poll();
    }
    function fail(error:unknown){if(!gone){alert.current(error instanceof Error?error.message:'Call disconnected');finish.current();}}
    void start().catch(fail);
    return ()=>{gone=true;clearTimeout(timer);peers.forEach(pc=>pc.close());local?.getTracks().forEach((t:any)=>t.stop());if(joined)void api('DELETE',path).catch(()=>{});};
  },[call.id,me,p.actions]);
  const local=streams[me];
  return <View pointerEvents="box-none" style={{position:'absolute',inset:0,zIndex:5}}>
    {Object.entries(streams).map(([id,stream],i)=><Tile key={id} stream={stream} local={id===me} label={id===me?'You':call.members[id]||'Participant'} index={i}/>)}
    <View style={{position:'absolute',bottom:8,alignSelf:'center',padding:6,borderRadius:14,backgroundColor:colors.surface}}>
      <Row><Button compact secondary onPress={()=>{local?.getAudioTracks().forEach((t:any)=>t.enabled=muted);setMuted(!muted);}}>{muted?'Unmute':'Mute'}</Button>
      {call.video&&<Button compact secondary onPress={()=>{local?.getVideoTracks().forEach((t:any)=>t.enabled=!camera);setCamera(!camera);}}>{camera?'Camera off':'Camera on'}</Button>}
      <Button compact secondary onPress={play}>Games</Button><Button compact danger onPress={hangup}>End call</Button></Row>
    </View>
  </View>;
}
