import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';

/** Every sound, made in code. */
export type Cue =
  | 'putt' | 'clack' | 'plop' | 'fanfare' | 'ace' | 'splash' | 'sizzle' | 'fall' | 'boom' | 'whoosh' | 'boing' | 'ooh'
  | 'slam' | 'jump' | 'whee' | 'rumble' | 'box' | 'wall' | 'tick' | 'go' | 'win' | 'done';

export interface Sounds {
  play(cue: Cue, volume?: number): void;
  /** Call every frame with how fast your own ball is rolling, in units a second (0 when it isn't). */
  roll(speed: number): void;
  destroy(): void;
}

export function createSounds(audio: GameAudio): Sounds {
  const { context, output } = audio;
  const { tone, noise, tune, isReady } = createSynth(audio);

  // The rolling ball is a soft rumble that never stops, it just goes quiet.
  const rollVolume = new GainNode(context, { gain: 0 });
  const rollFilter = new BiquadFilterNode(context, { type: 'lowpass', frequency: 300 });
  const hiss = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const rumble = new AudioBufferSourceNode(context, { buffer: hiss, loop: true });
  rumble.connect(rollFilter).connect(rollVolume).connect(output);
  rumble.start();

  const sounds: Record<Cue, (v: number) => void> = {
    putt: (v) => {
      tone({ wave: 'triangle', from: 1400, to: 700, lasts: 0.06, volume: 0.35 * v });
      noise(3000, 1500, 0.04, 0.25 * v);
    },
    clack: (v) => {
      tone({ wave: 'square', from: 1900, to: 1200, lasts: 0.05, volume: 0.2 * v });
      tone({ wave: 'triangle', from: 2600, lasts: 0.05, volume: 0.2 * v });
    },
    wall: (v) => tone({ wave: 'triangle', from: 380, to: 220, lasts: 0.08, volume: 0.22 * v }),
    plop: (v) => {
      tone({ from: 600, to: 160, lasts: 0.15, volume: 0.45 * v });
      tone({ wave: 'triangle', from: 220, to: 120, at: 0.08, lasts: 0.12, volume: 0.25 * v });
    },
    fanfare: (v) => tune([523, 659, 784], 0.11, 0.26 * v),
    ace: (v) => {
      tune([523, 659, 784, 1047, 784, 1047, 1319], 0.1, 0.3 * v);
      noise(800, 4000, 1.2, 0.12 * v);
    },
    splash: (v) => {
      noise(2500, 300, 0.5, 0.5 * v);
      tone({ from: 900, to: 200, lasts: 0.25, volume: 0.15 * v });
    },
    sizzle: (v) => {
      noise(5000, 2500, 0.7, 0.35 * v);
      tone({ wave: 'sawtooth', from: 200, to: 90, lasts: 0.4, volume: 0.08 * v });
    },
    fall: (v) => tone({ from: 900, to: 120, lasts: 0.8, volume: 0.22 * v }),
    boom: (v) => {
      tone({ wave: 'sawtooth', from: 120, to: 35, lasts: 0.5, volume: 0.4 * v });
      noise(900, 100, 0.6, 0.6 * v);
    },
    whoosh: (v) => noise(400, 1800, 0.35, 0.35 * v),
    boing: (v) => {
      tone({ from: 220, to: 660, lasts: 0.18, volume: 0.3 * v });
      tone({ wave: 'triangle', from: 330, to: 990, at: 0.05, lasts: 0.15, volume: 0.15 * v });
    },
    // A crowd going "ooh": a falling hum through a vowel-ish filter.
    ooh: (v) => {
      for (const [f, at] of [[330, 0], [262, 0.02], [392, 0.04], [294, 0.03]] as const) {
        tone({ wave: 'triangle', from: f, to: f * 0.8, at, lasts: 0.9, volume: 0.08 * v });
      }
      noise(500, 350, 0.9, 0.15 * v);
    },
    slam: (v) => {
      tone({ from: 90, to: 40, lasts: 0.4, volume: 0.5 * v });
      noise(1500, 200, 0.5, 0.4 * v);
    },
    jump: (v) => tone({ from: 200, to: 900, lasts: 0.3, volume: 0.3 * v }),
    whee: (v) => tone({ wave: 'triangle', from: 400, to: 1200, lasts: 0.6, volume: 0.2 * v }),
    rumble: (v) => {
      tone({ wave: 'sawtooth', from: 60, to: 40, lasts: 1.2, volume: 0.25 * v });
      noise(300, 80, 1.5, 0.35 * v);
    },
    box: (v) => tune([784, 988, 1175, 1568], 0.06, 0.2 * v),
    tick: (v) => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.3 * v }),
    go: (v) => tone({ wave: 'triangle', from: 880, lasts: 0.4, volume: 0.35 * v }),
    win: (v) => tune([523, 659, 784, 1047, 784, 1047], 0.13, 0.32 * v),
    done: (v) => tune([392, 440, 523], 0.17, 0.26 * v),
  };

  return {
    play(cue, volume = 1) {
      if (isReady() && volume > 0.02) sounds[cue](Math.min(1, volume));
    },
    roll(speed) {
      const now = context.currentTime;
      const s = Math.min(1, speed / 15);
      rollVolume.gain.setTargetAtTime(speed > 0.3 ? 0.04 + s * 0.12 : 0, now, 0.06);
      rollFilter.frequency.setTargetAtTime(180 + s * 500, now, 0.06);
    },
    destroy() {
      rumble.stop();
      rollVolume.disconnect();
    },
  };
}
