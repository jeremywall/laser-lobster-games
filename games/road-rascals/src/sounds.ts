import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';

export function createSounds(audio: GameAudio): (cue: Cue) => void {
  const { tone, noise, tune, isReady } = createSynth(audio);

  const play: Record<Cue, () => void> = {
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.35 }),
    go: () => tone({ wave: 'triangle', from: 880, lasts: 0.45, volume: 0.4 }),
    item: () => tune([660, 880, 1100], 0.05, 0.25),
    boost() {
      noise(300, 2200, 0.6, 0.35);
      tone({ wave: 'sawtooth', from: 150, to: 600, lasts: 0.5, volume: 0.15 });
    },
    shield: () => tune([523, 784, 1047], 0.07, 0.25, 'sine'),
    drop: () => tone({ wave: 'square', from: 400, to: 200, lasts: 0.12, volume: 0.18 }),
    slip() {
      tone({ wave: 'sine', from: 900, to: 150, lasts: 0.7, volume: 0.35 });
      noise(1500, 300, 0.5, 0.25);
    },
    bump() {
      noise(900, 120, 0.16, 0.4);
      tone({ wave: 'square', from: 170, to: 70, lasts: 0.14, volume: 0.22 });
    },
    lap: () => tune([523, 659, 784], 0.08, 0.25),
    finish: () => tune([392, 440, 523], 0.17, 0.26),
    win: () => tune([523, 659, 784, 1047, 784, 1047], 0.13, 0.32),
  };

  return (cue) => {
    if (isReady()) play[cue]();
  };
}
