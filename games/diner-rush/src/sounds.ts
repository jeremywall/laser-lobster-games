import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue, Loop } from './cues.ts';

export interface Sounds {
  play(cue: Cue): void;
  /** Call every frame with what's going on; each loop makes its noise every so often. */
  keep(loops: ReadonlySet<Loop>, now: number): void;
}

/** How often, in ms, each loop makes its noise. */
const EVERY: Record<Loop, number> = { chop: 260, sizzle: 420, bubble: 300, blend: 380, wash: 450, spray: 140, alarm: 600 };

export function createSounds(audio: GameAudio): Sounds {
  const { tone, noise, tune, isReady } = createSynth(audio);

  const cues: Record<Cue, () => void> = {
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.3 }),
    go: () => tune([523, 784], 0.12, 0.34),
    /** The order bell on the counter. */
    bell() {
      tone({ wave: 'sine', from: 1568, lasts: 0.9, volume: 0.22 });
      tone({ wave: 'sine', from: 2350, lasts: 0.5, volume: 0.08 });
    },
    /** A "ding" at the window, then a happy jingle. */
    served() {
      tone({ wave: 'sine', from: 1760, lasts: 0.5, volume: 0.25 });
      tune([659, 784, 988, 1319], 0.09, 0.22);
    },
    missed: () => tune([392, 330, 262], 0.16, 0.24, 'sawtooth'),
    fire: () => noise(300, 1800, 0.5, 0.3),
    out: () => noise(2400, 600, 0.6, 0.2),
    pickup: () => tone({ wave: 'triangle', from: 520, to: 780, lasts: 0.08, volume: 0.14 }),
    drop: () => tone({ wave: 'triangle', from: 600, to: 380, lasts: 0.08, volume: 0.14 }),
    great: () => tune([523, 659, 784, 1047, 784, 1047, 1319], 0.13, 0.32),
    good: () => tune([523, 659, 784, 1047], 0.15, 0.3),
    flop: () => tune([392, 370, 349, 330], 0.2, 0.26),
  };

  const loops: Record<Loop, () => void> = {
    chop: () => noise(1800, 900, 0.06, 0.3),
    sizzle: () => noise(5000, 7000, 0.45, 0.07),
    bubble() {
      tone({ from: 180 + Math.random() * 160, to: 420, lasts: 0.07, volume: 0.12 });
    },
    blend: () => tone({ wave: 'sawtooth', from: 95, to: 110, lasts: 0.4, volume: 0.06 }),
    wash: () => noise(900, 1400, 0.4, 0.12),
    spray: () => noise(3000, 3500, 0.16, 0.16),
    alarm() {
      tone({ wave: 'square', from: 2900, lasts: 0.12, volume: 0.07 });
      tone({ wave: 'square', from: 2900, at: 0.2, lasts: 0.12, volume: 0.07 });
    },
  };
  const last = new Map<Loop, number>();

  return {
    play(cue) {
      if (isReady()) cues[cue]();
    },
    keep(now, at) {
      if (!isReady()) return;
      for (const loop of now) {
        if (at - (last.get(loop) ?? -Infinity) < EVERY[loop]) continue;
        last.set(loop, at);
        loops[loop]();
      }
    },
  };
}
