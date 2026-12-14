import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';

export function createSounds(audio: GameAudio): (cue: Cue) => void {
  const { tone, noise, tune, isReady } = createSynth(audio);

  const play: Record<Cue, () => void> = {
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.35 }),
    go: () => tone({ wave: 'triangle', from: 880, lasts: 0.4, volume: 0.4 }),
    warn: () => tone({ from: 520, to: 780, lasts: 0.16, volume: 0.12 }),
    laser() {
      tone({ wave: 'sawtooth', from: 1500, to: 180, lasts: 0.32, volume: 0.16 });
      tone({ wave: 'square', from: 760, to: 90, lasts: 0.28, volume: 0.07 });
    },
    sweep() {
      tone({ wave: 'sawtooth', from: 110, to: 190, lasts: 2.2, volume: 0.13 });
      noise(500, 1600, 2.2, 0.16);
    },
    zapMe() {
      noise(3000, 250, 0.6, 0.6);
      tone({ wave: 'sawtooth', from: 620, to: 55, lasts: 0.7, volume: 0.3 });
    },
    zapFriend() {
      noise(2600, 500, 0.3, 0.3);
      tone({ wave: 'square', from: 420, to: 110, lasts: 0.3, volume: 0.09 });
    },
    power: () => tune([523, 659, 784, 1047], 0.06, 0.28),
    friendPower: () => tune([523, 784], 0.06, 0.08),
    shield() {
      tone({ from: 1900, to: 1250, lasts: 0.45, volume: 0.2 });
      tone({ from: 2650, to: 1700, at: 0.03, lasts: 0.35, volume: 0.12 });
    },
    bump: () => tone({ from: 150, to: 420, lasts: 0.22, volume: 0.45 }),
    roundOver: () => tune([659, 523, 587], 0.13, 0.22),
    win: () => tune([523, 659, 784, 1047, 784, 1047], 0.13, 0.32),
    finish: () => tune([392, 440, 523], 0.17, 0.26),
  };

  return (cue) => {
    if (isReady()) play[cue]();
  };
}
