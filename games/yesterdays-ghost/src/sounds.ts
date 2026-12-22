import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';

export function createSounds(audio: GameAudio) {
  const { tone, noise, tune, isReady } = createSynth(audio);

  /** One slow dong of a big old clock. */
  function dong(at: number) {
    tone({ wave: 'sine', from: 196, at, lasts: 1.5, volume: 0.36 });
    tone({ wave: 'triangle', from: 392, at, lasts: 0.9, volume: 0.14 });
    tone({ wave: 'sine', from: 541, at, lasts: 0.6, volume: 0.1 });
  }
  /** The end-of-game tunes wait for the clock to finish. */
  const after = (notes: number[], gap: number, volume: number) => notes.forEach((from, i) =>
    tone({ wave: 'triangle', from, at: 1.7 + i * gap, lasts: i === notes.length - 1 ? gap * 4 : gap * 1.6, volume }));

  const sounds: Record<Cue, () => void> = {
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.3 }),
    go: () => tone({ wave: 'triangle', from: 660, lasts: 0.4, volume: 0.3 }),
    strike() {
      for (const at of [0, 0.55, 1.1]) dong(at);
    },
    // The night running backward: a tape whirring up and up, with a tick-tock that gets faster.
    rewind() {
      tone({ wave: 'sawtooth', from: 110, to: 880, at: 0.3, lasts: 2.4, volume: 0.07 });
      tone({ wave: 'sine', from: 240, to: 1500, at: 0.3, lasts: 2.4, volume: 0.13 });
      noise(400, 3200, 2.6, 0.2);
      let at = 0.3;
      for (let gap = 0.24; at < 2.6; gap = Math.max(0.05, gap * 0.88)) {
        tone({ wave: 'square', from: 1100, to: 700, at, lasts: 0.04, volume: 0.06 });
        at += gap;
      }
    },
    dash() {
      noise(500, 2200, 0.22, 0.3);
      tone({ wave: 'sine', from: 260, to: 620, lasts: 0.16, volume: 0.14 });
    },
    dashFar: () => noise(500, 1500, 0.16, 0.07),
    pick() {
      tone({ wave: 'triangle', from: 988, lasts: 0.09, volume: 0.26 });
      tone({ wave: 'triangle', from: 1319, at: 0.07, lasts: 0.22, volume: 0.26 });
    },
    pickFar: () => tone({ wave: 'triangle', from: 988, to: 1319, lasts: 0.09, volume: 0.05 }),
    score: () => tune([523, 659, 784, 1047], 0.075, 0.3),
    scoreFar: () => tune([523, 784], 0.08, 0.07),
    // Knocked down: a spooky swoop, a thud, and coins going everywhere.
    down() {
      tone({ wave: 'sawtooth', from: 520, to: 110, lasts: 0.5, volume: 0.13 });
      tone({ wave: 'sine', from: 170, to: 45, at: 0.05, lasts: 0.3, volume: 0.4 });
      [1568, 1245, 1397, 1047].forEach((from, i) => tone({ wave: 'triangle', from, at: 0.12 + i * 0.07, lasts: 0.12, volume: 0.1 }));
    },
    downFar: () => tone({ wave: 'sine', from: 300, to: 90, lasts: 0.25, volume: 0.12 }),
    bump() {
      tone({ wave: 'square', from: 300, to: 150, lasts: 0.16, volume: 0.14 });
      tone({ wave: 'triangle', from: 1245, at: 0.08, lasts: 0.16, volume: 0.16 });
    },
    bumpFar: () => tone({ wave: 'triangle', from: 700, to: 420, lasts: 0.14, volume: 0.12 }),
    win: () => after([523, 659, 784, 1047, 784, 1047], 0.13, 0.32),
    finish: () => after([392, 440, 523], 0.17, 0.26),
  };

  return {
    play(cue: Cue) {
      if (isReady()) sounds[cue]();
    },
  };
}
