import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';

export interface Sounds {
  /** `loud` from 0 to 1 turns it down, for sounds further away. */
  play(cue: Cue, loud?: number): void;
}

export function createSounds(audio: GameAudio): Sounds {
  const { tone, noise, tune, isReady } = createSynth(audio);

  const sounds: Record<Cue, (loud: number) => void> = {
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
    // A statue shoved: a stony thump and a grunt of a whoosh.
    shove() {
      tone({ from: 120, to: 55, lasts: 0.22, volume: 0.3 });
      noise(900, 250, 0.2, 0.22);
    },
    // The flashlight's switch.
    click() {
      tone({ wave: 'square', from: 2400, lasts: 0.025, volume: 0.12 });
      tone({ wave: 'square', from: 1600, at: 0.04, lasts: 0.02, volume: 0.08 });
    },
    // A statue's stone base grinding on the floor, faint, heard by the guard nearby.
    scrape: (loud) => noise(1800, 600, 0.22, 0.1 * loud),
    // A loose floorboard under someone's foot: a slow groan, a little different each time.
    creak(loud) {
      const pitch = 150 + Math.random() * 60;
      tone({ wave: 'sawtooth', from: pitch, to: pitch * 1.7, lasts: 0.22, volume: 0.05 * loud });
      tone({ wave: 'sawtooth', from: pitch * 1.6, to: pitch * 1.15, at: 0.2, lasts: 0.26, volume: 0.045 * loud });
      noise(900, 1500, 0.3, 0.05 * loud);
    },
    // Picking a statue: a tap of the chisel.
    pick() {
      tone({ from: 1250, to: 900, lasts: 0.07, volume: 0.16 });
      noise(2600, 1500, 0.06, 0.12);
    },
    drop: () => tone({ from: 520, to: 260, lasts: 0.2, volume: 0.22 }),
    win: () => tune([523, 659, 784, 1047, 784, 1047], 0.13, 0.32),
    finish: () => tune([392, 440, 523], 0.17, 0.26),
  };

  return {
    play(cue, loud = 1) {
      if (isReady() && loud > 0) sounds[cue](Math.min(1, loud));
    },
  };
}
