import React,{useId,useState} from 'react';
import {Image,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import Svg,{Path} from 'react-native-svg';
import type {Account} from '../core/types';
import {recordDiagnosticEvent} from '../core/diagnostics';
import {copyText} from '../platform/i18n';
import {colors} from './components';

const paths={
  plus:'M12 5v14M5 12h14',
  close:'m6 6 12 12M18 6 6 18',
  video:'M3 6h12v12H3ZM15 10l6-4v12l-6-4Z',
  earlier:'M3 10a9 9 0 1 1 1 7M3 4v6h6m3-3v6l3 2',
  chats:'M20.5 11a7.8 7.8 0 0 1-8 7.5 9 9 0 0 1-3.5-.7L4 20l1-4.5A7 7 0 0 1 3.5 11a8.5 8.5 0 0 1 17 0Z',
  calls:'M6 3 9 2.8l2 5-2.5 2a14 14 0 0 0 5.7 5.7l2-2.5 5 2-.2 3c-.2 2-1.8 3-3.6 2.8C10.8 20 4 13.2 3.2 6.6 3 4.8 4 3.2 6 3Z',
  games:'M7 6h10c2 0 3 2 3.5 4.5l1 5c.5 3-1.7 4.3-3.6 2.5L15 15H9l-2.9 3c-1.9 1.8-4.1.5-3.6-2.5l1-5C4 8 5 6 7 6ZM8 9v4m-2-2h4m6-1h.1m2 2h.1',
  matches:'M3 4l4 1 11 11-2 2L5 7 3 4Zm18 0-4 1-4 4m-4 4-3 3 2 2 3-3m2 3 5-5m-12 0 5 5m6-1 4 4M7 17l-4 4',
  notifications:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',
  account:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 8 0 0 1 16 0v2',
};
type Icon=keyof typeof paths;
export function NavigationGlyph({kind,color=colors.text}:{kind:Icon;color?:string}){
  return <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><Path d={paths[kind]}/></Svg>;
}

// Two stacked tiles form a B, with a play arrow cut into the lower tile.
function BrandMark(){
  return <Svg width={28} height={28} viewBox="0 0 32 32" aria-hidden>
    <Path fill="#81b82d" d="M4 6a3 3 0 0 1 3-3h12a7 7 0 0 1 7 7c0 4-3 7-7 7H4Z"/>
    <Path fill="#c6f432" fillRule="evenodd" d="M4 14h16a8 8 0 0 1 0 16H7a3 3 0 0 1-3-3Zm10 3v10l8-5Z"/>
  </Svg>;
}
type Actions={account:Account|null;baseUrl:string;unread:number;ready:boolean;onAccount:()=>void;onNotifications:()=>void};
function AccountActions({account,baseUrl,unread,ready,onAccount,onNotifications,compact=false}:{compact?:boolean}&Actions){
  const description=useId();
  const [failed,setFailed]=useState('');
  let picture='';
  try{if(account?.picture_url)picture=new URL(account.picture_url,baseUrl).href;}catch{}
  return <>{(['notifications','account'] as const).map(kind=>{
    const bell=kind==='notifications',label=copyText(bell?'Notifications':account?'Account menu':'Log in');
    const hint=bell?(unread?copyText('Unread notifications: {v0}',{v0:unread}):undefined):account?.display_name;
    return <Pressable key={kind} testID={`${compact?'toolbar':'header'}-${kind}`} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint}
      {...(Platform.OS==='web'&&hint?{'aria-describedby':description+kind}:{})} disabled={!ready} onPress={bell&&account?onNotifications:onAccount}
      style={({pressed})=>[compact?s.iconButton:s.row,pressed&&s.pressed]}>
      <View style={s.icon}>{!bell&&picture&&failed!==picture?<Image source={{uri:picture}} onError={()=>setFailed(picture)} accessible={false} style={s.avatar}/>:<NavigationGlyph kind={kind}/>}
        {bell&&unread>0&&<Text accessible={false} style={s.badge}>{unread>99?'99+':unread}</Text>}</View>
      {!compact&&<Text style={s.text}>{label}</Text>}
      {Platform.OS==='web'&&hint&&<Text nativeID={description+kind} style={s.description}>{hint}</Text>}
    </Pressable>;
  })}</>;
}
export function ToolbarLinks({onGames,short,...actions}:Actions&{onGames:()=>void;short:boolean}){
  return <View style={s.toolbar}>
    <Pressable accessibilityRole="button" accessibilityLabel="BuildPlay" testID="toolbar-brand" onPress={onGames} style={({pressed})=>[s.brand,pressed&&s.pressed]}>
      <BrandMark/>{!short&&<Text numberOfLines={1} style={s.wordmark}>BuildPlay</Text>}
    </Pressable>
    <View style={{flex:1}}/><AccountActions {...actions} compact/>
  </View>;
}
type Destination='games'|'matches'|'chats'|'calls';
export function PortalDrawerItems({gamesLabel,matchesLabel,onGames,onMatches,onChats,onCalls,selected,...actions}:Actions&{
  gamesLabel:string;matchesLabel:string;onGames:()=>void;onMatches:()=>void;onChats:()=>void;onCalls:()=>void;selected:Destination;
}){
  const links:[Destination,string,()=>void][]=[['chats',copyText('Chats'),onChats],['calls',copyText('Calls'),onCalls],['games',gamesLabel,onGames],['matches',matchesLabel,onMatches]];
  return <View testID="drawer-items" style={{gap:5}}>{links.map(([kind,label,open])=><Pressable key={kind} testID={`header-${kind}`} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected:selected===kind}}
    {...(Platform.OS==='web'&&selected===kind?{'aria-current':'page' as const}:{})} onPress={()=>{recordDiagnosticEvent('press',{label});open();}}
    style={({pressed})=>[s.row,selected===kind&&s.selected,pressed&&s.pressed]}>
    <View style={s.icon}><NavigationGlyph kind={kind} color={selected===kind?colors.accent:colors.text}/></View>
    <Text style={[s.text,selected===kind&&{color:colors.accent}]}>{label}</Text>
  </Pressable>)}<AccountActions {...actions}/></View>;
}
const s=StyleSheet.create({
  toolbar:{flex:1,minWidth:0,height:44,alignSelf:'flex-start',flexDirection:'row',alignItems:'center'},
  brand:{height:44,flexDirection:'row',alignItems:'center',gap:5,paddingHorizontal:4,flexShrink:1},
  description:{position:'absolute',width:1,height:1,overflow:'hidden',opacity:0},
  wordmark:{color:colors.text,fontSize:17,letterSpacing:-.6,fontWeight:'800',flexShrink:1},
  iconButton:{width:40,height:44,alignItems:'center',justifyContent:'center'},
  row:{minHeight:44,paddingHorizontal:14,gap:12,borderRadius:8,flexDirection:'row',alignItems:'center'},
  icon:{width:26,height:26,alignItems:'center',justifyContent:'center'},
  avatar:{width:26,height:26,borderRadius:13},
  badge:{position:'absolute',right:-6,top:-5,paddingHorizontal:3,borderRadius:8,backgroundColor:colors.accent,color:colors.ink,fontSize:9,lineHeight:14,fontWeight:'800'},
  text:{fontSize:15,fontWeight:'600',color:colors.text},selected:{backgroundColor:'#26321c'},pressed:{backgroundColor:colors.raised},
});
