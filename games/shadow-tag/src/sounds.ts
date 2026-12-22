import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';

export function createSounds(audio: GameAudio) {
  const { tone, noise, tune, isReady } = createSynth(audio);

  const sounds: Record<Cue, () => void> = {
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.3 }),
    go: () => tone({ wave: 'triangle', from: 660, lasts: 0.4, volume: 0.3 }),
    // Your feet hitting the ground, and other people's, quieter.
    stomp() {
      tone({ from: 150, to: 50, lasts: 0.16, volume: 0.35 });
      noise(500, 180, 0.12, 0.2);
    },
    stompFar: () => tone({ from: 130, to: 50, lasts: 0.12, volume: 0.1 }),
    // You stomped a shadow: a bright double ding.
    hit() {
      tone({ wave: 'triangle', from: 784, lasts: 0.12, volume: 0.32 });
      tone({ wave: 'triangle', from: 1175, at: 0.08, lasts: 0.28, volume: 0.32 });
    },
    // Someone else did.
    hitFar: () => tone({ wave: 'triangle', from: 620, to: 740, lasts: 0.12, volume: 0.1 }),
    // Your shadow got stomped: a wobbly slide down.
    stumble() {
      tone({ wave: 'square', from: 420, to: 140, lasts: 0.4, volume: 0.14 });
      tone({ wave: 'sine', from: 300, to: 90, at: 0.05, lasts: 0.42, volume: 0.25 });
    },
    // Shade time nearly gone, then gone, then all back.
    shadeLow() {
      for (const at of [0, 0.16, 0.32]) tone({ wave: 'square', from: 880, at, lasts: 0.09, volume: 0.1 });
    },
    shadeOut: () => tone({ wave: 'sawtooth', from: 660, to: 220, lasts: 0.35, volume: 0.14 }),
    shadeBack: () => tone({ wave: 'sine', from: 520, to: 780, lasts: 0.18, volume: 0.16 }),
    // A power-up appears, you take it, someone else does, their Stretch gets your shadow, and yours wears off.
    powerUp: () => tune([1047, 1319], 0.09, 0.12),
    power: () => tune([523, 659, 784, 1047], 0.07, 0.28),
    powerFar: () => tune([523, 659], 0.08, 0.1),
    stretched: () => tone({ wave: 'sine', from: 180, to: 520, lasts: 0.5, volume: 0.24 }),
    powerEnd: () => tune([784, 587], 0.1, 0.16),
    // A cloud on its way, a hush as it covers the sun, and the sun coming back.
    cloudComing() {
      noise(300, 900, 1.6, 0.3);
      tune([659, 523], 0.16, 0.16, 'sine');
    },
    cloudOver() {
      noise(900, 250, 0.9, 0.25);
      tone({ wave: 'sine', from: 392, to: 196, lasts: 0.6, volume: 0.2 });
    },
    cloudGone: () => tune([523, 659, 988], 0.07, 0.18),
    win: () => tune([523, 659, 784, 1047, 784, 1047], 0.13, 0.32),
    finish: () => tune([392, 440, 523], 0.17, 0.26),
  };

  return {
    play(cue: Cue) {
      if (isReady()) sounds[cue]();
    },
  };
}
