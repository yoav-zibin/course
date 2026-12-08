import React,{type ReactNode,useId,useState} from 'react';
import {Image,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import Svg,{Circle,Path} from 'react-native-svg';
import type {Account} from '../core/types';
import {recordDiagnosticEvent} from '../core/diagnostics';
import {copyText,getDirection,playerText} from '../platform/i18n';
import {colors} from './components';

function HeaderGlyph({kind}:{kind:'bell'|'account'}){
  return <Svg width={21} height={21} viewBox="0 0 24 24" fill="none" stroke={colors.text} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {kind==='bell'?<Path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>:<><Circle cx={12} cy={8} r={4}/><Path d="M4 21v-2a8 8 0 0 1 16 0v2"/></>}
  </Svg>;
}

function HeaderButton({label,hint,disabled,onPress,children,testID,narrow}:{label:string;hint?:string;disabled?:boolean;onPress:()=>void;children:ReactNode;testID:string;narrow:boolean}){
  const description=useId();
  label=playerText(label);hint=hint===undefined?undefined:playerText(hint);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} {...(Platform.OS==='web'&&hint?{'aria-describedby':description}:{})} accessibilityState={{disabled:Boolean(disabled)}} disabled={disabled} testID={testID}
    onPress={()=>{recordDiagnosticEvent('press',{label});onPress();}}
    style={({pressed,focused}:any)=>[s.button,narrow&&{width:34},disabled&&{opacity:.5},pressed&&{opacity:.8},focused&&{outlineColor:colors.blue,outlineStyle:'solid',outlineWidth:2}]}>{children}{Platform.OS==='web'&&hint&&<Text nativeID={description} style={s.description}>{hint}</Text>}</Pressable>;
}

function Avatar({uri}:{uri?:string}){
  const [failed,setFailed]=useState<string>();
  return uri&&failed!==uri?<Image source={{uri}} onError={()=>setFailed(uri)} accessible={false} style={s.avatar}/>:<HeaderGlyph kind="account"/>;
}

function amount(value:number,locale:string,compact=false){
  try{return new Intl.NumberFormat(locale,compact?{notation:'compact',maximumFractionDigits:1}:{}).format(value);}
  catch{return String(value);}
}

type NavigationProps={
  gamesLabel:string;matchesLabel:string;onGames:()=>void;onMatches:()=>void;onChats?:()=>void;selected?:'games'|'matches'|'chats';narrow?:boolean;gamesOnly?:boolean;
};

export function PortalNavigation({gamesLabel,matchesLabel,onGames,onMatches,onChats,selected,narrow=false,gamesOnly=false}:NavigationProps){
  return <View style={[s.navigation,narrow&&{gap:3}]}>{[
      ...(onChats?[{key:'chats',label:copyText('Chats'),onPress:onChats}]:[]),{key:'games',label:gamesLabel,onPress:onGames},{key:'matches',label:matchesLabel,onPress:onMatches},
    ].filter(link=>!gamesOnly||link.key==='games').map(link=><Pressable key={link.key} testID={`header-${link.key}`} accessibilityRole="button" accessibilityLabel={link.label} accessibilityState={{selected:selected===link.key}} {...(Platform.OS==='web'&&selected===link.key?{'aria-current':'page' as const}:{})}
      onPress={()=>{recordDiagnosticEvent('press',{label:link.label});link.onPress();}}
      style={({pressed,focused}:any)=>[s.navButton,link.key==='games'&&s.homeButton,narrow&&s.smallNavButton,selected===link.key&&s.selected,pressed&&{opacity:.8},focused&&{outlineColor:colors.blue,outlineStyle:'solid',outlineWidth:2}]}>
      <Text numberOfLines={1} style={[s.navText,narrow&&s.smallNavText,selected===link.key&&{color:colors.accent}]}>{link.label}</Text>
      {link.key==='games'&&<Image testID="header-games-logo" source={require('../../assets/icon.png')} style={s.homeLogo} accessible={false} aria-hidden/>}
    </Pressable>)}</View>;
}

