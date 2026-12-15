import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';

export interface Sounds {
  play(cue: Cue): void;
  /** Call this often with your motorcycle's speed from 0 to 1, or null when you aren't on one. */
  engine(speed: number | null): void;
  destroy(): void;
}

export function createSounds(audio: GameAudio): Sounds {
  const { context, output } = audio;
  const { tone, noise, tune, isReady } = createSynth(audio);

  // The engine never stops, it just goes silent, so it can purr smoothly.
  const engineVolume = new GainNode(context, { gain: 0 });
  const muffle = new BiquadFilterNode(context, { type: 'lowpass', frequency: 420 });
  const motors = [1, 1.51].map((ratio) => {
    const motor = new OscillatorNode(context, { type: 'sawtooth', frequency: 45 * ratio });
    motor.connect(muffle);
    motor.start();
    return { motor, ratio };
  });
  muffle.connect(engineVolume).connect(output);

  const sounds: Record<Cue, () => void> = {
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.3 }),
    go: () => tone({ wave: 'triangle', from: 880, lasts: 0.4, volume: 0.38 }),
    // Someone got caught: two low notes going down.
    tag() {
      tone({ wave: 'square', from: 330, lasts: 0.12, volume: 0.14 });
      tone({ wave: 'square', from: 220, at: 0.1, lasts: 0.3, volume: 0.14 });
    },
    jump: () => tone({ from: 260, to: 560, lasts: 0.18, volume: 0.28 }),
    swing: () => noise(500, 2200, 0.16, 0.3),
    fly() {
      noise(1400, 200, 0.25, 0.6);
      tone({ from: 300, to: 1150, lasts: 0.8, volume: 0.3 });
    },
    friendFly() {
      noise(1200, 250, 0.16, 0.2);
      tone({ from: 320, to: 900, lasts: 0.4, volume: 0.08 });
    },
    land() {
      tone({ from: 170, to: 55, lasts: 0.22, volume: 0.5 });
      tune([1047, 1319, 1047, 1319], 0.1, 0.07, 'sine');
    },
    hopOn: () => tune([262, 392], 0.07, 0.25),
    hopOff: () => tune([392, 262], 0.07, 0.22),
    honk() {
      tone({ wave: 'square', from: 392, lasts: 0.35, volume: 0.1 });
      tone({ wave: 'square', from: 494, lasts: 0.35, volume: 0.1 });
    },
    win: () => tune([523, 659, 784, 1047, 784, 1047], 0.13, 0.32),
    finish: () => tune([392, 440, 523], 0.17, 0.26),
  };

  return {
    play(cue) {
      if (isReady()) sounds[cue]();
    },
    engine(speed) {
      const now = context.currentTime;
      engineVolume.gain.setTargetAtTime(speed === null ? 0 : 0.07 + speed * 0.06, now, 0.08);
      for (const { motor, ratio } of motors) {
        motor.frequency.setTargetAtTime((45 + (speed ?? 0) * 95) * ratio, now, 0.08);
      }
    },
    destroy() {
      for (const { motor } of motors) motor.stop();
      engineVolume.disconnect();
    },
  };
}
