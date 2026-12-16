import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';

export function createSounds(audio: GameAudio): (cue: Cue) => void {
  const { tone, noise, tune, isReady } = createSynth(audio);

  const play: Record<Cue, () => void> = {
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.35 }),
    go: () => tone({ wave: 'triangle', from: 880, lasts: 0.4, volume: 0.4 }),
    shove() {
      noise(900, 2600, 0.22, 0.3);
      tone({ from: 220, to: 520, lasts: 0.18, volume: 0.25 });
    },
    friendShove: () => noise(900, 2400, 0.18, 0.08),
    bump: () => tone({ from: 160, to: 70, lasts: 0.18, volume: 0.45 }),
    splashMe() {
      noise(2400, 300, 0.7, 0.55);
      tone({ from: 600, to: 120, lasts: 0.5, volume: 0.25 });
    },
    splash: () => noise(2000, 400, 0.45, 0.28),
    roundWin: () => tune([659, 784, 1047], 0.12, 0.3),
    roundOver: () => tune([659, 523, 587], 0.13, 0.22),
    win: () => tune([523, 659, 784, 1047, 784, 1047], 0.13, 0.32),
    finish: () => tune([392, 440, 523], 0.17, 0.26),
  };

  return (cue) => {
    if (isReady()) play[cue]();
  };
}