export function PortalHeader({width,locale,baseUrl,account,balance,unread,ready,gamesLabel,matchesLabel,selected,onGames,onMatches,onChats,onAccount,onNotifications,insideDialog=false,gameDetails=false}:{
  width:number;locale:string;baseUrl:string;account:Account|null;balance:number;unread:number;ready:boolean;gamesLabel:string;matchesLabel:string;selected:'games'|'matches'|'chats';
  onGames:()=>void;onMatches:()=>void;onChats?:()=>void;onAccount:()=>void;onNotifications:()=>void;insideDialog?:boolean;gameDetails?:boolean;
}){
  const narrow=width<380,compact=width<600&&Math.abs(balance)>=1000,exactBalance=amount(balance,locale);
  // Short K/M/B/T units keep balances readable in locales whose compact
  // notation uses whole words. The accessible value remains exact/localized.
  const visibleBalance=amount(balance,compact?'en':locale,compact);
  let avatar:string|undefined;
  try{if(account?.picture_url)avatar=new URL(account.picture_url,baseUrl).href;}catch{/* A malformed or unavailable picture uses the profile icon. */}
  return <View testID="portal-header" style={[s.header,narrow&&s.narrow,insideDialog&&{paddingLeft:0,paddingRight:0,flexWrap:'wrap'}]}>
    {gameDetails&&<HeaderButton narrow={narrow} label={copyText('Back to games')} testID="header-back-to-games" onPress={onGames}>
      <Text accessible={false} style={s.backGlyph}>{getDirection()==='rtl'?'›':'‹'}</Text>
    </HeaderButton>}
    <PortalNavigation {...{gamesLabel,matchesLabel,onGames,onMatches,onChats,selected,narrow}}/>
    <View style={s.spacer}/>
    {account&&<Text testID="header-token-balance" accessibilityLabel={`${exactBalance} ${copyText('tokens')}`} numberOfLines={1} style={[s.balance,narrow&&s.smallBalance]}>{visibleBalance} ✦</Text>}
    {account&&<HeaderButton narrow={narrow} label={copyText('Notifications')} hint={unread>0?copyText('Unread notifications: {v0}',{v0:amount(unread,locale)}):undefined} testID="header-notifications" onPress={onNotifications}>
      <HeaderGlyph kind="bell"/>
      {unread>0&&<View pointerEvents="none" style={s.badge} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Text style={s.badgeText}>{unread>99?'99+':amount(unread,locale)}</Text></View>}
    </HeaderButton>}
    <HeaderButton narrow={narrow} label={account?copyText('Account menu'):copyText('Log in')} hint={account?.display_name} disabled={!ready} testID="header-account" onPress={onAccount}><Avatar uri={avatar}/></HeaderButton>
  </View>;
}

const s=StyleSheet.create({
  backGlyph:{fontSize:24,color:colors.text,lineHeight:28},
  header:{minHeight:64,paddingLeft:50,paddingRight:12,paddingVertical:10,borderBottomWidth:1,borderColor:colors.border,backgroundColor:colors.surface,flexDirection:'row',alignItems:'center',gap:4,flexWrap:'nowrap'},
  narrow:{gap:3,paddingRight:8},
  navigation:{flexDirection:'row',alignItems:'center',gap:4,flexShrink:1,minWidth:0},navButton:{minHeight:40,paddingHorizontal:8,borderWidth:1,borderColor:colors.border,borderRadius:8,alignItems:'center',justifyContent:'center',flexShrink:1,minWidth:0},smallNavButton:{paddingHorizontal:4},
  homeButton:{flexDirection:'row-reverse',gap:4},
  homeLogo:{width:16,height:16,borderRadius:4,flexShrink:0},
  navText:{fontSize:14,fontWeight:'700',color:colors.text},smallNavText:{fontSize:12},selected:{borderColor:colors.accent,backgroundColor:'#26321c'},
  spacer:{flex:1,minWidth:0},balance:{color:colors.accent,fontSize:13,flexShrink:1,direction:'ltr'},smallBalance:{fontSize:11,maxWidth:38},
  button:{width:40,height:40,flexShrink:0,borderRadius:8,borderWidth:1,borderColor:colors.border,backgroundColor:colors.surface,alignItems:'center',justifyContent:'center'},
  avatar:{width:30,height:30,borderRadius:15},badge:{position:'absolute',right:-3,top:-4,minWidth:15,height:15,borderRadius:8,paddingHorizontal:3,alignItems:'center',justifyContent:'center',backgroundColor:colors.accent},badgeText:{fontSize:9,lineHeight:13,fontWeight:'800',color:colors.ink},
  description:{position:'absolute',width:1,height:1,overflow:'hidden',opacity:0},
});
