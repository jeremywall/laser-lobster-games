import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';

/** All made in code, with the SDK's synth. */
export function createSounds(audio: GameAudio): (cue: Cue, volume?: number) => void {
  const { tone, noise, tune, isReady } = createSynth(audio);

  const play: Record<Cue, (v: number) => void> = {
    tick: (v) => tone({ wave: 'triangle', from: 520, lasts: 0.12, volume: 0.3 * v }),
    tipoff: (v) => tone({ wave: 'triangle', from: 880, lasts: 0.4, volume: 0.35 * v }),
    bounce(v) {
      tone({ wave: 'sine', from: 150, to: 60, lasts: 0.12, volume: 0.45 * v });
      noise(500, 200, 0.05, 0.15 * v);
    },
    squeak: (v) => tone({ wave: 'square', from: 2300 + Math.random() * 600, to: 3100, lasts: 0.07, volume: 0.05 * v }),
    // Clean through the net: a soft rush of air.
    swish: (v) => noise(5200, 2500, 0.35, 0.35 * v),
    make(v) {
      tone({ wave: 'triangle', from: 620, lasts: 0.12, volume: 0.12 * v });
      noise(4200, 2200, 0.3, 0.25 * v);
    },
    clank(v) {
      tone({ wave: 'square', from: 410, to: 380, lasts: 0.22, volume: 0.12 * v });
      tone({ wave: 'triangle', from: 1280, to: 1180, lasts: 0.3, volume: 0.1 * v });
      noise(2000, 900, 0.1, 0.2 * v);
    },
    // A big rim rattle.
    dunk(v) {
      for (let i = 0; i < 5; i++) tone({ wave: 'square', from: 330 + i * 37, to: 300, at: i * 0.045, lasts: 0.12, volume: 0.1 * v });
      noise(900, 150, 0.45, 0.4 * v);
      tone({ wave: 'sine', from: 90, to: 45, lasts: 0.35, volume: 0.4 * v });
    },
    block(v) {
      noise(1200, 300, 0.15, 0.45 * v);
      tone({ wave: 'square', from: 220, to: 110, lasts: 0.12, volume: 0.15 * v });
    },
    steal: (v) => tune([700, 980], 0.06, 0.2 * v, 'square'),
    swipe: (v) => noise(2600, 900, 0.12, 0.18 * v),
    // On fire: a whoosh, rising.
    fire(v) {
      noise(300, 3600, 0.7, 0.4 * v);
      tone({ wave: 'sawtooth', from: 160, to: 640, lasts: 0.6, volume: 0.12 * v });
    },
    // A short crowd roar: a wide band of noise swelling and fading.
    roar(v) {
      noise(700, 1100, 1.1, 0.22 * v);
      noise(1500, 1900, 0.9, 0.12 * v);
    },
    buzzer: (v) => {
      tone({ wave: 'sawtooth', from: 196, lasts: 0.9, volume: 0.22 * v });
      tone({ wave: 'square', from: 198, lasts: 0.9, volume: 0.1 * v });
    },
    whistle: (v) => tone({ wave: 'sine', from: 2600, to: 2500, lasts: 0.35, volume: 0.18 * v }),
    pass: (v) => noise(1800, 600, 0.12, 0.12 * v),
    catch: (v) => tone({ wave: 'sine', from: 220, to: 120, lasts: 0.06, volume: 0.2 * v }),
    jump: (v) => tone({ wave: 'sine', from: 300, to: 600, lasts: 0.15, volume: 0.12 * v }),
    spin: (v) => noise(600, 2400, 0.3, 0.2 * v),
    win: (v) => tune([523, 659, 784, 1047, 784, 1047], 0.13, 0.32 * v),
    lose: (v) => tune([392, 349, 294], 0.2, 0.25 * v),
  };

  return (cue, volume = 1) => {
    if (isReady()) play[cue](volume);
  };
}
