import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';

/** One-off noises, and the air past your wings, the air you're riding in the fans humming and the office's own hum, which never stop. */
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
      // It grumbles about it, and then does it.
      tone({ wave: 'sawtooth', from: 130 + Math.random() * 25, to: 92, lasts: 0.2, volume: 0.13 });
      tone({ wave: 'sawtooth', from: 112, to: 70 + Math.random() * 15, at: 0.2, lasts: 0.3, volume: 0.14 });
      for (let i = 0; i < 5; i++) tone({ wave: 'square', from: i % 2 ? 210 : 180, at: 0.05 + i * 0.085, lasts: 0.05, volume: 0.05 });
      setTimeout(() => { if (isReady()) noise(700, 2600, 0.3, 0.3); }, 260);
    },
    bat() {
      noise(700, 2600, 0.1, 0.4);
      tone({ wave: 'sawtooth', from: 620, to: 980, at: 0.04, lasts: 0.16, volume: 0.12 });
      crackle(3, 0.3);
    },
    batFar: () => tone({ wave: 'sawtooth', from: 620, to: 980, lasts: 0.14, volume: 0.02 }),
    gobble() {
      noise(300, 2400, 0.35, 0.45);
      tone({ wave: 'sawtooth', from: 160, to: 420, lasts: 0.35, volume: 0.2 });
      tone({ wave: 'sine', from: 210, to: 90, at: 0.36, lasts: 0.2, volume: 0.35 });
    },
    gobbleFar: () => tone({ wave: 'sine', from: 210, to: 90, lasts: 0.2, volume: 0.06 }),
    putt() {
      tone({ wave: 'triangle', from: 1450, to: 900, lasts: 0.07, volume: 0.35 });
      noise(1800, 500, 0.12, 0.35);
      tone({ wave: 'sine', from: 500, to: 1100, at: 0.08, lasts: 0.3, volume: 0.12 });
    },
    // The four warnings.
    cat() {
      tone({ wave: 'sawtooth', from: 480, to: 760, lasts: 0.22, volume: 0.1 });
      tone({ wave: 'sawtooth', from: 760, to: 400, at: 0.2, lasts: 0.45, volume: 0.1 });
      tone({ wave: 'triangle', from: 500, to: 820, at: 0.75, lasts: 0.3, volume: 0.14 });
    },
    vacuum() {
      tune([1047, 1319, 1568], 0.12, 0.2, 'square');
      tone({ wave: 'sawtooth', from: 60, to: 230, at: 0.6, lasts: 1.6, volume: 0.12 });
    },
    sprinklers() { for (let i = 0; i < 6; i++) tone({ wave: 'square', from: i % 2 ? 880 : 1175, at: i * 0.18, lasts: 0.15, volume: 0.09 }); },
    cleaner() {
      // Pulling the cord a couple of times before it starts.
      for (const at of [0, 0.4]) tone({ wave: 'sawtooth', from: 70, to: 120, at, lasts: 0.22, volume: 0.16 });
      tone({ wave: 'sawtooth', from: 80, to: 210, at: 0.85, lasts: 1.5, volume: 0.15 });
    },
    dress() {
      crackle(4, 0.2, 1.1);
      tone({ wave: 'triangle', from: 440, to: 590, lasts: 0.1, volume: 0.14 });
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
  // A fan: a low buzz that comes and goes with its blades.
  const blades = new OscillatorNode(context, { type: 'sawtooth', frequency: 92 });
  const bladeTone = new BiquadFilterNode(context, { type: 'lowpass', frequency: 330, Q: 1.2 });
  const flutter = new OscillatorNode(context, { type: 'sine', frequency: 17 });
  const flutterDepth = new GainNode(context, { gain: 0.35 });
  const chop = new GainNode(context, { gain: 0.65 });
  const fanVolume = new GainNode(context, { gain: 0 });
  flutter.connect(flutterDepth).connect(chop.gain);
  blades.connect(bladeTone).connect(chop).connect(fanVolume).connect(output);
  // A motor, for the vacuum and the leaf blower, and rain, for the sprinklers.
  const motor = new OscillatorNode(context, { type: 'sawtooth', frequency: 130 });
  const motorTone = new BiquadFilterNode(context, { type: 'lowpass', frequency: 900, Q: 0.8 });
  const motorVolume = new GainNode(context, { gain: 0 });
  motor.connect(motorTone).connect(motorVolume).connect(output);
  const rainTone = new BiquadFilterNode(context, { type: 'highpass', frequency: 2600, Q: 0.5 });
  const rainVolume = new GainNode(context, { gain: 0 });
  source.connect(rainTone).connect(rainVolume).connect(output);
  const running = [source, hum, blades, flutter, motor];
  for (const node of running) node.start();

  return {
    play(cue: Cue) {
      if (isReady()) cues[cue]();
    },
    /** Paper being pulled about in a tight turn or a stall. */
    rustle(hard: number) { if (isReady()) crackle(1 + Math.round(hard * 2), 0.05 + hard * 0.09, 0.7 + Math.random() * 0.4); },
    /** Call every frame: how fast you're going, how strong the air you're riding in is, and how near a fan, a motor and the rain are, each 0 to 1. */
    air(speed: number, riding: number, fan: number, engine: number, rain: number) {
      if (!isReady()) return;
      const now = context.currentTime;
      windTone.frequency.setTargetAtTime(300 + speed * speed * 1500, now, 0.1);
      windVolume.gain.setTargetAtTime(speed * speed * 0.16, now, 0.12);
      airTone.frequency.setTargetAtTime(320 + riding * 500, now, 0.15);
      airVolume.gain.setTargetAtTime(riding * 0.16, now, 0.15);
      humVolume.gain.setTargetAtTime(0.012, now, 0.5);
      fanVolume.gain.setTargetAtTime(fan * 0.1, now, 0.15);
      motorVolume.gain.setTargetAtTime(engine * 0.07, now, 0.2);
      motor.frequency.setTargetAtTime(105 + engine * 60, now, 0.3);
      rainVolume.gain.setTargetAtTime(rain * 0.09, now, 0.3);
    },
    destroy() {
      for (const node of running) node.stop();
      for (const node of [...running, windTone, windVolume, airTone, airVolume, humVolume, bladeTone, flutterDepth, chop, fanVolume, motorTone, motorVolume, rainTone, rainVolume]) node.disconnect();
    },
  };
}
