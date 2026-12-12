import React, {type ReactNode} from 'react';
import {Image, StyleSheet, View, type ImageSourcePropType, type StyleProp, type ViewStyle} from 'react-native';

type FrameFit={left:number;top:number;width:number;height:number;diameter:number};
const FIT:Record<string,FrameFit>=require('../../assets/frames/fit.json');
const ART:Record<string,ImageSourcePropType>={
  bronze:require('../../assets/frames/bronze-cartoon-v2.png'),
  linen:require('../../assets/frames/linen-cartoon-v2.png'),
  rope:require('../../assets/frames/rope-cartoon-v2.png'),
  mint:require('../../assets/frames/mint-cartoon-v2.png'),
  ink:require('../../assets/frames/ink-cartoon-v2.png'),
  silver:require('../../assets/frames/silver-cartoon-v2.png'),
  blossom:require('../../assets/frames/blossom-cartoon-v2.png'),
  bamboo:require('../../assets/frames/bamboo-cartoon-v2.png'),
  tide:require('../../assets/frames/tide-cartoon-v2.png'),
  honey:require('../../assets/frames/honey-cartoon-v2.png'),
  gold:require('../../assets/frames/gold-cartoon-v2.png'),
  frost:require('../../assets/frames/frost-cartoon-v1.png'),
  flame:require('../../assets/frames/flame-cartoon-v1.png'),
  aurora:require('../../assets/frames/aurora-cartoon-v2.png'),
  storm:require('../../assets/frames/storm-cartoon-v2.png'),
  platinum:require('../../assets/frames/platinum-cartoon-v2.png'),
  orbit:require('../../assets/frames/orbit-cartoon-v1.png'),
  eclipse:require('../../assets/frames/eclipse-cartoon-v2.png'),
  phoenix:require('../../assets/frames/phoenix-cartoon-v2.png'),
  dragon:require('../../assets/frames/dragon-cartoon-v2-clean.png'),
};

// Artwork is static PNG. Its measured opening is aligned to one circular avatar
// size across the collection; only the border art receives aspect correction.
export function CosmeticFrame({id,size,style,children,shopPreview=false}:{id?:string;size:number;shopPreview?:boolean;style?:StyleProp<ViewStyle>;children?:ReactNode}){
  const kind=id?.replace('frame-','')||'';
  const source=ART[kind],fit=FIT[kind];
  const framed=Boolean(source&&fit);
  // Slight overlap beneath the rim prevents a dark seam at fractional sizes.
  const diameter=framed?fit.diameter+.014:1;
  const pictureSize=size*diameter;
  // Clip only metal shop previews at the outer rim. The avatar and frame keep
  // the same registration used for an equipped frame.
  const clipMetal = shopPreview && ['bronze','silver','gold'].includes(kind);
  const inset = clipMetal ? size * 0.145 : 0;
  const artSize = size - 2*inset;
  return <View testID={id?`cosmetic-frame-${id}`:undefined} style={[{width:size,height:size,flexShrink:0},style]}>
    <View testID="cosmetic-avatar-circle" style={[s.picture,{left:(size-pictureSize)/2,top:(size-pictureSize)/2,width:pictureSize,height:pictureSize,borderRadius:pictureSize/2}]}>
      <View style={{width:'100%',height:'100%',transform:framed?[{scale:1.19}]:[]}}>{children}</View>
    </View>
    {framed&&<View pointerEvents="none" style={[StyleSheet.absoluteFill,clipMetal&&{
      top:inset,left:inset,right:inset,bottom:inset,borderRadius:artSize/2,overflow:'hidden'
    }]}><Image testID={`cosmetic-frame-art-${kind}`} source={source} pointerEvents="none" accessible={false} resizeMode="stretch"
      style={{position:'absolute',left:size*fit.left-inset,top:size*fit.top-inset,width:size*fit.width,height:size*fit.height}}/></View>}
  </View>;
}
const s=StyleSheet.create({picture:{position:'absolute',overflow:'hidden',backgroundColor:'#f8f3e7'}});
