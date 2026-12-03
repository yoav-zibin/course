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

function playNoise(
  audio: BrowserAudioContext,
  {duration, filterType, frequency, volume, attack}: {
    duration: number;
    filterType: BiquadFilterType;
    frequency: number;
    volume: number;
    attack: number;
  },
) {
  const frameCount = Math.max(1, Math.floor(audio.sampleRate * duration));
  const buffer = audio.createBuffer(1, frameCount, audio.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < frameCount; i += 1) samples[i] = Math.random() * 2 - 1;

  const source = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();
  const start = audio.currentTime;
  source.buffer = buffer;
  filter.type = filterType;
  filter.frequency.setValueAtTime(frequency, start);
  filter.Q.setValueAtTime(0.7, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(audio.destination);
  source.start(start);
  source.stop(start + duration + 0.01);
}

function playSplash(audio: BrowserAudioContext) {
  const start = audio.currentTime;
  playNoise(audio, {duration: 0.24, filterType: 'bandpass', frequency: 1250, volume: 0.045, attack: 0.012});
  // A pair of soft, falling droplets gives the filtered noise a watery finish.
  [760, 570].forEach((frequency, index) => {
    const at = start + 0.055 + index * 0.065;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(frequency, at);
    oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.72, at + 0.075);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.012, at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.08);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(at);
    oscillator.stop(at + 0.09);
  });
}

function playExplosion(audio: BrowserAudioContext) {
  const start = audio.currentTime;
  playNoise(audio, {duration: 0.34, filterType: 'lowpass', frequency: 850, volume: 0.075, attack: 0.008});
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = 'triangle';
  oscillator.frequency.setValueAtTime(125, start);
  oscillator.frequency.exponentialRampToValueAtTime(42, start + 0.29);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.055, start + 0.009);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.31);
  oscillator.connect(gain);
  gain.connect(audio.destination);
  oscillator.start(start);
  oscillator.stop(start + 0.33);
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
  if (kind === 'miss') {
    playSplash(audio);
    return;
  }
  if (kind === 'hit') {
    playExplosion(audio);
    return;
  }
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
