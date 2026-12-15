import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';

export function createSounds(audio: GameAudio): (cue: Cue) => void {
  const { tone, noise, tune, isReady } = createSynth(audio);

  const play: Record<Cue, () => void> = {
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.35 }),
    go: () => tone({ wave: 'triangle', from: 880, lasts: 0.4, volume: 0.4 }),
    throw() {
      noise(900, 300, 0.18, 0.18);
      tone({ wave: 'sine', from: 300, to: 520, lasts: 0.14, volume: 0.12 });
    },
    splatMe() {
      noise(700, 120, 0.35, 0.6);
      tone({ wave: 'sine', from: 180, to: 60, lasts: 0.3, volume: 0.45 });
    },
    splatFriend() {
      noise(800, 160, 0.25, 0.3);
      tone({ wave: 'sine', from: 200, to: 80, lasts: 0.22, volume: 0.2 });
    },
    coconut() {
      tone({ wave: 'square', from: 700, to: 400, lasts: 0.12, volume: 0.18 });
      tone({ wave: 'square', from: 500, to: 300, at: 0.07, lasts: 0.12, volume: 0.15 });
    },
    out: () => tune([392, 330, 262, 196], 0.12, 0.3),
    power: () => tune([523, 659, 784, 1047], 0.06, 0.28),
    friendPower: () => tune([523, 784], 0.06, 0.08),
    storm() {
      noise(300, 1200, 2.5, 0.3);
      tone({ wave: 'sawtooth', from: 70, to: 110, lasts: 2.5, volume: 0.12 });
    },
    thunder() {
      noise(250, 60, 1.6, 0.4);
      tone({ wave: 'sawtooth', from: 60, to: 35, lasts: 1.2, volume: 0.15 });
    },
    ready: () => tone({ wave: 'triangle', from: 660, to: 990, lasts: 0.1, volume: 0.1 }),
    roundOver: () => tune([659, 523, 587], 0.13, 0.22),
    win: () => tune([523, 659, 784, 1047, 784, 1047], 0.13, 0.32),
    finish: () => tune([392, 440, 523], 0.17, 0.26),
  };

  return (cue) => {
    if (isReady()) play[cue]();
  };
}
