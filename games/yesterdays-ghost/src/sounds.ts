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

  /** A silly giggle: a few quick hoots that hop about, each sliding down. */
  function giggle(volume: number, at: number) {
    const from = 620 + Math.random() * 260;
    const hops = 4 + Math.floor(Math.random() * 3);
    for (let i = 0; i < hops; i++) {
      const pitch = from * (i % 2 ? 1.18 : 1) * (1 - i * 0.03);
      tone({ wave: 'sine', from: pitch * 1.25, to: pitch, at: at + i * 0.105, lasts: 0.1, volume });
      tone({ wave: 'triangle', from: pitch * 2.5, to: pitch * 2, at: at + i * 0.105, lasts: 0.08, volume: volume * 0.2 });
    }
  }
  /** An old floorboard: a rough low note that bends up, or up and back. */
  function creak(volume: number) {
    const from = 95 + Math.random() * 60;
    tone({ wave: 'sawtooth', from, to: from * 1.7, lasts: 0.16, volume });
    tone({ wave: 'sawtooth', from: from * 1.65, to: from * (Math.random() < 0.5 ? 1.2 : 2.1), at: 0.13, lasts: 0.2, volume: volume * 0.8 });
  }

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
    // The last few seconds: tick, tock.
    clock() {
      for (const [at, from] of [[0, 1500], [0.5, 1050]] as const) {
        tone({ wave: 'square', from, to: from * 0.6, at, lasts: 0.045, volume: 0.16 });
        tone({ wave: 'sine', from: from / 3, to: from / 4, at, lasts: 0.11, volume: 0.34 });
      }
    },
    creak: () => creak(0.05),
    creakFar: () => creak(0.018),
    // After the swoop of being knocked down, or the note that starts a round.
    giggle: () => giggle(0.15, 0.3),
    giggleFar: () => giggle(0.05, 0),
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
    // A lever's clunk, then a creak as the floor opens.
    trapdoor() {
      tone({ wave: 'square', from: 170, to: 90, lasts: 0.09, volume: 0.16 });
      tone({ wave: 'sawtooth', from: 130, to: 260, at: 0.12, lasts: 0.3, volume: 0.06 });
      tone({ wave: 'sine', from: 120, to: 55, at: 0.32, lasts: 0.25, volume: 0.3 });
    },
    fall() {
      tone({ wave: 'sine', from: 1100, to: 180, lasts: 0.6, volume: 0.26 });
      tone({ wave: 'triangle', from: 300, to: 760, at: 0.62, lasts: 0.2, volume: 0.24 });
    },
    fallFar: () => tone({ wave: 'sine', from: 900, to: 220, lasts: 0.5, volume: 0.08 }),
    // Chains rattling, faster and faster, until it lands.
    rattle() {
      for (let i = 0, at = 0; at < 0.85; i++, at += Math.max(0.045, 0.13 - i * 0.011)) {
        tone({ wave: 'square', from: i % 2 ? 1900 : 1450, to: 1200, at, lasts: 0.05, volume: 0.05 });
      }
      tone({ wave: 'sine', from: 900, to: 300, at: 0.75, lasts: 0.25, volume: 0.12 });
    },
    crash() {
      noise(2600, 500, 0.6, 0.4);
      tone({ wave: 'sine', from: 140, to: 40, lasts: 0.4, volume: 0.42 });
      [2093, 2637, 1760, 3136, 2349].forEach((from, i) => tone({ wave: 'triangle', from, at: 0.04 + i * 0.06, lasts: 0.22, volume: 0.07 }));
    },
    bookcase() {
      tone({ wave: 'sawtooth', from: 85, to: 150, lasts: 0.55, volume: 0.09 });
      noise(180, 420, 0.6, 0.2);
    },
    lights() {
      tone({ wave: 'square', from: 900, to: 300, lasts: 0.05, volume: 0.14 });
      tone({ wave: 'sine', from: 330, to: 82, at: 0.05, lasts: 0.55, volume: 0.17 });
    },
    plate: () => tone({ wave: 'triangle', from: 196, to: 147, lasts: 0.14, volume: 0.13 }),
    open: () => tune([392, 494, 587, 784], 0.07, 0.17),
    shut() {
      tone({ wave: 'square', from: 220, to: 70, lasts: 0.16, volume: 0.13 });
      tone({ wave: 'sine', from: 110, to: 50, at: 0.03, lasts: 0.35, volume: 0.28 });
    },
    win: () => after([523, 659, 784, 1047, 784, 1047], 0.13, 0.32),
    finish: () => after([392, 440, 523], 0.17, 0.26),
  };

  return {
    play(cue: Cue) {
      if (isReady()) sounds[cue]();
    },
  };
}
