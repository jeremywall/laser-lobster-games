import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';

export function createSounds(audio: GameAudio): (cue: Cue) => void {
  const { tone, noise, tune, isReady } = createSynth(audio);

  const play: Record<Cue, () => void> = {
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.3 }),
    go: () => tone({ wave: 'triangle', from: 880, lasts: 0.4, volume: 0.38 }),
    /** A wet swoosh. */
    dash() {
      noise(900, 3200, 0.22, 0.32);
      tone({ from: 260, to: 620, lasts: 0.18, volume: 0.2 });
    },
    friendDash: () => noise(900, 2600, 0.18, 0.07),
    win: () => tune([523, 659, 784, 1047, 784, 1047], 0.13, 0.32),
    finish: () => tune([392, 440, 523], 0.17, 0.26),
  };

  return (cue) => {
    if (isReady()) play[cue]();
  };
}
