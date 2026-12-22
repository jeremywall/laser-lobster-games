import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Noise } from './announce.ts';
import type { Cue } from './cues.ts';

export function createSounds(audio: GameAudio) {
  const { tone, noise, tune, isReady } = createSynth(audio);
  const some = (from: number, to: number) => from + Math.random() * (to - from);

  const sounds: Record<Cue, () => void> = {
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.3 }),
    go: () => tune([523, 659, 784], 0.09, 0.26),
    // A wooden sign flipping over: a whoosh and a clack.
    sign() {
      noise(500, 1600, 0.16, 0.22);
      for (const at of [0.14, 0.2]) tone({ wave: 'square', from: 260, to: 120, at, lasts: 0.07, volume: 0.16 });
      tune([659, 880], 0.1, 0.18);
    },
    signGone() {
      noise(1400, 400, 0.16, 0.16);
      tone({ wave: 'square', from: 200, to: 90, at: 0.12, lasts: 0.08, volume: 0.13 });
    },
    // You're doing it right, and you were the first to.
    right: () => tune([784, 1047], 0.08, 0.26),
    first: () => tune([659, 784, 1047, 1319], 0.075, 0.3),
    // A crowd of animals: hoots, honks and a squeak, over some clapping.
    cheer() {
      noise(1500, 900, 0.7, 0.14);
      for (let i = 0; i < 6; i++) {
        const from = some(200, 640);
        tone({ wave: i % 2 ? 'sawtooth' : 'triangle', from, to: from * some(1.3, 1.9), at: i * 0.07 + some(0, 0.05), lasts: some(0.16, 0.34), volume: i % 2 ? 0.05 : 0.12 });
      }
      tone({ wave: 'square', from: 320, to: 260, at: 0.3, lasts: 0.16, volume: 0.05 });
    },
    // Low grumbles, each like a word or two.
    mutter() {
      for (let i = 0; i < 4; i++) {
        const from = some(95, 210);
        tone({ wave: 'sawtooth', from, to: from * some(0.7, 1.25), at: i * 0.15 + some(0, 0.06), lasts: some(0.1, 0.18), volume: 0.05 });
      }
    },
    // A peanut tapping on the floor, and being picked up.
    land: () => tone({ wave: 'triangle', from: some(900, 1200), to: 500, lasts: 0.05, volume: 0.09 }),
    pick() {
      tone({ wave: 'triangle', from: 880, to: 1320, lasts: 0.09, volume: 0.24 });
      noise(3000, 1800, 0.05, 0.12);
    },
    grab: () => tone({ wave: 'sine', from: 330, to: 560, lasts: 0.12, volume: 0.24 }),
    drop: () => tone({ wave: 'sine', from: 360, to: 150, lasts: 0.14, volume: 0.24 }),
    // Your own shove, anyone else's, one that hits, and one that hits you.
    shove: () => noise(400, 1400, 0.16, 0.26),
    shoveFar: () => noise(400, 1100, 0.12, 0.08),
    hit() {
      tone({ wave: 'sine', from: 210, to: 70, lasts: 0.18, volume: 0.32 });
      noise(700, 250, 0.1, 0.18);
    },
    ouch() {
      tone({ wave: 'sine', from: 240, to: 70, lasts: 0.24, volume: 0.36 });
      tone({ wave: 'square', from: 520, to: 170, at: 0.04, lasts: 0.3, volume: 0.1 });
    },
    // Three big thumps on the door.
    knock() {
      for (const at of [0, 0.28, 0.56]) {
        tone({ wave: 'sine', from: 150, to: 55, at, lasts: 0.2, volume: 0.42 });
        tone({ wave: 'square', from: 190, to: 90, at, lasts: 0.05, volume: 0.1 });
      }
    },
    bin() {
      tone({ wave: 'square', from: 300, to: 110, lasts: 0.09, volume: 0.09 });
      tone({ wave: 'triangle', from: 620, to: 480, at: 0.05, lasts: 0.22, volume: 0.1 });
    },
    // "Oi!", and the wah-wah of the time-out chair.
    caught() {
      tone({ wave: 'sawtooth', from: 130, to: 210, lasts: 0.13, volume: 0.2 });
      tone({ wave: 'sawtooth', from: 210, to: 95, at: 0.13, lasts: 0.28, volume: 0.22 });
    },
    chair() {
      for (const [i, from] of [330, 294, 262].entries()) tone({ wave: 'triangle', from, to: from * 0.92, at: i * 0.2, lasts: i === 2 ? 0.45 : 0.18, volume: 0.2 });
    },
    // "Ook ook!"
    monkey() {
      for (const at of [0, 0.15, 0.27]) tone({ wave: 'triangle', from: 480, to: 880, at, lasts: 0.09, volume: 0.24 });
    },
    // A dinner bell, then something landing in a trough.
    feed() {
      for (let i = 0; i < 5; i++) tone({ wave: 'triangle', from: i % 2 ? 1175 : 988, at: i * 0.11, lasts: 0.2, volume: 0.18 });
    },
    slop() {
      noise(700, 180, 0.5, 0.26);
      for (let i = 0; i < 4; i++) tone({ wave: 'sine', from: some(120, 200), to: 60, at: i * 0.1, lasts: 0.12, volume: 0.22 });
    },
    munch() {
      noise(some(900, 1300), 500, 0.06, 0.13);
      tone({ wave: 'sine', from: some(180, 240), to: 130, lasts: 0.06, volume: 0.12 });
    },
    // The whole crowd breathing in, and what you really think of it.
    gasp: () => noise(500, 2400, 0.34, 0.16),
    yuck() {
      noise(500, 2400, 0.34, 0.16);
      tone({ wave: 'sawtooth', from: 260, to: 120, at: 0.08, lasts: 0.4, volume: 0.13 });
      tone({ wave: 'square', from: 150, to: 90, at: 0.3, lasts: 0.3, volume: 0.07 });
    },
    keys() {
      for (let i = 0; i < 5; i++) tone({ wave: 'triangle', from: some(1900, 3000), at: i * 0.055, lasts: 0.1, volume: 0.13 });
    },
    keysBack() {
      tone({ wave: 'sawtooth', from: 120, to: 85, lasts: 0.3, volume: 0.16 });
      for (let i = 0; i < 3; i++) tone({ wave: 'triangle', from: some(1700, 2300), at: 0.2 + i * 0.06, lasts: 0.1, volume: 0.09 });
    },
    escape: () => tune([523, 659, 784, 1047, 1319, 1568], 0.08, 0.3),
    // You've got a partner: two notes that go together.
    pair() {
      for (const [from, to] of [[523, 784], [659, 988]] as const) tone({ wave: 'triangle', from, to, lasts: 0.26, volume: 0.17 });
    },
    // Cross penguins: three honks each, going up, and stamping feet.
    refund() {
      for (let i = 0; i < 6; i++) tone({ wave: 'sawtooth', from: 300 + i * 22, to: 380 + i * 22, at: i * 0.12, lasts: 0.1, volume: 0.07 });
      for (let i = 0; i < 4; i++) tone({ wave: 'sine', from: 130, to: 60, at: i * 0.18, lasts: 0.1, volume: 0.2 });
    },
    // Ka-ching! It comes after the winner's tune.
    shop() {
      for (const [from, at] of [[1568, 1.3], [2093, 1.4], [2637, 1.4]] as const) tone({ wave: 'triangle', from, at, lasts: 0.5, volume: 0.12 });
      tone({ wave: 'square', from: 220, to: 130, at: 1.28, lasts: 0.07, volume: 0.1 });
    },
    win: () => tune([523, 659, 784, 1047, 784, 1047, 1319], 0.13, 0.32),
    finish: () => tune([523, 440, 392], 0.17, 0.26),
  };

  /** The loudspeaker's language, one noise at a time. Each takes about a quarter of a second. */
  const voices: Record<Noise, (at: number) => void> = {
    honk: (at) => tone({ wave: 'sawtooth', from: 320, to: 290, at, lasts: 0.2, volume: 0.13 }),
    hoot: (at) => tone({ wave: 'sine', from: 420, to: 330, at, lasts: 0.24, volume: 0.26 }),
    ook: (at) => tone({ wave: 'triangle', from: 380, to: 700, at, lasts: 0.11, volume: 0.26 }),
    oink(at) {
      tone({ wave: 'sawtooth', from: 190, to: 330, at, lasts: 0.09, volume: 0.13 });
      tone({ wave: 'sawtooth', from: 330, to: 150, at: at + 0.09, lasts: 0.1, volume: 0.11 });
    },
    quack: (at) => tone({ wave: 'square', from: 520, to: 300, at, lasts: 0.14, volume: 0.09 }),
    moo: (at) => tone({ wave: 'sawtooth', from: 130, to: 105, at, lasts: 0.3, volume: 0.15 }),
    eek: (at) => tone({ wave: 'triangle', from: 1100, to: 1700, at, lasts: 0.12, volume: 0.14 }),
    grr(at) {
      for (let i = 0; i < 4; i++) tone({ wave: 'sawtooth', from: 100, to: 78, at: at + i * 0.05, lasts: 0.05, volume: 0.15 });
    },
  };

  return {
    play(cue: Cue) {
      if (isReady()) sounds[cue]();
    },
    /** An announcement this many seconds from now, after the loudspeaker's bing-bong. */
    announce(noises: readonly Noise[], wait = 0) {
      if (!isReady()) return;
      for (const [i, from] of [784, 622].entries()) tone({ wave: 'sine', from, at: wait + i * 0.2, lasts: 0.4, volume: 0.16 });
      noises.forEach((noise, i) => voices[noise](wait + 0.62 + i * 0.27 + (i >= noises.length / 2 ? 0.16 : 0)));
    },
  };
}
