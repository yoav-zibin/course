import {createVideoPlayer} from 'expo-video';

export function prepareAlertSounds() { return () => {}; }

export function playAlertSound(kind:'message'|'ring') {
  const player=createVideoPlayer(kind==='ring'?require('../../assets/ring.wav'):require('../../assets/message.wav'));
  player.loop=kind==='ring';
  player.audioMixingMode='mixWithOthers';
  player.play();
  return () => player.release();
}
