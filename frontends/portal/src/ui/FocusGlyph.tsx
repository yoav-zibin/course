import React from 'react';
import Svg,{Path} from 'react-native-svg';

export function FocusGlyph({focused}:{focused:boolean}){
  return <Svg width={20} height={20} viewBox="0 0 24 24" aria-hidden>
    <Path fill="none" stroke="#eef0f5" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
      d={focused?'M3 9h6V3m6 0v6h6M9 21v-6H3m12 6v-6h6':'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6'}/>
  </Svg>;
}
