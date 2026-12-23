import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';

export function createSounds(audio: GameAudio) {
  const { tone, noise, tune, isReady } = createSynth(audio);
  const last = new Map<string, number>();

  const thud = (volume: number, from = 170) => {
    tone({ from, to: 48, lasts: 0.2, volume });
    noise(700, 160, 0.14, volume * 0.8);
  };
  /** Blocks tumbling: a few woody knocks at random, close together. */
  const crumble = (knocks: number, volume: number) => {
    noise(900, 220, 0.4, volume);
    for (let i = 0; i < knocks; i++) tone({ wave: 'triangle', from: 260 + Math.random() * 420, to: 120, at: i * 0.045 + Math.random() * 0.03, lasts: 0.07, volume: volume * 0.7 });
  };
  /** One slipper on one stair. */
  const footstep = (at: number, volume: number) => {
    tone({ from: 105, to: 52, at, lasts: 0.17, volume });
    tone({ wave: 'triangle', from: 240, to: 130, at: at + 0.02, lasts: 0.06, volume: volume * 0.3 });
  };
  const creak = (at: number, up: boolean) => {
    for (let i = 0; i < 7; i++) tone({ wave: 'sawtooth', from: (up ? 210 : 330) + (up ? 1 : -1) * i * 17 + Math.random() * 14, at: at + i * 0.055, lasts: 0.06, volume: 0.06 });
  };
  /** A tiny roar: more of a squeak. */
  const roar = (at = 0) => {
    tone({ wave: 'sawtooth', from: 420, to: 700, at, lasts: 0.14, volume: 0.13 });
    tone({ wave: 'sawtooth', from: 700, to: 260, at: at + 0.12, lasts: 0.38, volume: 0.15 });
    tone({ wave: 'square', from: 1040, to: 400, at: at + 0.12, lasts: 0.34, volume: 0.04 });
  };

  const sounds: Record<Cue | 'tick' | 'hop', () => void> = {
    tick: () => tone({ wave: 'triangle', from: 660, lasts: 0.09, volume: 0.25 }),
    go() {
      tone({ wave: 'triangle', from: 990, lasts: 0.35, volume: 0.3 });
      roar(0.12);
    },
    hop: () => tone({ from: 240, to: 520, lasts: 0.13, volume: 0.18 }),
    smash: () => thud(0.4),
    smashFar: () => thud(0.12, 140),
    crack() {
      noise(2600, 900, 0.09, 0.22);
      tone({ wave: 'triangle', from: 520, to: 190, lasts: 0.08, volume: 0.16 });
    },
    pop: () => crumble(6, 0.3),
    // It groans over, and then hits the table.
    topple() {
      for (let i = 0; i < 9; i++) tone({ wave: 'sawtooth', from: 190 - i * 11 + Math.random() * 10, at: i * 0.1, lasts: 0.11, volume: 0.09 });
      tone({ from: 900, to: 180, at: 0.25, lasts: 0.85, volume: 0.1 });
      roar(0.1);
    },
    land() {
      thud(0.6, 120);
      crumble(10, 0.4);
    },
    knock: () => tone({ wave: 'triangle', from: 480, to: 180, lasts: 0.18, volume: 0.2 }),
    knocked() {
      thud(0.35, 260);
      tone({ from: 620, to: 210, lasts: 0.4, volume: 0.22 });
    },
    points: () => tune([784, 1047], 0.07, 0.18),
    // Down the stairs, each step a bit closer, and then the door handle.
    steps() {
      for (let i = 0; i < 5; i++) footstep(i * 0.36, 0.3 + i * 0.07);
      creak(1.55, true);
    },
    // “Huh.”
    open() {
      noise(500, 1400, 0.2, 0.2);
      tune([392, 294], 0.12, 0.28, 'square');
      tone({ wave: 'sawtooth', from: 118, to: 128, at: 0.7, lasts: 0.12, volume: 0.2 });
      tone({ wave: 'sawtooth', from: 132, to: 88, at: 0.8, lasts: 0.36, volume: 0.24 });
      tone({ from: 560, to: 420, at: 0.72, lasts: 0.4, volume: 0.12 });
    },
    pause() {
      for (let i = 0; i < 4; i++) footstep(0.55 + i * 0.32, 0.32 - i * 0.07);
    },
    clear() {
      creak(0, false);
      thud(0.25, 130);
      tune([523, 659, 784], 0.08, 0.2);
      for (let i = 0; i < 3; i++) footstep(0.35 + i * 0.32, 0.22 - i * 0.06);
    },
    box() {
      tone({ from: 700, to: 170, lasts: 0.35, volume: 0.25 });
      thud(0.5, 200);
      tone({ wave: 'square', from: 150, to: 90, at: 0.36, lasts: 0.14, volume: 0.2 });
    },
    boxFar: () => tone({ wave: 'square', from: 150, to: 90, lasts: 0.14, volume: 0.12 }),
    fall: () => tone({ from: 1100, to: 170, lasts: 0.8, volume: 0.2 }),
    climb: () => tune([440, 660], 0.08, 0.2),
    finish: () => tune([784, 659, 523], 0.13, 0.25),
    win() {
      tune([523, 659, 784, 1047, 784, 1047], 0.13, 0.3);
      roar(1);
    },
  };

  return {
    /** Sounds too close to the last of the same kind blur into one, so with half the town coming down there aren't too many. */
    play(cue: Cue | 'tick' | 'hop') {
      if (!isReady()) return;
      const now = performance.now();
      if (now - (last.get(cue) ?? -Infinity) < 60) return;
      last.set(cue, now);
      sounds[cue]();
    },
  };
}
