import React, {type ReactNode} from 'react';
import {StyleSheet, View, type StyleProp, type ViewStyle} from 'react-native';

const FRAMES: Partial<Record<string, {rim: string; inner: string; shine: string; gems: number}>> = {
  'frame-bronze': {rim: '#cd7f32', inner: '#74421e', shine: '#ffd19a', gems: 1},
  'frame-silver': {rim: '#bac9dc', inner: '#566983', shine: '#f3f8ff', gems: 2},
  'frame-gold': {rim: '#eab037', inner: '#8a501d', shine: '#fff29a', gems: 3},
};

export function CosmeticFrame({id, size, style, children}: {
  id?: string;
  size: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const frame = id ? FRAMES[id] : undefined;
  const rim = frame ? Math.max(2, Math.round(size / 22)) : 0;
  const gem = Math.max(3, Math.round(size / 14));
  return <View style={[s.outer, {
    width: size, height: size, borderRadius: size / 2, borderWidth: rim,
    borderColor: frame?.rim,
  }, style]}>
    <View style={[s.inner, {
      borderRadius: size / 2, borderWidth: frame ? 1 : 0, borderColor: frame?.inner,
    }]}>{children}</View>
    {frame && <View pointerEvents="none" accessible={false} style={[s.gems, {top: -rim / 2, gap: gem / 2}]}>
      {Array.from({length: frame.gems}, (_, i) => <View key={i} style={[s.gem, {
        width: gem, height: gem, backgroundColor: frame.shine, borderColor: frame.inner,
      }]}/>)}
    </View>}
  </View>;
}

const s = StyleSheet.create({
  outer: {backgroundColor: '#26321c'},
  inner: {flex: 1, overflow: 'hidden'},
  gems: {position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center'},
  gem: {transform: [{rotate: '45deg'}], borderWidth: StyleSheet.hairlineWidth},
});
