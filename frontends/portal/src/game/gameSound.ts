import {Platform} from 'react-native';
import type {MoveSound} from './moveFeedback';

export const GAME_SOUND_PREFERENCE_KEY = 'buildplay:game-sounds:v1';

type BrowserAudioContext = AudioContext & {state: AudioContextState};
type AudioContextWindow = Window & {
  AudioContext?: new () => BrowserAudioContext;
  webkitAudioContext?: new () => BrowserAudioContext;
};

let context: BrowserAudioContext | null = null;

function getContext() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  if (context) return context;
  const audioWindow = window as AudioContextWindow;
  const AudioContextConstructor = audioWindow.AudioContext || audioWindow.webkitAudioContext;
  if (!AudioContextConstructor) return null;
  try {
    context = new AudioContextConstructor();
    return context;
  } catch {
    return null;
  }
}

/** Called only from a user's button or move gesture to satisfy browser audio policies. */
export function unlockGameSounds() {
  const audio = getContext();
  if (audio?.state === 'suspended') void audio.resume().catch(() => {});
}

const soundNotes: Record<MoveSound, {notes: number[]; duration: number}> = {
  move: {notes: [510, 430], duration: 0.055},
  place: {notes: [660, 820], duration: 0.065},
  capture: {notes: [300, 185], duration: 0.09},
  hit: {notes: [240, 155, 115], duration: 0.075},
  miss: {notes: [720, 840], duration: 0.055},
  card: {notes: [760, 590], duration: 0.055},
  dice: {notes: [380, 520, 430], duration: 0.045},
};

/** Short low-volume tones; no audio files, network fetches, or third-party services. */
export function playGameMoveSound(kind: MoveSound) {
  const audio = getContext();
  if (!audio || audio.state !== 'running') return;
  const cue = soundNotes[kind];
  const start = audio.currentTime;
  cue.notes.forEach((frequency, index) => {
    const at = start + index * cue.duration * 0.72;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = kind === 'capture' || kind === 'hit' ? 'triangle' : 'sine';
    oscillator.frequency.setValueAtTime(frequency, at);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(70, frequency * (kind === 'capture' || kind === 'hit' ? 0.78 : 1.035)), at + cue.duration);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.035, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + cue.duration);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(at);
    oscillator.stop(at + cue.duration + 0.012);
  });
}
