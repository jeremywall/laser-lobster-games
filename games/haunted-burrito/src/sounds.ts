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
    /** Your own hop is louder than anyone else's. */
    myHop() {
      if (isReady()) tone({ from: 240, to: 520, lasts: 0.12, volume: 0.2 });
    },
  };
}
