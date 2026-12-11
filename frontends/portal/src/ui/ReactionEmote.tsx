// Character emotes for in-match reactions: the site's puppy character in
// six expressions, drawn as flat SVG in the style of the site's avatar art
// (cream circle, white face, brown ears and eye patch, teal collar). One
// character with many faces, the way Clash Royale does emotes — not plain
// emoji. The server only carries the emote id; this component draws it.
import React from 'react';
import Svg, {Circle, Ellipse, Path, Rect} from 'react-native-svg';
import type {ReactionEmoteId} from '../core/reactions';

const INK = '#4a3527';
const BROWN = '#8a5a2e';
const CREAM = '#f7f0dd';
const FACE = '#fffdf7';
const TEAL = '#3aa7a3';
const PINK = '#f472b6';
const GOLD = '#f2c14e';
const SKY = '#7ec8e3';
const MOUTH = '#8a3b2e';
const TONGUE = '#f28b9a';
const SHADE = '#2b2b2b';

// The classic heart, drawn in a 100-box and scaled to eye size.
const HEART = 'M50 88 C20 60 10 45 10 30 C10 18 20 10 30 10 C38 10 46 15 50 22 '
  + 'C54 15 62 10 70 10 C80 10 90 18 90 30 C90 45 80 60 50 88 Z';

// Closed happy eyes: two little smiling curves, as on the site's avatars.
const happyEyes = <>
  <Path d="M32 50 Q38 56 44 50" stroke={INK} strokeWidth={2.5} strokeLinecap="round" fill="none" />
  <Path d="M56 50 Q62 56 68 50" stroke={INK} strokeWidth={2.5} strokeLinecap="round" fill="none" />
</>;
const smile = <Path d="M42 68 Q50 74 58 68" stroke={INK} strokeWidth={2.5} strokeLinecap="round" fill="none" />;

function EmoteFace({emote}: {emote: ReactionEmoteId}) {
  switch (emote) {
    case 'laugh':
      // Laughing so hard it cries: happy eyes, big open mouth, joy tears.
      return <>
        {happyEyes}
        <Ellipse cx={50} cy={72} rx={9} ry={6} fill={MOUTH} />
        <Ellipse cx={50} cy={74.5} rx={5} ry={3} fill={TONGUE} />
        <Path d="M27 54 C24.5 58 24.5 60.5 27 61.5 C29.5 60.5 29.5 58 27 54 Z" fill={SKY} />
        <Path d="M73 54 C70.5 58 70.5 60.5 73 61.5 C75.5 60.5 75.5 58 73 54 Z" fill={SKY} />
      </>;
    case 'cheer':
      // Party hat, open smile, confetti.
      return <>
        <Path d="M40 32 L50 6 L60 32 Z" fill={PINK} />
        <Path d="M46.5 16 L53.5 16" stroke={GOLD} strokeWidth={3} />
        <Path d="M43 24 L57 24" stroke={TEAL} strokeWidth={3} />
        <Circle cx={50} cy={6} r={3.5} fill={GOLD} />
        {happyEyes}
        <Ellipse cx={50} cy={71} rx={8} ry={5.5} fill={MOUTH} />
        <Ellipse cx={50} cy={73.5} rx={4.5} ry={2.5} fill={TONGUE} />
        <Circle cx={16} cy={46} r={2} fill={PINK} />
        <Circle cx={85} cy={42} r={2} fill={GOLD} />
        <Rect x={81} y={59} width={4} height={4} fill={TEAL} transform="rotate(20 83 61)" />
        <Circle cx={15} cy={66} r={2} fill={SKY} />
      </>;
    case 'wow':
      // Wide eyes, raised brows, little "o" mouth.
      return <>
        <Path d="M32 40 Q38 37 44 40" stroke={INK} strokeWidth={2} strokeLinecap="round" fill="none" />
        <Path d="M56 40 Q62 37 68 40" stroke={INK} strokeWidth={2} strokeLinecap="round" fill="none" />
        <Circle cx={38} cy={50} r={6.5} fill="#ffffff" stroke={INK} strokeWidth={1.5} />
        <Circle cx={38} cy={51} r={3} fill={INK} />
        <Circle cx={62} cy={50} r={6.5} fill="#ffffff" stroke={INK} strokeWidth={1.5} />
        <Circle cx={62} cy={51} r={3} fill={INK} />
        <Ellipse cx={50} cy={72} rx={4.5} ry={6} fill={MOUTH} />
      </>;
    case 'love':
      // Heart eyes and a smile.
      return <>
        <Path d={HEART} fill={PINK} transform="translate(31 42) scale(0.14)" />
        <Path d={HEART} fill={PINK} transform="translate(56 42) scale(0.14)" />
        {smile}
      </>;
    case 'cool':
      // Sunglasses and a smirk: nice move.
      return <>
        <Rect x={29} y={44} width={17} height={11} rx={4} fill={SHADE} />
        <Rect x={54} y={44} width={17} height={11} rx={4} fill={SHADE} />
        <Path d="M46 48 L54 48" stroke={SHADE} strokeWidth={2.5} />
        <Path d="M29 48 L24 46 M71 48 L76 46" stroke={SHADE} strokeWidth={2} strokeLinecap="round" />
        <Path d="M33 47 L39 47 M58 47 L64 47" stroke="#ffffff" strokeWidth={1.5} strokeLinecap="round" opacity={0.7} />
        <Path d="M43 70 Q51 75 59 69" stroke={INK} strokeWidth={2.5} strokeLinecap="round" fill="none" />
      </>;
    case 'gg':
      // The site's classic happy face: good game. (A waving paw was tried
      // here, but at picker size it read as a smudge, so the face stands
      // on its own — closed smile, where Laugh has the open mouth and
      // tears.)
      return <>
        {happyEyes}
        {smile}
      </>;
  }
}

export function ReactionEmote({emote, size = 40}: {emote: ReactionEmoteId; size?: number}) {
  return <Svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
    <Circle cx={50} cy={50} r={48} fill={CREAM} />
    <Ellipse cx={20} cy={32} rx={9} ry={15} fill={BROWN} transform="rotate(-28 20 32)" />
    <Ellipse cx={80} cy={32} rx={9} ry={15} fill={BROWN} transform="rotate(28 80 32)" />
    <Ellipse cx={50} cy={57} rx={30} ry={28} fill={FACE} />
    <Ellipse cx={65} cy={49} rx={10} ry={12} fill={BROWN} />
    <Path d="M24 82 Q50 92 76 82 L76 88 Q50 97 24 88 Z" fill={TEAL} />
    <Circle cx={50} cy={92} r={3} fill={GOLD} />
    <EmoteFace emote={emote} />
    <Ellipse cx={50} cy={66} rx={5} ry={3.5} fill={INK} />
  </Svg>;
}
