import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';

export function createSounds(audio: GameAudio): (cue: Cue) => void {
  const { tone, noise, tune, isReady } = createSynth(audio);

  /** Slides up like a real bubble. Each one is a little different, so they don't get boring. */
  function pop(volume: number) {
    const from = 320 + Math.random() * 180;
    tone({ from, to: from * 2.6, lasts: 0.11, volume });
  }

  const play: Record<Cue, () => void> = {
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.3 }),
    go: () => tone({ wave: 'triangle', from: 880, lasts: 0.4, volume: 0.38 }),
    pop() {
      pop(0.5);
      noise(2400, 900, 0.07, 0.25);
    },
    gold: () => tune([784, 988, 1175, 1568], 0.05, 0.28),
    friendPop: () => pop(0.1),
    friendGold: () => tune([784, 1175], 0.05, 0.08),
    win: () => tune([523, 659, 784, 1047, 784, 1047], 0.13, 0.32),
    finish: () => tune([392, 440, 523], 0.17, 0.26),
  };

  return (cue) => {
    if (isReady()) play[cue]();
  };
}
