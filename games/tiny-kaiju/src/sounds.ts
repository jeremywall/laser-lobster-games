import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue, PowerCue } from './cues.ts';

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

  /** A big cat's meow, up and then down again. */
  const meow = (at: number, [low, high, end]: readonly [number, number, number], lasts: number, volume: number) => {
    for (const [wave, times, loud] of [['sawtooth', 1, 0.55], ['triangle', 1, 1], ['triangle', 2, 0.35]] as const) {
      tone({ wave, from: low * times, to: high * times, at, lasts: lasts * 0.45, volume: volume * loud });
      tone({ wave, from: high * times, to: end * times, at: at + lasts * 0.38, lasts: lasts * 0.62, volume: volume * loud });
    }
  };
  /** A toy car's horn. Each one's a bit different. */
  const honk = (at: number, volume: number) => {
    const from = [392, 440, 494, 587][Math.floor(Math.random() * 4)]!;
    for (const pitch of [from, from * 1.26]) for (const n of [0, 0.15]) tone({ wave: 'square', from: pitch, at: at + n, lasts: n ? 0.2 : 0.1, volume });
  };

  /** The train's whistle: two notes together, short and then long. */
  const whistle = (volume: number) => {
    for (const [at, lasts] of [[0, 0.16], [0.24, 0.5]] as const) for (const from of [830, 1045]) tone({ wave: 'triangle', from, to: from * 0.98, at, lasts, volume });
    noise(3000, 2400, 0.5, volume * 0.25);
  };
  /** Each power, at any volume (1 is your own). */
  const powers: Record<PowerCue, (v: number) => void> = {
    // Pssshhh, and a burp.
    soda(v) {
      noise(5200, 2200, 0.5, 0.3 * v);
      for (let i = 0; i < 6; i++) tone({ from: 500 + Math.random() * 700, to: 1300, at: i * 0.07, lasts: 0.05, volume: 0.08 * v });
      tone({ wave: 'sawtooth', from: 150, to: 85, at: 0.52, lasts: 0.2, volume: 0.13 * v });
    },
    heave(v) {
      tone({ wave: 'triangle', from: 170, to: 340, lasts: 0.34, volume: 0.25 * v });
      noise(500, 1900, 0.22, 0.2 * v);
      tone({ from: 700, to: 260, at: 0.44, lasts: 0.25, volume: 0.16 * v });
    },
    roll(v) {
      for (let i = 0; i < 12; i++) tone({ wave: 'triangle', from: 130 + (i % 2) * 50, to: 95, at: i * 0.13, lasts: 0.1, volume: 0.2 * v });
      noise(420, 300, 1.4, 0.16 * v);
    },
    gust(v) {
      noise(500, 2100, 0.3, 0.32 * v);
      noise(1900, 350, 0.55, 0.24 * v);
      for (let i = 0; i < 5; i++) thud(0.07 * v, 220 + i * 12);
    },
    tongue(v) {
      tone({ from: 260, to: 1150, lasts: 0.14, volume: 0.22 * v });
      tone({ from: 1100, to: 240, at: 0.2, lasts: 0.16, volume: 0.2 * v });
      tone({ wave: 'sawtooth', from: 170, to: 95, at: 0.37, lasts: 0.13, volume: 0.13 * v });
    },
    spin(v) {
      for (let i = 0; i < 3; i++) tone({ from: 260 + i * 70, to: 620 + i * 90, at: i * 0.15, lasts: 0.14, volume: 0.17 * v });
      noise(700, 2400, 0.45, 0.24 * v);
    },
  };
  const powerSounds = Object.fromEntries((Object.keys(powers) as PowerCue[]).flatMap((cue) => [[cue, () => powers[cue](1)], [`${cue}Far`, () => powers[cue](0.35)]])) as Record<PowerCue | `${PowerCue}Far`, () => void>;

  const sounds: Record<Cue | 'tick' | 'hop' | 'whistle', () => void> = {
    ...powerSounds,
    whistle: () => whistle(0.16),
    back: () => whistle(0.09),
    derail() {
      whistle(0.05);
      noise(1800, 260, 0.6, 0.3);
      for (let i = 0; i < 9; i++) tone({ wave: 'square', from: 900 - i * 60 + Math.random() * 300, to: 240, at: i * 0.07, lasts: 0.06, volume: 0.07 });
      thud(0.45, 150);
    },
    honk() {
      honk(0.1, 0.035);
      if (Math.random() < 0.4) honk(0.4, 0.025);
    },
    // The skyscraper: a very long groan, with a siren, and the biggest crash there is.
    quake() {
      for (let i = 0; i < 18; i++) tone({ wave: 'sawtooth', from: 150 - i * 4 + Math.random() * 12, at: i * 0.11, lasts: 0.13, volume: 0.13 + i * 0.005 });
      for (let i = 0; i < 9; i++) tone({ from: 74 - i * 2, to: 44, at: i * 0.24, lasts: 0.3, volume: 0.22 + i * 0.03 });
      noise(140, 420, 2.1, 0.5);
      tone({ from: 1000, to: 120, at: 0.7, lasts: 1.5, volume: 0.12 });
      for (let i = 0; i < 4; i++) tone({ from: i % 2 ? 880 : 660, to: i % 2 ? 660 : 880, at: i * 0.5, lasts: 0.5, volume: 0.05 });
      roar(0.1);
    },
    crash() {
      thud(0.8, 95);
      tone({ from: 70, to: 28, lasts: 0.9, volume: 0.7 });
      noise(1300, 120, 1.1, 0.5);
      crumble(20, 0.4);
      for (let i = 0; i < 3; i++) honk(0.6 + i * 0.3, 0.03);
    },
    meow: () => meow(0, [330, 620, 380], 0.8, 0.17),
    // Mrrrp?
    shadow() {
      for (let i = 0; i < 6; i++) tone({ wave: 'triangle', from: 190 + i * 38, at: i * 0.05, lasts: 0.05, volume: 0.13 });
    },
    paw() {
      thud(0.6, 130);
      noise(1800, 500, 0.12, 0.25);
    },
    bored: () => meow(0, [420, 460, 260], 0.6, 0.11),
    yowl() {
      meow(0, [500, 1150, 420], 0.6, 0.18);
      noise(5000, 2600, 0.4, 0.2);
      for (let i = 0; i < 6; i++) tone({ from: 190, to: 90, at: 0.35 + i * 0.09, lasts: 0.07, volume: 0.2 - i * 0.025 });
    },
    batted() {
      thud(0.5, 240);
      tone({ from: 300, to: 1500, lasts: 0.35, volume: 0.2 });
      tone({ from: 1500, to: 150, at: 0.35, lasts: 0.9, volume: 0.18 });
    },
    // A tiny bugle.
    army: () => tune([523, 523, 659, 784, 659, 784], 0.09, 0.13, 'square'),
    dart() {
      tone({ from: 950, to: 230, lasts: 0.08, volume: 0.12 });
      noise(1500, 500, 0.06, 0.1);
    },
    toy() {
      tone({ wave: 'square', from: 700, to: 160, lasts: 0.15, volume: 0.11 });
      noise(2400, 700, 0.12, 0.2);
    },
    pushed: () => tone({ from: 340, to: 200, lasts: 0.16, volume: 0.24 }),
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
    // “Huh.” If he's shooing the cat, it yowls over him.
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
    play(cue: Cue | 'tick' | 'hop' | 'whistle') {
      if (!isReady()) return;
      const now = performance.now();
      if (now - (last.get(cue) ?? -Infinity) < 60) return;
      last.set(cue, now);
      sounds[cue]();
    },
  };
}
