import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';
import type { ItemKind } from './items.ts';
import type { EventKind } from './shared.ts';

export function createSounds(audio: GameAudio) {
  const { tone, noise, tune, isReady } = createSynth(audio);

  /**
   * Grandma, talking in made-up mumbles: a run of short wobbly syllables, each a buzz with a softer note
   * over it. `mood` lifts the pitch when she's pleased and drops it when she isn't.
   */
  function mumble(syllables: number, mood: number, at = 0) {
    let when = at;
    let pitch = 235 * mood;
    for (let i = 0; i < syllables; i++) {
      const last = i === syllables - 1;
      const lasts = (last ? 0.24 : 0.1) + Math.random() * 0.07;
      pitch = 235 * mood * (0.86 + Math.random() * 0.34);
      const to = pitch * (last ? (mood >= 1 ? 1.3 : 0.7) : 0.88 + Math.random() * 0.24);
      tone({ wave: 'sawtooth', from: pitch, to, at: when, lasts, volume: 0.09 });
      tone({ wave: 'triangle', from: pitch * 2, to: to * 2, at: when, lasts, volume: 0.13 });
      tone({ wave: 'sine', from: pitch * 3.1, to: to * 2.7, at: when + 0.01, lasts: lasts * 0.7, volume: 0.05 });
      when += lasts * 0.86 + 0.02;
    }
  }

  /** Everyone's tricks. `v` is 1 for your own and less for someone else's. */
  const tricks: Record<ItemKind, (v: number) => void> = {
    // A cold gust.
    mint(v) {
      noise(3200, 500, 0.5, 0.45 * v);
      tune([1568, 2093], 0.06, 0.12 * v, 'sine');
    },
    // Whirring off.
    coin(v) {
      tone({ wave: 'triangle', from: 320, to: 1300, lasts: 0.5, volume: 0.22 * v });
      tune([1976, 2637], 0.07, 0.16 * v);
    },
    // Boing!
    button(v) {
      tone({ wave: 'triangle', from: 130, to: 620, lasts: 0.3, volume: 0.35 * v });
      tone({ wave: 'sine', from: 620, to: 300, at: 0.28, lasts: 0.35, volume: 0.15 * v });
    },
    // A loud rattle of keys, for everybody.
    keys(v) {
      for (let i = 0; i < 9; i++) tone({ wave: 'square', from: 2100 + Math.random() * 2000, at: i * 0.055, lasts: 0.09, volume: 0.09 * Math.max(v, 0.7) });
      noise(5200, 3800, 0.45, 0.25 * Math.max(v, 0.7));
    },
    lipstick(v) {
      tone({ wave: 'sine', from: 420, to: 900, lasts: 0.6, volume: 0.18 * v });
      noise(1300, 2400, 0.5, 0.18 * v);
    },
    // Chewy.
    gum(v) {
      tone({ wave: 'sawtooth', from: 150, to: 320, lasts: 0.22, volume: 0.14 * v });
      tone({ wave: 'sine', from: 700, to: 180, at: 0.18, lasts: 0.16, volume: 0.2 * v });
    },
    // Pulled out of the pack.
    tissues(v) {
      noise(1500, 4200, 0.22, 0.35 * v);
      tone({ wave: 'sine', from: 380, to: 760, at: 0.12, lasts: 0.14, volume: 0.16 * v });
    },
    coupon(v) {
      noise(2600, 900, 0.7, 0.2 * v);
      tone({ wave: 'sine', from: 780, to: 440, lasts: 0.8, volume: 0.12 * v });
    },
    // Splat.
    pen(v) {
      noise(900, 180, 0.22, 0.45 * v);
      tone({ from: 420, to: 90, lasts: 0.2, volume: 0.25 * v });
    },
    // A twang.
    hairpin(v) {
      for (let i = 0; i < 4; i++) tone({ wave: 'triangle', from: 260 + (i % 2) * 130, to: 330 + (i % 2) * 90, at: i * 0.06, lasts: 0.1, volume: (0.3 - i * 0.05) * v });
    },
    glasses: (v) => tune([880, 1175, 1760], 0.08, 0.16 * v, 'sine'),
    // Two squirts.
    perfume(v) {
      noise(4200, 3000, 0.3, 0.35 * v);
      tone({ wave: 'sine', from: 1500, to: 1900, at: 0.1, lasts: 0.25, volume: 0.06 * v });
    },
    // Splosh.
    goldfish(v) {
      noise(1100, 300, 0.55, 0.5 * v);
      bubbles(5, 0.16 * v);
    },
    // "Shoo! Shoo! Shoo!"
    grandpa(v) {
      for (let i = 0; i < 4; i++) tone({ wave: 'sawtooth', from: 170 + (i % 2) * 30, to: 110, at: i * 0.32, lasts: 0.22, volume: 0.14 * v });
      noise(1800, 700, 0.3, 0.16 * v);
    },
    // Its clasp springs open.
    purse(v) {
      clack(2, 0.09, 900, 0.16 * v);
      tone({ wave: 'sine', from: 200, to: 520, lasts: 0.3, volume: 0.24 * v });
    },
    // A long, awful one.
    sandwich(v) {
      tone({ wave: 'sawtooth', from: 105, to: 62, lasts: 0.8, volume: 0.24 * v });
      tone({ wave: 'square', from: 78, to: 55, at: 0.05, lasts: 0.7, volume: 0.1 * v });
      noise(320, 130, 0.8, 0.3 * v);
    },
    dentures: (v) => clack(16, 0.075, 1500, 0.16 * v),
    // For everybody.
    phone(v) {
      const loud = Math.max(v, 0.65);
      bell(0, 0.6, 0.12 * loud);
      bell(0.8, 0.7, 0.12 * loud);
    },
  };

  /** Quick hollow knocks, a little different each time. */
  function clack(times: number, gap: number, pitch: number, volume: number) {
    for (let i = 0; i < times; i++) tone({ wave: 'square', from: pitch * (i % 2 ? 0.8 : 1), to: pitch * 0.4, at: i * gap, lasts: 0.045, volume });
  }
  function bubbles(times: number, volume: number) {
    for (let i = 0; i < times; i++) {
      const pitch = 300 + Math.random() * 400;
      tone({ wave: 'sine', from: pitch, to: pitch * 2.1, at: i * 0.09 + Math.random() * 0.03, lasts: 0.09, volume });
    }
  }
  /** An old telephone's bell, hammered between two notes. */
  function bell(at: number, lasts: number, volume: number) {
    for (let t = 0; t < lasts; t += 0.05) tone({ wave: 'triangle', from: Math.round(t / 0.05) % 2 ? 1480 : 1245, at: at + t, lasts: 0.11, volume });
  }

  /** What each item sounds like, when you find out that's what you are and when it's picked up. */
  const items: Record<ItemKind, () => void> = {
    // Crinkly, and cool.
    mint: () => tune([1760, 2093, 2637], 0.05, 0.1, 'sine'),
    // Spun on a table, slower and slower.
    coin() { for (let i = 0; i < 7; i++) tone({ wave: 'triangle', from: 2400 - i * 90, at: i * i * 0.014 + i * 0.03, lasts: 0.08, volume: 0.13 }); },
    button: () => tune([392, 523], 0.09, 0.16, 'sine'),
    keys() { for (let i = 0; i < 5; i++) tone({ wave: 'square', from: 2300 + Math.random() * 1500, at: i * 0.07, lasts: 0.06, volume: 0.05 }); },
    // Mwah.
    lipstick() {
      tone({ wave: 'sine', from: 900, to: 1800, lasts: 0.09, volume: 0.16 });
      tone({ wave: 'sine', from: 700, to: 380, at: 0.12, lasts: 0.25, volume: 0.12 });
    },
    // A bubble, blown and popped.
    gum() {
      tone({ wave: 'sine', from: 240, to: 520, lasts: 0.32, volume: 0.14 });
      tone({ wave: 'square', from: 1100, to: 200, at: 0.34, lasts: 0.05, volume: 0.16 });
    },
    // Atchoo.
    tissues() {
      tone({ wave: 'sawtooth', from: 280, to: 420, lasts: 0.2, volume: 0.08 });
      tone({ wave: 'sawtooth', from: 620, to: 210, at: 0.26, lasts: 0.22, volume: 0.12 });
      noise(2600, 1400, 0.4, 0.12);
    },
    // Snip, snip.
    coupon: () => { for (let i = 0; i < 2; i++) tone({ wave: 'square', from: 3200, to: 1400, at: i * 0.16, lasts: 0.06, volume: 0.08 }); },
    // Click, click.
    pen: () => { for (let i = 0; i < 2; i++) tone({ wave: 'square', from: i ? 1700 : 2100, to: 900, at: i * 0.14, lasts: 0.03, volume: 0.14 }); },
    hairpin: () => tone({ wave: 'triangle', from: 1320, to: 1240, lasts: 0.5, volume: 0.16 }),
    glasses: () => tune([2093, 1760], 0.12, 0.09, 'sine'),
    perfume: () => noise(5200, 4000, 0.18, 0.25),
    goldfish: () => bubbles(4, 0.14),
    // Grumbling.
    grandpa: () => { for (let i = 0; i < 4; i++) tone({ wave: 'sawtooth', from: 120 + Math.random() * 35, to: 95, at: i * 0.15, lasts: 0.16, volume: 0.12 }); },
    purse: () => clack(2, 0.11, 1300, 0.14),
    // A burp.
    sandwich: () => tone({ wave: 'sawtooth', from: 95, to: 140, lasts: 0.4, volume: 0.18 }),
    dentures: () => clack(6, 0.09, 1500, 0.13),
    phone: () => bell(0, 0.4, 0.08),
  };

  const warnings: Record<EventKind, () => void> = {
    // The purse creaks.
    shake() {
      mumble(4, 1.15);
      for (let i = 0; i < 6; i++) tone({ wave: 'triangle', from: 95 + (i % 2) * 30, at: 0.5 + i * 0.12, lasts: 0.12, volume: 0.24 });
    },
    // Rubbing them together.
    hands() {
      mumble(5, 1.2);
      tune([392, 494, 587], 0.14, 0.18);
    },
    // Sleepy.
    dark() {
      mumble(4, 0.85);
      tune([523, 440, 349, 262], 0.16, 0.16, 'sine');
    },
  };

  const sounds: Record<Exclude<Cue, `${string}-${string}`>, () => void> = {
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.3 }),
    go: () => tone({ wave: 'triangle', from: 660, lasts: 0.4, volume: 0.3 }),
    hop: () => tone({ wave: 'sine', from: 240, to: 520, lasts: 0.13, volume: 0.16 }),
    // Grandma says a clue, and a soft ding if it's one of yours.
    clue: () => mumble(5 + Math.floor(Math.random() * 3), 1),
    match: () => tone({ wave: 'triangle', from: 988, at: 0.85, lasts: 0.3, volume: 0.22 }),
    shadow: () => tone({ wave: 'sine', from: 130, to: 175, lasts: 0.7, volume: 0.22 }),
    whoosh() {
      noise(1600, 260, 0.4, 0.5);
      tone({ from: 300, to: 60, lasts: 0.38, volume: 0.25 });
    },
    // She closes on nothing.
    miss() {
      noise(420, 200, 0.14, 0.2);
      mumble(2, 0.8, 0.25);
    },
    shove() {
      noise(700, 220, 0.14, 0.32);
      tone({ from: 190, to: 80, lasts: 0.14, volume: 0.3 });
    },
    shoveFar: () => noise(600, 220, 0.12, 0.1),
    shoved: () => tone({ wave: 'square', from: 520, to: 170, lasts: 0.26, volume: 0.11 }),
    // You're the one she wanted.
    grab() {
      tune([659, 784, 988, 1319], 0.09, 0.3);
      mumble(4, 1.35, 0.4);
    },
    grabFar() {
      tune([659, 988], 0.09, 0.12);
      mumble(4, 1.35, 0.2);
    },
    // "That's not it!"
    wrong() {
      mumble(4, 0.72, 0.05);
      tone({ wave: 'square', from: 220, to: 150, lasts: 0.4, volume: 0.1 });
    },
    wrongFar: () => mumble(4, 0.72, 0.05),
    // Flying out, with a slide whistle.
    toss() {
      tone({ wave: 'sine', from: 380, to: 1250, lasts: 0.4, volume: 0.2 });
      tone({ wave: 'sine', from: 1250, to: 260, at: 0.38, lasts: 0.55, volume: 0.16 });
    },
    // Stopped in your tracks.
    frozen: () => tone({ wave: 'square', from: 1200, to: 900, lasts: 0.18, volume: 0.1 }),
    stuck: () => tone({ wave: 'sawtooth', from: 260, to: 120, lasts: 0.3, volume: 0.14 }),
    // Under some junk.
    rustle: () => noise(2400, 1500, 0.25, 0.22),
    // Down in one.
    gulp() {
      tone({ wave: 'sine', from: 420, to: 90, lasts: 0.22, volume: 0.32 });
      tone({ wave: 'sine', from: 160, to: 240, at: 0.24, lasts: 0.1, volume: 0.2 });
    },
    ringing: () => bell(0, 0.3, 0.025),
    // Everything thrown about.
    jolt() {
      noise(500, 160, 0.3, 0.55);
      for (let i = 0; i < 4; i++) tone({ wave: 'square', from: 1400 + Math.random() * 1800, at: 0.1 + i * 0.05, lasts: 0.05, volume: 0.05 });
    },
    // The zipper, shut and open.
    shut: () => noise(900, 4200, 0.4, 0.5),
    open: () => noise(4200, 900, 0.35, 0.45),
    points: () => tune([784, 1047], 0.08, 0.24),
    win: () => tune([523, 659, 784, 1047, 784, 1047], 0.13, 0.32),
    finish: () => tune([392, 440, 523], 0.17, 0.26),
  };

  return {
    play(cue: Cue) {
      if (!isReady()) return;
      const [how, what] = cue.split('-') as [string, string | undefined];
      if (!what) sounds[cue as keyof typeof sounds]();
      else if (how === 'warn') warnings[what as EventKind]();
      else if (how === 'item') items[what as ItemKind]();
      else tricks[what as ItemKind](how === 'trick' ? 1 : 0.35);
    },
  };
}
