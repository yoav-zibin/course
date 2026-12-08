import React from 'react';
import {PermissionsAndroid,Platform} from 'react-native';
import {mediaDevices,RTCPeerConnection,RTCView} from 'react-native-webrtc';
export async function capture(video:boolean) {
  if (Platform.OS==='android') {
    const permissions = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,...(video?[PermissionsAndroid.PERMISSIONS.CAMERA]:[])];
    const values=await PermissionsAndroid.requestMultiple(permissions);
    if (permissions.some(p=>values[p]!=='granted')) throw new Error('Microphone or camera permission was denied.');
  }
  return mediaDevices.getUserMedia({audio:true,video:video?{facingMode:'user'}:false});
}
export const connection = (iceServers:any[]):any => new RTCPeerConnection({iceServers});
export function Video({stream,local}:{stream:any;local:boolean}) {
  return <RTCView streamURL={stream.toURL()} mirror={local} objectFit="cover" style={{width:'100%',height:'100%'}}/>;
}
