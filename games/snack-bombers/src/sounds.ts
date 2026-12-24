import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';
import type { Cue } from './cues.ts';
import { CRUISE, DIVE_BOOST } from './tuning.ts';

/** One-off noises, and the wind and the waves, which never stop. */
export function createSounds(audio: GameAudio) {
  const { tone, noise, tune, isReady } = createSynth(audio);
  const { context, output } = audio;

  /** A gull's squawk: a few quick falling cries. */
  function squawk(times: number, volume: number, pitch = 1) {
    for (let i = 0; i < times; i++) {
      const at = i * 0.15;
      tone({ wave: 'sawtooth', from: 1150 * pitch, to: 640 * pitch, at, lasts: 0.13, volume: volume * 0.45 });
      tone({ wave: 'triangle', from: 1500 * pitch, to: 820 * pitch, at, lasts: 0.14, volume });
    }
  }
  /** Somebody being cross, in no words at all. */
  function grumble(volume: number) {
    const pitch = 0.75 + Math.random() * 0.9;
    [230, 290, 200].forEach((from, i) => tone({ wave: 'sawtooth', from: from * pitch, to: from * pitch * 0.8, at: 0.16 + i * 0.12, lasts: 0.12, volume }));
  }

  const cues: Record<Cue, () => void> = {
    tick: () => tone({ wave: 'triangle', from: 440, lasts: 0.14, volume: 0.35 }),
    go() {
      tone({ wave: 'triangle', from: 880, lasts: 0.4, volume: 0.35 });
      squawk(3, 0.14);
    },
    rush: () => tune([784, 988, 784, 988, 1175], 0.09, 0.28),
    whistle() {
      for (const at of [0, 0.05, 0.1, 0.15, 0.2, 0.25]) tone({ from: 2100, to: 2350, at, lasts: 0.07, volume: 0.14 });
      tone({ from: 2200, to: 2000, at: 0.34, lasts: 0.5, volume: 0.14 });
    },
    steal() {
      noise(2400, 700, 0.12, 0.35);
      tune([659, 988], 0.06, 0.24);
      grumble(0.07);
    },
    stealFar: () => grumble(0.022),
    home: () => tune([784, 1047, 1319], 0.07, 0.28),
    homeBig() {
      tune([523, 659, 784, 1047, 1319], 0.07, 0.3);
      squawk(2, 0.12);
    },
    homeFar: () => tune([784, 1047], 0.07, 0.06),
    bump() {
      noise(900, 150, 0.16, 0.4);
      tone({ wave: 'square', from: 300, to: 90, lasts: 0.16, volume: 0.18 });
      tune([988, 1319], 0.07, 0.18);
    },
    ouch() {
      noise(900, 150, 0.18, 0.4);
      squawk(2, 0.16, 1.2);
      tone({ wave: 'triangle', from: 620, to: 140, at: 0.1, lasts: 0.7, volume: 0.24 });
    },
    bumpFar: () => squawk(1, 0.04, 1.2),
    drop: () => tone({ from: 1500, to: 420, lasts: 0.55, volume: 0.16 }),
    'splat-fries'() {
      noise(2600, 900, 0.22, 0.28);
      for (let i = 0; i < 6; i++) tone({ wave: 'triangle', from: 700 + Math.random() * 900, to: 400, at: i * 0.045, lasts: 0.04, volume: 0.14 });
    },
    'splat-hotdog'() {
      tone({ from: 180, to: 520, lasts: 0.18, volume: 0.3 });
      noise(700, 300, 0.09, 0.25);
    },
    'splat-icecream'() {
      noise(900, 160, 0.28, 0.45);
      tone({ from: 420, to: 110, lasts: 0.22, volume: 0.22 });
    },
    'splat-soda'() {
      tone({ wave: 'square', from: 900, to: 500, lasts: 0.05, volume: 0.12 });
      noise(3800, 2400, 0.6, 0.3);
    },
    'splat-watermelon'() {
      tone({ wave: 'triangle', from: 210, to: 55, lasts: 0.4, volume: 0.5 });
      noise(600, 120, 0.3, 0.5);
      tone({ from: 740, to: 700, at: 0.03, lasts: 0.35, volume: 0.12 });
    },
    'splat-pizza'() {
      noise(1300, 300, 0.16, 0.4);
      for (const at of [0, 0.09, 0.18]) tone({ from: 700, to: 950, at, lasts: 0.07, volume: 0.1 });
    },
    splatFar: () => noise(700, 200, 0.14, 0.05),
    point: () => tune([1175, 1568], 0.07, 0.24),
    alarm() {
      squawk(5, 0.17, 1.3);
      tune([880, 660, 880, 660], 0.12, 0.2);
    },
    robbing: () => tune([220, 262, 220, 294], 0.16, 0.16),
    robbed() {
      squawk(2, 0.16, 0.8);
      tune([523, 440, 349], 0.13, 0.26);
    },
    saved: () => tune([523, 659, 784], 0.08, 0.24),
    glint: () => tune([1760, 2349, 2794], 0.06, 0.2),
    squirt: () => noise(2600, 1500, 0.5, 0.2),
    soak() {
      noise(1700, 400, 0.45, 0.45);
      squawk(1, 0.14, 0.75);
    },
    woof() {
      noise(700, 350, 0.09, 0.2);
      for (const at of [0, 0.17]) tone({ wave: 'sawtooth', from: 330, to: 170, at, lasts: 0.1, volume: 0.22 });
    },
    bite() {
      noise(1500, 500, 0.08, 0.35);
      squawk(2, 0.15, 1.3);
    },
    swing: () => noise(500, 1600, 0.2, 0.3),
    swat: () => noise(1900, 300, 0.12, 0.5),
    tangle() {
      // A string being twanged, and a cross gull.
      for (const [i, from] of [880, 660, 990].entries()) tone({ wave: 'sawtooth', from, to: from * 0.55, at: i * 0.08, lasts: 0.3, volume: 0.13 });
      squawk(3, 0.13, 1.35);
    },
    horn() {
      // A big old ship's horn, twice.
      for (const [at, lasts] of [[0, 0.9], [1.15, 1.9]] as const) for (const [from, volume] of [[116, 0.3], [147, 0.24], [233, 0.1]] as const) tone({ wave: 'sawtooth', from: from * 0.97, to: from, at, lasts, volume });
    },
    wave() {
      noise(260, 900, 1.1, 0.55);
      noise(1500, 350, 3.2, 0.4);
      squawk(2, 0.06, 1.1);
    },
    hat() {
      noise(1200, 500, 0.08, 0.22);
      tone({ wave: 'triangle', from: 520, to: 780, lasts: 0.12, volume: 0.22 });
    },
    win() {
      tune([523, 659, 784, 659, 784, 1047, 1047], 0.13, 0.32);
      squawk(3, 0.1);
    },
    lose: () => tune([392, 440, 523], 0.17, 0.26),
  };

  // The wind past your ears, and waves that come and go behind it.
  const hiss = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const source = new AudioBufferSourceNode(context, { buffer: hiss, loop: true });
  const windTone = new BiquadFilterNode(context, { type: 'bandpass', frequency: 500, Q: 0.7 });
  const windVolume = new GainNode(context, { gain: 0 });
  const seaTone = new BiquadFilterNode(context, { type: 'lowpass', frequency: 520, Q: 0.4 });
  const seaVolume = new GainNode(context, { gain: 0 });
  source.connect(windTone).connect(windVolume).connect(output);
  source.connect(seaTone).connect(seaVolume).connect(output);
  source.start();

  return {
    play(cue: Cue) {
      if (isReady()) cues[cue]();
    },
    /** One beat of your wings. */
    flap() {
      if (isReady()) noise(420, 170, 0.13, 0.17);
    },
    /** Call every frame: how fast you're going (0 when you're not), and how near the sea you are, 0 to 1. */
    air(speed: number, sea: number) {
      if (!isReady()) return;
      const now = context.currentTime;
      const share = Math.min(1, speed / (CRUISE + DIVE_BOOST));
      windTone.frequency.setTargetAtTime(280 + share * share * 1100, now, 0.1);
      windVolume.gain.setTargetAtTime(share * share * 0.13, now, 0.12);
      seaVolume.gain.setTargetAtTime((0.02 + sea * 0.05) * (0.6 + 0.4 * Math.sin(now * 0.75)), now, 0.2);
    },
    destroy() {
      source.stop();
      for (const node of [source, windTone, windVolume, seaTone, seaVolume]) node.disconnect();
    },
  };
}
