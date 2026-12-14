import type { GameAudio } from '@lobster/game-sdk';

/** One sound output shared by every game, so a single mute button works for all of them. */

const MUTED_KEY = 'laser-lobster-muted';
const VOLUME = 0.6;

let muted = false;
try {
  muted = localStorage.getItem(MUTED_KEY) === 'yes';
} catch { /* Storage is blocked; the choice just won't be remembered. */ }

let shared: { context: AudioContext; output: GainNode } | null = null;

export function getAudio(): GameAudio {
  if (shared) return shared;
  const context = new AudioContext();
  const output = new GainNode(context, { gain: muted ? 0 : VOLUME });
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

export const isMuted = () => muted;

export function setMuted(next: boolean) {
  muted = next;
  if (shared) shared.output.gain.setTargetAtTime(next ? 0 : VOLUME, shared.context.currentTime, 0.01);
  try {
    localStorage.setItem(MUTED_KEY, next ? 'yes' : 'no');
  } catch { /* As above. */ }
}
