import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';

export function createSounds(audio: GameAudio) {
  const { tone, noise, tune, isReady } = createSynth(audio);

  const sounds: Record<Cue, () => void> = {
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.3 }),
    go: () => tone({ wave: 'triangle', from: 880, lasts: 0.4, volume: 0.35 }),
    // An old door, slowly opening: a run of little clicks that get closer together, over a groan.
    creak() {
      let at = 0;
      for (let i = 0; i < 16; i++) {
        tone({ wave: 'sawtooth', from: 150 + i * 9 + Math.random() * 25, to: 120 + i * 9, at, lasts: 0.07, volume: 0.13 });
        at += 0.09 - i * 0.003;
      }
      tone({ wave: 'triangle', from: 95, to: 170, lasts: 1.1, volume: 0.22 });
    },
    // Teeth, a crunch, and a bit of munching.
    chomp() {
      tone({ wave: 'square', from: 190, to: 60, lasts: 0.14, volume: 0.3 });
      noise(1400, 300, 0.28, 0.75);
      for (let i = 0; i < 3; i++) tone({ wave: 'sawtooth', from: 130, to: 70, at: 0.42 + i * 0.24, lasts: 0.12, volume: 0.11 });
    },
    // A crisp shell going crack.
    crunch() {
      noise(3400, 1500, 0.16, 0.8);
      for (let i = 0; i < 6; i++) tone({ wave: 'square', from: 900 + Math.random() * 1500, to: 300, at: i * 0.028, lasts: 0.03, volume: 0.13 });
      for (let i = 0; i < 4; i++) tone({ wave: 'square', from: 700 + Math.random() * 900, to: 260, at: 0.42 + i * 0.17, lasts: 0.035, volume: 0.08 });
    },
    // Soft bread, and then munching.
    munch() {
      noise(700, 260, 0.24, 0.6);
      tone({ wave: 'triangle', from: 240, to: 90, lasts: 0.2, volume: 0.32 });
      for (let i = 0; i < 3; i++) tone({ wave: 'triangle', from: 170, to: 105, at: 0.34 + i * 0.2, lasts: 0.11, volume: 0.16 });
    },
    // Mm-mmmm! With the mouth shut.
    yum() {
      for (const [times, volume] of [[1, 0.24], [2, 0.07], [3, 0.03]] as const) {
        tone({ wave: 'triangle', from: 196 * times, to: 233 * times, at: 0.95, lasts: 0.24, volume });
        tone({ wave: 'triangle', from: 294 * times, to: 208 * times, at: 1.17, lasts: 0.7, volume });
      }
    },
    // Shaken up and down: maracas, getting excited.
    jiggle() {
      for (let i = 0; i < 9; i++) {
        const at = i * (0.2 - i * 0.008);
        tone({ wave: 'square', from: 3100 + (i % 2) * 700, to: 2300, at, lasts: 0.035, volume: 0.05 });
        tone({ wave: 'triangle', from: i % 2 ? 250 : 330, at, lasts: 0.07, volume: 0.17 });
      }
    },
    // Whoop, over it goes, with a few bumps.
    tumble() {
      tone({ wave: 'sine', from: 300, to: 980, lasts: 0.35, volume: 0.3 });
      tone({ wave: 'sine', from: 980, to: 260, at: 0.35, lasts: 0.4, volume: 0.26 });
      for (let i = 0; i < 4; i++) tone({ wave: 'triangle', from: 170 - i * 14, to: 80, at: 0.55 + i * 0.12, lasts: 0.09, volume: 0.24 });
    },
    // Whoa, whoa, whoa!
    fumble() {
      for (let i = 0; i < 4; i++) tone({ wave: 'triangle', from: i % 2 ? 420 : 560, to: i % 2 ? 560 : 420, at: i * 0.36, lasts: 0.33, volume: 0.22 });
    },
    // A slide whistle, all the way down.
    fall: () => tone({ wave: 'sine', from: 1500, to: 260, lasts: 0.5, volume: 0.3 }),
    splat() {
      tone({ wave: 'sine', from: 210, to: 48, lasts: 0.35, volume: 0.4 });
      noise(1100, 260, 0.35, 0.45);
      tune([330, 262], 0.16, 0.14);
    },
    count: () => tone({ wave: 'triangle', from: 660, to: 640, lasts: 0.12, volume: 0.32 }),
    pickup() {
      tone({ wave: 'sine', from: 260, to: 1250, lasts: 0.45, volume: 0.28 });
      tune([523, 784], 0.1, 0.16);
    },
    // Whoosh, round it goes.
    turn() {
      tone({ wave: 'sine', from: 260, to: 720, lasts: 0.7, volume: 0.25 });
      tone({ wave: 'sine', from: 720, to: 260, at: 0.7, lasts: 0.7, volume: 0.25 });
      noise(400, 1800, 1.3, 0.25);
    },
    grab: () => tone({ wave: 'triangle', from: 210, to: 330, lasts: 0.09, volume: 0.3 }),
    // Fingers squeaking down something greasy.
    slip() {
      tone({ wave: 'sine', from: 1300, to: 420, lasts: 0.4, volume: 0.24 });
      tone({ wave: 'triangle', from: 1500, to: 380, at: 0.05, lasts: 0.38, volume: 0.12 });
    },
    pop() {
      tone({ wave: 'sine', from: 330, to: 1150, lasts: 0.09, volume: 0.32 });
      noise(2400, 900, 0.07, 0.2);
    },
    popMe() {
      tone({ wave: 'sine', from: 280, to: 1300, lasts: 0.11, volume: 0.5 });
      noise(2400, 900, 0.09, 0.3);
      tune([784, 740, 698, 988], 0.11, 0.14, 'sine');
    },
    // Uh-oh!
    out: () => tune([622, 466], 0.13, 0.18, 'triangle'),
    pull: () => tune([392, 587, 784], 0.06, 0.2),
    shake() {
      for (let i = 0; i < 4; i++) tone({ wave: 'triangle', from: i % 2 ? 420 : 560, at: i * 0.045, lasts: 0.06, volume: 0.22 });
    },
    // Hee hee hee hee.
    giggle() {
      for (let i = 0; i < 5; i++) {
        const pitch = 1050 - i * 75 + Math.random() * 40;
        tone({ wave: 'sine', from: pitch, to: pitch * 0.78, at: i * 0.105, lasts: 0.095, volume: 0.15 });
        tone({ wave: 'sine', from: pitch * 1.5, to: pitch * 1.18, at: i * 0.105, lasts: 0.09, volume: 0.05 });
      }
    },
    // A tumbling rumble.
    bean() {
      for (let i = 0; i < 8; i++) tone({ wave: 'triangle', from: 130 + (i % 2) * 45, to: 90, at: i * 0.075, lasts: 0.07, volume: 0.24 });
    },
    // A rubber band, and the twang of it.
    cheese() {
      tone({ wave: 'sine', from: 220, to: 900, lasts: 0.22, volume: 0.28 });
      tone({ wave: 'triangle', from: 700, to: 240, at: 0.24, lasts: 0.25, volume: 0.22 });
    },
    avocado() {
      noise(700, 240, 0.4, 0.4);
      tone({ wave: 'sine', from: 260, to: 120, lasts: 0.35, volume: 0.25 });
    },
    // Tssss!
    jalapeno() {
      noise(5200, 1800, 0.55, 0.5);
      tone({ wave: 'sawtooth', from: 200, to: 620, lasts: 0.2, volume: 0.16 });
    },
    tomato() {
      noise(1600, 3200, 0.22, 0.5);
      tone({ wave: 'sine', from: 760, to: 240, lasts: 0.2, volume: 0.28 });
    },
    rice: () => tune([988, 1175, 1319, 1568], 0.045, 0.2),
    lettuce: () => tone({ wave: 'sine', from: 330, to: 700, lasts: 0.55, volume: 0.24 }),
    chill: () => tune([1568, 1397, 1245], 0.08, 0.08, 'sine'),
    // Brrr.
    chilled() {
      tune([1568, 1397, 1245, 1047], 0.08, 0.18, 'sine');
      for (let i = 0; i < 6; i++) tone({ wave: 'triangle', from: 190, to: 170, at: 0.3 + i * 0.05, lasts: 0.03, volume: 0.2 });
    },
    // The warnings: drips, and gloves rubbing together.
    drip() {
      for (let i = 0; i < 4; i++) tone({ wave: 'sine', from: 620, to: 1150, at: i * 0.34, lasts: 0.08, volume: 0.28 });
    },
    pour() {
      noise(900, 380, 1.7, 0.45);
      tone({ wave: 'sine', from: 210, to: 130, lasts: 1.4, volume: 0.16 });
    },
    rub() {
      for (let i = 0; i < 4; i++) tone({ wave: 'sawtooth', from: 260 + i * 40, to: 340 + i * 40, at: i * 0.32, lasts: 0.16, volume: 0.1 });
    },
    squash() {
      tone({ wave: 'sine', from: 420, to: 90, lasts: 0.5, volume: 0.36 });
      noise(500, 1500, 0.45, 0.35);
    },
    poof: () => noise(2600, 700, 0.12, 0.3),
    nudged: () => tone({ from: 170, to: 420, lasts: 0.2, volume: 0.4 }),
    hop: () => tone({ from: 240, to: 480, lasts: 0.1, volume: 0.06 }),
    pick: () => tone({ wave: 'triangle', from: 520, to: 700, lasts: 0.08, volume: 0.22 }),
    point: () => tune([784, 1175], 0.07, 0.24),
    roundOver: () => tune([523, 659, 587, 784], 0.12, 0.24),
    win: () => tune([523, 659, 784, 659, 784, 1047], 0.13, 0.32),
    finish: () => tune([392, 440, 523], 0.17, 0.26),
  };

  return {
    play(cue: Cue) {
      if (isReady()) sounds[cue]();
    },
    /** The napkin, wiping everything away between rounds. */
    wipe() {
      if (!isReady()) return;
      noise(900, 3800, 0.5, 0.3);
      tone({ wave: 'sine', from: 520, to: 1100, at: 0.4, lasts: 0.25, volume: 0.12 });
    },
    /** Your own hop is louder than anyone else's. */
    myHop() {
      if (isReady()) tone({ from: 240, to: 520, lasts: 0.12, volume: 0.2 });
    },
  };
}
