import React, {type ReactNode, useEffect, useRef, useState} from 'react';
import {AccessibilityInfo, Animated, Platform, type StyleProp, type TextStyle} from 'react-native';
import {colors} from './components';

export function CosmeticName({effect,color,children,style,testID}:{effect?:string;color?:string;children:ReactNode;style?:StyleProp<TextStyle>;testID?:string}) {
  const phase=useRef(new Animated.Value(0)).current;
  const [reduce,setReduce]=useState(true);
  const moving=['effect-pulse','effect-aurora','effect-inferno','effect-cosmic'].includes(effect||'');
  useEffect(()=>{
    let active=true;
    AccessibilityInfo.isReduceMotionEnabled().then(value=>{if(active)setReduce(value);}).catch(()=>{});
    const sub=AccessibilityInfo.addEventListener('reduceMotionChanged',setReduce);
    return()=>{active=false;sub.remove();};
  },[]);
  useEffect(()=>{
    phase.setValue(0);
    if(!moving||reduce)return;
    const anim=Animated.loop(Animated.sequence([
      Animated.timing(phase,{toValue:1,duration:2400,useNativeDriver:false,isInteraction:false}),
      Animated.timing(phase,{toValue:0,duration:2400,useNativeDriver:false,isInteraction:false}),
    ]));
    anim.start();return()=>anim.stop();
  },[effect,moving,reduce,phase]);
  const serif=Platform.OS==='android'?'serif':'Georgia';
  const mono=Platform.OS==='ios'?'Menlo':'monospace';
  const shadow=(tint:string,radius:number,x=0,y=0):TextStyle=>({textShadowColor:tint,textShadowRadius:radius,textShadowOffset:{width:x,height:y}});
  const styles:Record<string,TextStyle>={
    'effect-serif':{fontFamily:serif,fontWeight:'600',letterSpacing:.3},
    'effect-rounded':{fontFamily:'sans-serif',fontWeight:'900',letterSpacing:-.4},
    'effect-shadow':{...shadow('#030712',1,2,3),fontWeight:'900',letterSpacing:.4},
    'effect-signature':{fontFamily:serif,fontStyle:'italic',fontWeight:'600',letterSpacing:.3},
    'effect-typewriter':{fontFamily:mono,fontWeight:'500',letterSpacing:-.5,color:color||'#e4dcc7'},
    'effect-spaced':{letterSpacing:2.4,fontWeight:'500'},
    'effect-outline':{color:color||'#d7effa',...shadow('#587e9c',1,1,1),fontFamily:serif,letterSpacing:.7},
    'effect-glow':{...shadow(color||'#bda8ff',9)},
    'effect-neon':{color:color||'#a7fff0',...shadow(color||'#32c8c0',14),fontWeight:'500',letterSpacing:.8},
    'effect-sunset':{color:color||'#ffc192',...shadow('#bf4c88',1,0,3),fontStyle:'italic',fontWeight:'900',letterSpacing:.4},
    'effect-arcade':{fontFamily:mono,color:color||'#ffe19a',fontWeight:'900',...shadow('#b36d38',0,2,2)},
    'effect-electric':{color:color||'#d0e9ff',fontWeight:'900',fontStyle:'italic',...shadow('#6c73e8',0,-2,2),letterSpacing:.5},
    'effect-moonstone':{fontFamily:serif,fontWeight:'700',letterSpacing:.7,color:color||'#ded0f6',...shadow('#76618f',1,0,1)},
    'effect-opal':{fontStyle:'italic',fontWeight:'600',letterSpacing:.5,color:color||'#c5e7df',...shadow('#b7a3d0',4)},
    'effect-rose-quartz':{fontWeight:'900',letterSpacing:.4,color:color||'#f5c7dc',...shadow('#8e4e77',0,0,2)},
    'effect-jade':{fontFamily:serif,fontWeight:'700',letterSpacing:1.2,color:color||'#b1e9c8',...shadow('#316e5a',0,0,1)},
    'effect-frosted':{fontWeight:'800',letterSpacing:.6,color:color||'#e0f4ff',...shadow('#7499b7',3,0,2)},
    'effect-pulse':{color:color||'#e0d5ff',...shadow(color||'#bda8ff',10),letterSpacing:.9},
    'effect-royal':{fontFamily:serif,letterSpacing:1.1,color:color||'#ffe1a0',...shadow('#b49045',4,0,1),fontWeight:'700'},
    'effect-aurora':{color:color||'#9bf4d5',...shadow('#7b83cf',10),letterSpacing:.7},
    'effect-inferno':{fontFamily:serif,fontStyle:'italic',color:color||'#ffd59c',...shadow('#ed7547',10,0,-2)},
    'effect-cosmic':{fontFamily:mono,fontWeight:'700',letterSpacing:1,color:color||'#b9dfff',...shadow('#916dd7',10)},
  };
  const animatedTint=effect==='effect-aurora'?['#9bf4d5','#cca9ff']:effect==='effect-inferno'?['#ffde9e','#ff9169']:['#b9dfff','#e0b4ff'];
  return <Animated.Text testID={testID} style={[
    {color:color||colors.text,fontWeight:'700'},style,styles[effect||''],
    moving&&!reduce&&(effect==='effect-pulse'?{opacity:phase.interpolate({inputRange:[0,1],outputRange:[1,.65]})}:{color:color||phase.interpolate({inputRange:[0,1],outputRange:animatedTint})}),
  ]}>{children}</Animated.Text>;
}
