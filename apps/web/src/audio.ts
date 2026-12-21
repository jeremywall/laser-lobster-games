import type { GameAudio } from '@lobster/game-sdk';

/** One sound output shared by every game, so a single mute button works for all of them. */

const MUTED_KEY = 'laser-lobster-muted';
const VOLUME = 0.6;
/** While someone else talks in voice chat, game sounds play at this share of their volume. */
export const DUCK = 0.6;
/** How quickly (seconds, as a time constant) sounds duck when talking starts, and come back after. */
export const DUCK_DOWN_S = 0.08;
export const DUCK_UP_S = 0.35;

let muted = false;
let ducked = false;
try {
  muted = localStorage.getItem(MUTED_KEY) === 'yes';
} catch { /* Storage is blocked; the choice just won't be remembered. */ }

let shared: { context: AudioContext; output: GainNode } | null = null;

export function getAudio(): GameAudio {
  if (shared) return shared;
  const context = new AudioContext();
  const output = new GainNode(context, { gain: outputGain(muted, ducked) });
  // Evens things out when lots of sounds land at once.
  const limiter = new DynamicsCompressorNode(context, { threshold: -12, ratio: 12, attack: 0.002 });
  output.connect(limiter).connect(context.destination);
  // Browsers keep sound off until someone clicks, taps, or presses a key.
  const wake = () => { if (context.state !== 'running') void context.resume(); };
  for (const event of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(event, wake);
  wake();
  shared = { context, output };
  return shared;
}

/** The game sounds' volume: off when muted, and lower while someone talks in voice chat. */
export function outputGain(isMuted: boolean, isDucked: boolean): number {
  if (isMuted) return 0;
  return isDucked ? VOLUME * DUCK : VOLUME;
}

export const isMuted = () => muted;

/** Voice chat calls this as people start and stop talking (see voice.ts). */
export function setDucked(next: boolean) {
  if (next === ducked) return;
  ducked = next;
  if (shared) {
    shared.output.gain.setTargetAtTime(outputGain(muted, ducked), shared.context.currentTime, next ? DUCK_DOWN_S : DUCK_UP_S);
  }
}

export function setMuted(next: boolean) {
  muted = next;
  if (shared) shared.output.gain.setTargetAtTime(outputGain(muted, ducked), shared.context.currentTime, 0.01);
  try {
    localStorage.setItem(MUTED_KEY, next ? 'yes' : 'no');
  } catch { /* As above. */ }
}
