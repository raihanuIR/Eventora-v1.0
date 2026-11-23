import { Platform } from 'react-native';
import { getItem, setItem } from './storage';

export type ScanKind = 'VALID' | 'ALREADY_USED' | 'WRONG_EVENT' | 'INVALID' | 'PENDING';

const MUTE_KEY = 'scan_muted';
let muted = false;
let loaded = false;

export async function loadMuted(): Promise<boolean> {
  if (!loaded) { muted = (await getItem(MUTE_KEY)) === '1'; loaded = true; }
  return muted;
}

export async function setMuted(value: boolean) {
  muted = value; loaded = true;
  await setItem(MUTE_KEY, value ? '1' : '0');
}

let ctx: any = null;

/** Short beeps on the web and desktop apps: one rising tone = in, two flat tones = already used, one low buzz = refused. */
function beep(kind: ScanKind) {
  try {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    ctx = ctx ?? new AC();
    if (ctx.state === 'suspended') ctx.resume?.();
    const tone = (freq: number, start: number, dur: number, type: OscillatorType = 'sine') => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + start);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + start + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(ctx.currentTime + start); o.stop(ctx.currentTime + start + dur + 0.02);
    };
    if (kind === 'VALID') { tone(660, 0, 0.1); tone(990, 0.11, 0.16); }
    else if (kind === 'ALREADY_USED') { tone(440, 0, 0.14); tone(440, 0.22, 0.14); }
    else if (kind === 'PENDING') { tone(520, 0, 0.12); }
    else tone(180, 0, 0.45, 'sawtooth');
  } catch { /* no audio available */ }
}

/** The phone app has no audio library built in, so it uses distinct vibration patterns instead of tones. */
async function buzz(kind: ScanKind) {
  try {
    const H = require('expo-haptics');
    if (kind === 'VALID') await H.notificationAsync(H.NotificationFeedbackType.Success);
    else if (kind === 'ALREADY_USED') await H.notificationAsync(H.NotificationFeedbackType.Warning);
    else if (kind === 'PENDING') await H.impactAsync(H.ImpactFeedbackStyle.Light);
    else { await H.notificationAsync(H.NotificationFeedbackType.Error); await H.impactAsync(H.ImpactFeedbackStyle.Heavy); }
  } catch { /* module missing in an older build, or no vibration motor */ }
}

/** Plays the cue for a scan result unless the gate is muted. */
export async function signal(kind: ScanKind) {
  if (await loadMuted()) return;
  if (Platform.OS === 'web') beep(kind); else void buzz(kind);
}
