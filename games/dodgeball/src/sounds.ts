import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';

/** All made in code, with the SDK's synth. */
export function createSounds(audio: GameAudio): (cue: Cue, volume?: number) => void {
  const { tone, noise, tune, isReady } = createSynth(audio);

  /** A crowd: a few wide bands of noise, swelling and fading. */
  const crowd = (v: number, lasts: number, bands: number[]) => {
    for (const [i, f] of bands.entries()) noise(f, f * 1.25, lasts - i * 0.1, (0.2 / (i + 1)) * v);
  };

  const play: Record<Cue, (v: number) => void> = {
    tick: (v) => tone({ wave: 'triangle', from: 520, lasts: 0.12, volume: 0.3 * v }),
    // A referee's pea whistle: a warbling high note.
    whistle(v) {
      tone({ wave: 'sine', from: 2700, to: 2550, lasts: 0.3, volume: 0.17 * v });
      tone({ wave: 'sine', from: 2760, to: 2600, lasts: 0.3, volume: 0.08 * v });
    },
    longWhistle(v) {
      tone({ wave: 'sine', from: 2700, to: 2620, lasts: 0.75, volume: 0.18 * v });
      tone({ wave: 'sine', from: 2770, to: 2680, lasts: 0.75, volume: 0.08 * v });
    },
    doubleWhistle(v) {
      tone({ wave: 'sine', from: 2700, to: 2600, lasts: 0.16, volume: 0.17 * v });
      tone({ wave: 'sine', from: 2700, to: 2600, at: 0.22, lasts: 0.2, volume: 0.17 * v });
    },
    // Rubbery: a low boing that bends down.
    bounce(v) {
      tone({ wave: 'sine', from: 210, to: 90, lasts: 0.16, volume: 0.4 * v });
      tone({ wave: 'triangle', from: 420, to: 260, lasts: 0.07, volume: 0.08 * v });
    },
    throw: (v) => noise(1400, 500, 0.16, 0.16 * v),
    // A fastball tearing through the air.
    whoosh(v) {
      noise(500, 3400, 0.32, 0.32 * v);
      tone({ wave: 'sawtooth', from: 180, to: 520, lasts: 0.25, volume: 0.05 * v });
    },
    // A big rubbery smack.
    smack(v) {
      noise(2600, 500, 0.12, 0.6 * v);
      tone({ wave: 'sine', from: 160, to: 55, lasts: 0.22, volume: 0.55 * v });
      tone({ wave: 'square', from: 330, to: 140, lasts: 0.08, volume: 0.1 * v });
    },
    // A satisfying thwump into the arms.
    thwump(v) {
      tone({ wave: 'sine', from: 120, to: 60, lasts: 0.25, volume: 0.6 * v });
      noise(400, 150, 0.18, 0.35 * v);
    },
    thunk(v) {
      tone({ wave: 'sine', from: 260, to: 120, lasts: 0.12, volume: 0.35 * v });
      noise(1200, 400, 0.06, 0.2 * v);
    },
    // "Ooooh": a crowd's voices sliding down.
    ooh(v) {
      for (const [i, f] of [330, 392, 466, 523].entries()) {
        tone({ wave: 'triangle', from: f * 1.05, to: f * 0.82, at: i * 0.02, lasts: 0.9, volume: 0.05 * v });
      }
      noise(600, 450, 0.8, 0.08 * v);
    },
    roar: (v) => crowd(v, 1.4, [700, 1300, 2100]),
    // "You're back!": a happy rising tune and a little cheer.
    cheer(v) {
      tune([523, 659, 784], 0.08, 0.2 * v);
      crowd(v * 0.7, 0.8, [900, 1600]);
    },
    buzzer(v) {
      tone({ wave: 'sawtooth', from: 196, lasts: 0.8, volume: 0.2 * v });
      tone({ wave: 'square', from: 198, lasts: 0.8, volume: 0.08 * v });
    },
    win: (v) => tune([523, 659, 784, 1047, 784, 1047], 0.13, 0.32 * v),
    lose: (v) => tune([392, 349, 294], 0.2, 0.25 * v),
  };

  return (cue, volume = 1) => {
    if (isReady()) play[cue](volume);
  };
}
