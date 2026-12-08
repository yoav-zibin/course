import React, {useEffect,useRef} from 'react';

export async function capture(video:boolean) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot access your microphone.');
  return navigator.mediaDevices.getUserMedia({audio:true,video});
}
export const connection = (iceServers:RTCIceServer[]):any => new RTCPeerConnection({iceServers});
export function Video({stream,local}:{stream:any;local:boolean}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(()=>{if(ref.current) ref.current.srcObject=stream;},[stream]);
  return <video ref={ref} autoPlay playsInline muted={local} style={{width:'100%',height:'100%',objectFit:'cover'}}/>;
}
