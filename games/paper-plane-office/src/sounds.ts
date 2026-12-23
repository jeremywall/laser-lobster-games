import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';

/** One-off noises, and the air past your wings, the air you're riding in and the hum of the office, which never stop. */
export function createSounds(audio: GameAudio) {
  const { tone, noise, tune, isReady } = createSynth(audio);
  const { context, output } = audio;

  /** Paper being scrunched or torn: a few quick crackles. */
  function crackle(times: number, volume: number, pitch = 1) {
    for (let i = 0; i < times; i++) setTimeout(() => { if (isReady()) noise((2600 + Math.random() * 1800) * pitch, 900 * pitch, 0.05 + Math.random() * 0.05, volume); }, i * 42);
  }

  const cues: Record<Cue, () => void> = {
    crumple() {
      crackle(6, 0.4, 0.8);
      noise(900, 350, 0.18, 0.3);
    },
    tape() {
      // Pulled off the roll, and then patted down.
      noise(1700, 4600, 0.24, 0.3);
      tune([880, 1175], 0.07, 0.2);
    },
    splash() {
      noise(1400, 300, 0.3, 0.38);
      tone({ wave: 'sine', from: 520, to: 180, lasts: 0.22, volume: 0.26 });
      tone({ wave: 'sine', from: 380, to: 640, at: 0.16, lasts: 0.1, volume: 0.16 });
    },
    dry: () => noise(5200, 3600, 0.5, 0.16),
    sheet: () => noise(3200, 700, 0.13, 0.4),
    switchOn() {
      tone({ wave: 'square', from: 300, lasts: 0.04, volume: 0.13 });
      tone({ wave: 'triangle', from: 220, to: 560, at: 0.05, lasts: 0.4, volume: 0.22 });
    },
    switchOff() {
      tone({ wave: 'square', from: 300, lasts: 0.04, volume: 0.13 });
      tone({ wave: 'triangle', from: 520, to: 160, at: 0.05, lasts: 0.45, volume: 0.22 });
    },
    find() {
      noise(700, 1500, 0.12, 0.2);
      tune([698, 880, 1047], 0.06, 0.24);
    },
    empty: () => tone({ wave: 'triangle', from: 300, to: 200, lasts: 0.2, volume: 0.2 }),
    throw: () => noise(900, 3000, 0.2, 0.32),
    throwFar: () => noise(900, 2600, 0.15, 0.04),
    nobody: () => tone({ wave: 'triangle', from: 240, lasts: 0.1, volume: 0.2 }),
    stuck() {
      noise(1700, 350, 0.08, 0.5);
      tone({ wave: 'sine', from: 260, to: 170, lasts: 0.14, volume: 0.25 });
    },
    ping() {
      for (let i = 0; i < 4; i++) tone({ wave: 'sawtooth', from: 420 - i * 45, to: 300 - i * 40, at: i * 0.06, lasts: 0.09, volume: 0.15 });
    },
    clip: () => tune([2093, 1568, 2093], 0.045, 0.16),
    gotThem: () => tune([1047, 1319], 0.06, 0.22),
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.35 }),
    go() {
      tone({ wave: 'triangle', from: 880, lasts: 0.4, volume: 0.35 });
      noise(500, 2200, 0.45, 0.4);
    },
    boost: () => tune([659, 880, 1319], 0.06, 0.28),
    hurry: () => tune([784, 988, 784, 988, 1175], 0.09, 0.28),
    whistle() {
      tone({ wave: 'triangle', from: 988, lasts: 0.6, volume: 0.26 });
      tone({ wave: 'triangle', from: 784, at: 0.35, lasts: 0.9, volume: 0.26 });
    },
    crash() {
      crackle(4, 0.35);
      tone({ wave: 'triangle', from: 420, to: 130, lasts: 0.5, volume: 0.2 });
    },
    crashFar: () => crackle(2, 0.05),
    shred() {
      tone({ wave: 'sawtooth', from: 95, to: 70, lasts: 0.9, volume: 0.24 });
      crackle(16, 0.3, 1.3);
    },
    shredFar() {
      tone({ wave: 'sawtooth', from: 95, to: 70, lasts: 0.6, volume: 0.03 });
      crackle(6, 0.05, 1.3);
    },
    print() {
      for (let i = 0; i < 4; i++) tone({ wave: 'square', from: i % 2 ? 520 : 440, at: i * 0.07, lasts: 0.06, volume: 0.07 });
      noise(700, 2600, 0.3, 0.3);
    },
    checkpoint: () => tune([784, 1047], 0.08, 0.24),
    out: () => tune([523, 659, 784, 1047, 1319], 0.08, 0.32),
    outFar: () => tune([784, 1047], 0.08, 0.08),
    pick() {
      crackle(2, 0.16);
      tone({ wave: 'triangle', from: 520, to: 700, lasts: 0.1, volume: 0.18 });
    },
    toggle: () => tone({ wave: 'triangle', from: 660, lasts: 0.09, volume: 0.22 }),
    bump() {
      noise(1500, 400, 0.09, 0.35);
      tone({ wave: 'triangle', from: 220, to: 110, lasts: 0.12, volume: 0.2 });
    },
    bounce() {
      noise(1900, 700, 0.06, 0.24);
      tone({ wave: 'sine', from: 190, to: 330, lasts: 0.1, volume: 0.18 });
    },
    win: () => tune([523, 659, 784, 659, 784, 1047, 1047], 0.13, 0.32),
    lose: () => tune([392, 440, 523], 0.17, 0.26),
  };

  const hiss = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const source = new AudioBufferSourceNode(context, { buffer: hiss, loop: true });
  const windTone = new BiquadFilterNode(context, { type: 'bandpass', frequency: 500, Q: 0.7 });
  const windVolume = new GainNode(context, { gain: 0 });
  const airTone = new BiquadFilterNode(context, { type: 'lowpass', frequency: 420, Q: 0.6 });
  const airVolume = new GainNode(context, { gain: 0 });
  source.connect(windTone).connect(windVolume).connect(output);
  source.connect(airTone).connect(airVolume).connect(output);
  const hum = new OscillatorNode(context, { type: 'triangle', frequency: 60 });
  const humVolume = new GainNode(context, { gain: 0 });
  hum.connect(humVolume).connect(output);
  source.start();
  hum.start();

  return {
    play(cue: Cue) {
      if (isReady()) cues[cue]();
    },
    /** Call every frame: how fast you're going, and how strong the air you're riding in is, each 0 to 1. */
    air(speed: number, riding: number) {
      if (!isReady()) return;
      const now = context.currentTime;
      windTone.frequency.setTargetAtTime(300 + speed * speed * 1500, now, 0.1);
      windVolume.gain.setTargetAtTime(speed * speed * 0.16, now, 0.12);
      airTone.frequency.setTargetAtTime(320 + riding * 500, now, 0.15);
      airVolume.gain.setTargetAtTime(riding * 0.16, now, 0.15);
      humVolume.gain.setTargetAtTime(0.012, now, 0.5);
    },
    destroy() {
      source.stop();
      hum.stop();
      for (const node of [source, windTone, windVolume, airTone, airVolume, hum, humVolume]) node.disconnect();
    },
  };
}
