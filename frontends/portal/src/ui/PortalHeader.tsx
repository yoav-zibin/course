import React,{type ReactNode,useId,useState} from 'react';
import {Image,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import Svg,{Circle,Path} from 'react-native-svg';
import type {Account} from '../core/types';
import {recordDiagnosticEvent} from '../core/diagnostics';
import {copyText,playerText} from '../platform/i18n';
import {colors} from './components';

function HeaderGlyph({kind}:{kind:'bell'|'account'}){
  return <Svg width={21} height={21} viewBox="0 0 24 24" fill="none" stroke={colors.text} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {kind==='bell'?<Path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>:<><Circle cx={12} cy={8} r={4}/><Path d="M4 21v-2a8 8 0 0 1 16 0v2"/></>}
  </Svg>;
}

function HeaderButton({label,hint,disabled,onPress,children,testID}:{label:string;hint?:string;disabled?:boolean;onPress:()=>void;children:ReactNode;testID:string}){
  const description=useId();
  label=playerText(label);hint=hint===undefined?undefined:playerText(hint);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} {...(Platform.OS==='web'&&hint?{'aria-describedby':description}:{})} accessibilityState={{disabled:Boolean(disabled)}} disabled={disabled} testID={testID}
    onPress={()=>{recordDiagnosticEvent('press',{label});onPress();}}
    style={({pressed,focused}:any)=>[s.button,disabled&&{opacity:.5},pressed&&{opacity:.8},focused&&{outlineColor:colors.blue,outlineStyle:'solid',outlineWidth:2}]}>{children}<Text style={s.navText}>{label}</Text>{Platform.OS==='web'&&hint&&<Text nativeID={description} style={s.description}>{hint}</Text>}</Pressable>;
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
  gamesLabel:string;matchesLabel:string;onGames:()=>void;onMatches:()=>void;onChats?:()=>void;selected?:'games'|'matches'|'chats';
};

function PortalNavigation({gamesLabel,matchesLabel,onGames,onMatches,onChats,selected}:NavigationProps){
  return <View style={s.navigation}>{[
      ...(onChats?[{key:'chats',label:copyText('Chats'),onPress:onChats}]:[]),{key:'games',label:gamesLabel,onPress:onGames},{key:'matches',label:matchesLabel,onPress:onMatches},
    ].map(link=><Pressable key={link.key} testID={`header-${link.key}`} accessibilityRole="button" accessibilityLabel={link.label} accessibilityState={{selected:selected===link.key}} {...(Platform.OS==='web'&&selected===link.key?{'aria-current':'page' as const}:{})}
      onPress={()=>{recordDiagnosticEvent('press',{label:link.label});link.onPress();}}
      style={({pressed,focused}:any)=>[s.navButton,link.key==='games'&&s.homeButton,selected===link.key&&s.selected,pressed&&{opacity:.8},focused&&{outlineColor:colors.blue,outlineStyle:'solid',outlineWidth:2}]}>
      <Text numberOfLines={1} style={[s.navText,selected===link.key&&{color:colors.accent}]}>{link.label}</Text>
      {link.key==='games'&&<Image testID="header-games-logo" source={require('../../assets/icon.png')} style={s.homeLogo} accessible={false} aria-hidden/>}
    </Pressable>)}</View>;
}

export function PortalDrawerItems({width,locale,baseUrl,account,balance,unread,ready,gamesLabel,matchesLabel,selected,onGames,onMatches,onChats,onAccount,onNotifications}:{
  width:number;locale:string;baseUrl:string;account:Account|null;balance:number;unread:number;ready:boolean;gamesLabel:string;matchesLabel:string;selected:'games'|'matches'|'chats';
  onGames:()=>void;onMatches:()=>void;onChats?:()=>void;onAccount:()=>void;onNotifications:()=>void;
}){
  const compact=width<600&&Math.abs(balance)>=1000,exactBalance=amount(balance,locale);
  // Short K/M/B/T units keep balances readable in locales whose compact
  // notation uses whole words. The accessible value remains exact/localized.
  const visibleBalance=amount(balance,compact?'en':locale,compact);
  let avatar:string|undefined;
  try{if(account?.picture_url)avatar=new URL(account.picture_url,baseUrl).href;}catch{/* A malformed or unavailable picture uses the profile icon. */}
  return <View testID="drawer-items" style={s.items}>
    <PortalNavigation {...{gamesLabel,matchesLabel,onGames,onMatches,onChats,selected}}/>
    {account&&<Text testID="header-token-balance" accessibilityLabel={`${exactBalance} ${copyText('tokens')}`} numberOfLines={1} style={s.balance}>{visibleBalance} ✦</Text>}
    {account&&<HeaderButton label={copyText('Notifications')} hint={unread>0?copyText('Unread notifications: {v0}',{v0:amount(unread,locale)}):undefined} testID="header-notifications" onPress={onNotifications}>
      <HeaderGlyph kind="bell"/>
      {unread>0&&<View pointerEvents="none" style={s.badge} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Text style={s.badgeText}>{unread>99?'99+':amount(unread,locale)}</Text></View>}
    </HeaderButton>}
    <HeaderButton label={account?copyText('Account menu'):copyText('Log in')} hint={account?.display_name} disabled={!ready} testID="header-account" onPress={onAccount}><Avatar uri={avatar}/></HeaderButton>
  </View>;
}

const s=StyleSheet.create({
  items:{gap:8},
  navigation:{gap:6},
  navButton:{minHeight:44,paddingHorizontal:14,borderRadius:8,alignItems:'flex-start',justifyContent:'center'},
  homeButton:{flexDirection:'row-reverse',alignItems:'center',justifyContent:'flex-end',gap:8},
  homeLogo:{width:18,height:18,borderRadius:4},
  navText:{fontSize:15,fontWeight:'600',color:colors.text},
  selected:{backgroundColor:'#26321c'},
  balance:{color:colors.accent,fontSize:14,marginHorizontal:14,direction:'ltr'},
  button:{minHeight:44,paddingHorizontal:14,gap:10,borderRadius:8,flexDirection:'row',alignItems:'center'},
  avatar:{width:30,height:30,borderRadius:15},badge:{position:'absolute',right:-3,top:-4,minWidth:15,height:15,borderRadius:8,paddingHorizontal:3,alignItems:'center',justifyContent:'center',backgroundColor:colors.accent},badgeText:{fontSize:9,lineHeight:13,fontWeight:'800',color:colors.ink},
  description:{position:'absolute',width:1,height:1,overflow:'hidden',opacity:0},
});
