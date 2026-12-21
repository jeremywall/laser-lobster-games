import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';

export interface Sounds {
  play(cue: Cue): void;
}

export function createSounds(audio: GameAudio): Sounds {
  const { tone, noise, tune, isReady } = createSynth(audio);

  const sounds: Record<Cue, () => void> = {
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.3 }),
    go: () => tone({ wave: 'triangle', from: 660, lasts: 0.4, volume: 0.3 }),
    // A soft scuff on the museum floor.
    step: () => noise(700, 300, 0.07, 0.12),
    // The guard's heavier boots, heard by statues nearby.
    guardStep() {
      noise(380, 160, 0.1, 0.16);
      tone({ from: 90, to: 60, lasts: 0.08, volume: 0.12 });
    },
    // Caught in the light: a camera-flash zap and a stony thud.
    caught() {
      noise(3000, 900, 0.18, 0.25);
      tone({ wave: 'square', from: 330, lasts: 0.12, volume: 0.12 });
      tone({ wave: 'square', from: 220, at: 0.1, lasts: 0.3, volume: 0.12 });
    },
    caughtMe() {
      noise(3600, 700, 0.3, 0.4);
      tone({ wave: 'square', from: 392, to: 130, lasts: 0.6, volume: 0.18 });
    },
    // The museum's alarm: a siren going up and down twice.
    alarm() {
      for (let i = 0; i < 4; i++) tone({ wave: 'sawtooth', from: i % 2 ? 880 : 660, at: i * 0.22, lasts: 0.24, volume: 0.1 });
    },
    drop: () => tone({ from: 520, to: 260, lasts: 0.2, volume: 0.22 }),
    win: () => tune([523, 659, 784, 1047, 784, 1047], 0.13, 0.32),
    finish: () => tune([392, 440, 523], 0.17, 0.26),
  };

  return {
    play(cue) {
      if (isReady()) sounds[cue]();
    },
  };
}
