import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';
import { BOOST_SPEED } from './tuning.ts';

export interface Engine {
  /** How fast you're going, 0 when there's nothing to hear. */
  speed: number;
  running: boolean;
  /** Whether the blades are chewing through fresh grass, 0 to 1. */
  cutting: number;
  drifting: boolean;
}

/** One-off noises, and the mower's engine, which never stops. */
export function createSounds(audio: GameAudio) {
  const { tone, noise, tune, isReady } = createSynth(audio);
  const { context, output } = audio;

  const cues: Record<Cue, () => void> = {
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.35 }),
    go: () => tone({ wave: 'triangle', from: 880, lasts: 0.45, volume: 0.4 }),
    bump() {
      noise(900, 120, 0.16, 0.4);
      tone({ wave: 'square', from: 170, to: 70, lasts: 0.14, volume: 0.2 });
    },
    splash() {
      noise(1800, 300, 0.7, 0.5);
      [420, 520, 640].forEach((from, i) => tone({ from, to: from * 1.7, at: 0.35 + i * 0.16, lasts: 0.12, volume: 0.16 }));
    },
    splashFar: () => noise(1500, 300, 0.5, 0.14),
    snip() {
      noise(3000, 5000, 0.07, 0.35);
      tune([659, 988], 0.08, 0.22);
    },
    charged: () => tone({ wave: 'triangle', from: 700, to: 1050, lasts: 0.12, volume: 0.2 }),
    boost() {
      noise(300, 2200, 0.6, 0.32);
      tone({ wave: 'sawtooth', from: 150, to: 600, lasts: 0.5, volume: 0.13 });
    },
    storm() {
      noise(200, 1400, 1.8, 0.5);
      tone({ from: 90, to: 700, lasts: 1.6, volume: 0.22 });
      tone({ wave: 'triangle', from: 1400, to: 160, at: 0.3, lasts: 2.2, volume: 0.1 });
    },
    arrive() {
      noise(1600, 200, 0.4, 0.35);
      tune([392, 587, 784], 0.07, 0.22);
    },
    pick() {
      noise(1200, 500, 0.08, 0.25);
      tone({ wave: 'triangle', from: 520, to: 780, lasts: 0.12, volume: 0.22 });
    },
    page: () => noise(900, 4200, 0.28, 0.3),
    grab: () => tune([784, 1175], 0.06, 0.2),
    spray() {
      noise(900, 3600, 0.7, 0.42);
      noise(2600, 700, 0.5, 0.2);
    },
    ouch() {
      noise(700, 200, 0.2, 0.35);
      tone({ wave: 'triangle', from: 520, to: 130, lasts: 0.55, volume: 0.28 });
    },
    gotcha: () => tune([988, 1319], 0.07, 0.2),
    // A boost box bursting, and then a rising note for what was inside, with more fuss the better it is.
    pop() {
      noise(2400, 700, 0.09, 0.4);
      tone({ wave: 'triangle', from: 320, to: 900, lasts: 0.09, volume: 0.3 });
    },
    putt: () => tone({ wave: 'triangle', from: 440, to: 740, at: 0.06, lasts: 0.22, volume: 0.24 }),
    turbo() {
      noise(300, 2000, 0.5, 0.24);
      tone({ wave: 'triangle', from: 440, to: 1100, at: 0.06, lasts: 0.35, volume: 0.26 });
    },
    mega() {
      noise(300, 2800, 0.9, 0.34);
      tune([523, 659, 784, 1047], 0.07, 0.24);
      tone({ wave: 'sawtooth', from: 150, to: 900, lasts: 0.8, volume: 0.13 });
    },
    rocket() {
      noise(200, 3600, 1.5, 0.45);
      tune([523, 659, 784, 1047, 1319, 1568], 0.07, 0.26);
      tone({ wave: 'sawtooth', from: 90, to: 1300, lasts: 1.4, volume: 0.16 });
      tone({ from: 60, to: 120, lasts: 1.2, volume: 0.3 });
    },
    egg() {
      tone({ from: 300, to: 180, lasts: 0.12, volume: 0.3 });
      tone({ wave: 'triangle', from: 1300, to: 1900, at: 0.9, lasts: 0.1, volume: 0.14 });
    },
    lance() {
      tune([523, 523, 784], 0.09, 0.25);
      noise(300, 1800, 0.5, 0.25);
    },
    lasso() {
      noise(700, 2600, 0.3, 0.3);
      tone({ wave: 'triangle', from: 260, to: 620, lasts: 0.28, volume: 0.2 });
    },
    hose: () => noise(3200, 1500, 1, 0.3),
    hover() {
      tone({ from: 180, to: 900, lasts: 0.8, volume: 0.24 });
      tone({ wave: 'triangle', from: 360, to: 1350, lasts: 0.8, volume: 0.12 });
    },
    finish: () => tune([523, 659, 784, 1047], 0.11, 0.3),
    win: () => tune([523, 523, 523, 659, 784, 659, 784, 1047], 0.13, 0.32),
    lose: () => tune([392, 440, 523], 0.17, 0.26),
  };

  // The engine: two buzzing notes through a muffler, puttering at idle and whining flat out.
  const start = context.currentTime;
  const volume = new GainNode(context, { gain: 0 });
  const muffler = new BiquadFilterNode(context, { type: 'lowpass', frequency: 400, Q: 1 });
  const low = new OscillatorNode(context, { type: 'sawtooth', frequency: 48 });
  const high = new OscillatorNode(context, { type: 'square', frequency: 72 });
  const highVolume = new GainNode(context, { gain: 0.35 });
  low.connect(muffler);
  high.connect(highVolume).connect(muffler);
  muffler.connect(volume).connect(output);
  // The blades: a hiss that only comes on in long grass.
  const hiss = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const grass = new AudioBufferSourceNode(context, { buffer: hiss, loop: true });
  const grassTone = new BiquadFilterNode(context, { type: 'bandpass', frequency: 2600, Q: 0.8 });
  const grassVolume = new GainNode(context, { gain: 0 });
  grass.connect(grassTone).connect(grassVolume).connect(output);
  for (const source of [low, high, grass]) source.start(start);

  return {
    play(cue: Cue) {
      if (isReady()) cues[cue]();
    },
    /** Call every frame. */
    engine({ speed, running, cutting, drifting }: Engine) {
      if (!isReady()) return;
      const now = context.currentTime;
      const share = Math.min(1, Math.abs(speed) / BOOST_SPEED);
      const pitch = 46 + share * 88 + (drifting ? 14 : 0);
      low.frequency.setTargetAtTime(pitch, now, 0.06);
      high.frequency.setTargetAtTime(pitch * 1.51, now, 0.06);
      muffler.frequency.setTargetAtTime(320 + share * 900, now, 0.08);
      volume.gain.setTargetAtTime(running ? 0.055 + share * 0.035 : 0, now, 0.08);
      grassVolume.gain.setTargetAtTime(running ? cutting * 0.09 : 0, now, 0.05);
      grassTone.frequency.setTargetAtTime(drifting ? 1500 : 2600, now, 0.05);
    },
    destroy() {
      for (const source of [low, high, grass]) {
        source.stop();
        source.disconnect();
      }
      volume.disconnect();
      grassVolume.disconnect();
    },
  };
}
