import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';

/** Every sound, made in code. */
export type Cue =
  | 'shot' | 'clack' | 'cushion' | 'pocket' | 'rattle' | 'pop' | 'cheer' | 'trombone' | 'power' | 'tick' | 'buzzer'
  | 'break' | 'sudden' | 'ready';

export interface Sounds {
  /** `volume` 0 to 1; for clacks and cushions, louder the harder the hit. */
  play(cue: Cue, volume?: number): void;
  destroy(): void;
}

export function createSounds(audio: GameAudio): Sounds {
  const { tone, noise, tune, isReady } = createSynth(audio);

  const sounds: Record<Cue, (v: number) => void> = {
    // The cue-less "shot": a soft knock as your ball sets off.
    shot: (v) => {
      tone({ wave: 'triangle', from: 900, to: 500, lasts: 0.05, volume: 0.25 * v });
      noise(2500, 1200, 0.04, 0.15 * v);
    },
    // Two balls: a bright, short clack.
    clack: (v) => {
      tone({ wave: 'square', from: 2300, to: 1500, lasts: 0.035, volume: 0.16 * v });
      tone({ wave: 'triangle', from: 3200, to: 2600, lasts: 0.05, volume: 0.22 * v });
      noise(5000, 3000, 0.03, 0.12 * v);
    },
    // Off a cushion: a dull, rubbery thud.
    cushion: (v) => {
      tone({ from: 160, to: 90, lasts: 0.1, volume: 0.35 * v });
      noise(500, 200, 0.06, 0.12 * v);
    },
    // Into a pocket: a rumble down the hole, then the drop.
    pocket: (v) => {
      noise(700, 150, 0.35, 0.3 * v);
      tone({ wave: 'triangle', from: 260, to: 120, lasts: 0.3, volume: 0.22 * v });
      tone({ from: 110, to: 55, at: 0.28, lasts: 0.18, volume: 0.45 * v });
    },
    // Off the pocket's jaws.
    rattle: (v) => {
      tone({ wave: 'square', from: 700, to: 500, lasts: 0.04, volume: 0.12 * v });
      tone({ wave: 'square', from: 650, to: 450, at: 0.06, lasts: 0.04, volume: 0.1 * v });
    },
    // A ball back on the table.
    pop: (v) => {
      tone({ from: 300, to: 1200, lasts: 0.08, volume: 0.3 * v });
      tone({ wave: 'triangle', from: 1400, lasts: 0.06, at: 0.06, volume: 0.15 * v });
    },
    // A knock-in: a little cheer, a crowd's "yay" and a bright arpeggio.
    cheer: (v) => {
      noise(1200, 2400, 0.6, 0.18 * v);
      tune([659, 784, 1047], 0.08, 0.22 * v);
    },
    // An own goal: a sad trombone, wah wah wah wahhh.
    trombone: (v) => {
      [[392, 0], [370, 0.32], [349, 0.64]].forEach(([f, at]) => {
        tone({ wave: 'sawtooth', from: f!, to: f! * 0.97, at: at!, lasts: 0.3, volume: 0.1 * v });
      });
      tone({ wave: 'sawtooth', from: 330, to: 300, at: 0.96, lasts: 0.9, volume: 0.1 * v });
    },
    power: (v) => tune([784, 988, 1175, 1568], 0.06, 0.2 * v),
    tick: (v) => tone({ wave: 'triangle', from: 1000, lasts: 0.06, volume: 0.3 * v }),
    buzzer: (v) => {
      tone({ wave: 'sawtooth', from: 180, lasts: 0.9, volume: 0.22 * v });
      tone({ wave: 'square', from: 182, lasts: 0.9, volume: 0.1 * v });
    },
    // "Break!": the rack splits.
    break: (v) => {
      tone({ wave: 'triangle', from: 880, lasts: 0.3, volume: 0.3 * v });
      noise(4000, 2000, 0.15, 0.2 * v);
    },
    // Sudden Pockets: a quick alarm.
    sudden: (v) => tune([880, 660, 880, 660], 0.12, 0.2 * v, 'square'),
    // Your ball is ready again: a tiny blip.
    ready: (v) => tone({ wave: 'triangle', from: 1300, to: 1700, lasts: 0.07, volume: 0.12 * v }),
  };

  return {
    play(cue, volume = 1) {
      if (isReady() && volume > 0.02) sounds[cue](Math.min(1, volume));
    },
    destroy() {},
  };
}
