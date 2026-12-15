import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';

export interface Sounds {
  play(cue: Cue): void;
  /** A soft footstep. */
  step(): void;
  /** A drip somewhere in the dark. */
  drip(): void;
}

export function createSounds(audio: GameAudio): Sounds {
  const { tone, noise, tune, isReady } = createSynth(audio);
  let foot = false;

  /** Something enormous and terrible… */
  function roar(volume: number, lasts: number) {
    noise(900, 140, lasts, volume);
    tone({ wave: 'sawtooth', from: 150, to: 52, lasts, volume: volume * 0.55 });
    tone({ wave: 'square', from: 76, to: 40, lasts: lasts * 0.9, volume: volume * 0.3 });
    tone({ wave: 'sawtooth', from: 210, to: 90, at: 0.05, lasts: lasts * 0.7, volume: volume * 0.25 });
  }

  const sounds: Record<Cue, () => void> = {
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.3 }),
    go: () => tone({ wave: 'triangle', from: 880, lasts: 0.4, volume: 0.36 }),
    scare() {
      roar(0.75, 0.85);
      // …that turns out to be a kitten.
      tone({ from: 700, to: 1200, at: 0.95, lasts: 0.16, volume: 0.3 });
      tone({ from: 1200, to: 780, at: 1.1, lasts: 0.34, volume: 0.3 });
    },
    friendScare() {
      roar(0.18, 0.5);
      tone({ from: 760, to: 1150, at: 0.6, lasts: 0.12, volume: 0.07 });
      tone({ from: 1150, to: 800, at: 0.72, lasts: 0.25, volume: 0.07 });
    },
    glow() {
      noise(300, 2400, 0.5, 0.18);
      tone({ from: 330, to: 990, lasts: 0.5, volume: 0.14 });
    },
    hint: () => tune([784, 988, 1175, 1568], 0.1, 0.2, 'sine'),
    win: () => tune([523, 659, 784, 1047, 784, 1047], 0.13, 0.32),
    finish: () => tune([392, 440, 523], 0.17, 0.26),
  };

  return {
    play(cue) {
      if (isReady()) sounds[cue]();
    },
    step() {
      if (!isReady()) return;
      foot = !foot;
      noise(foot ? 420 : 360, 120, 0.09, 0.14);
    },
    drip() {
      if (!isReady()) return;
      const from = 1300 + Math.random() * 700;
      tone({ from, to: from * 0.55, lasts: 0.12, volume: 0.05 });
      tone({ from: from * 0.7, to: from * 0.4, at: 0.25, lasts: 0.18, volume: 0.02 });
    },
  };
}
