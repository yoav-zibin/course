import React,{type ReactNode} from 'react';
import {Image,StyleSheet,View,type StyleProp,type ViewStyle} from 'react-native';

// Only the profile card receives a background, never the page or game table.
export function ProfileBackdrop({picture,children,style,shade=false}:{picture?:string;children:ReactNode;style?:StyleProp<ViewStyle>;shade?:boolean}){
  return <View testID="profile-backdrop" style={[{position:'relative',overflow:'hidden',borderRadius:12},style]}>
    {picture&&<Image testID="profile-backdrop-image" source={{uri:picture}} accessible={false} resizeMode="cover" style={StyleSheet.absoluteFill}/>}
    {picture&&shade&&<View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:'rgba(10,17,30,.68)'}]}/>}
    {children}
  </View>;
}
