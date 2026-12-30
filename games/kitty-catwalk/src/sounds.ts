import type { GameAudio } from '@lobster/game-sdk';
import { createSynth } from '@lobster/game-sdk/synth';

/** Every sound but the music, made from simple waves. */

/** Meows: how high each one starts, gets to and ends, and how long it is. */
const MEOWS = [
  [520, 860, 480, 0.42], [430, 700, 360, 0.55], [680, 1050, 720, 0.3], [560, 740, 300, 0.65], [760, 1180, 640, 0.36], [380, 640, 420, 0.48],
] as const;

export type Sounds = ReturnType<typeof createSounds>;

export function createSounds(audio: GameAudio) {
  const { context, output } = audio;
  const { tone, noise, tune, isReady } = createSynth(audio);

  /** One cat's meow: a buzz through a mouth that opens and closes. */
  function voice([low, high, end, lasts]: readonly [number, number, number, number], at: number, volume: number) {
    const start = context.currentTime + at;
    const source = new OscillatorNode(context, { type: 'sawtooth', frequency: low });
    source.frequency.setValueAtTime(low, start);
    source.frequency.exponentialRampToValueAtTime(high, start + lasts * 0.35);
    source.frequency.exponentialRampToValueAtTime(end, start + lasts);
    const mouth = new BiquadFilterNode(context, { type: 'bandpass', frequency: 700, Q: 2.2 });
    mouth.frequency.setValueAtTime(700, start);
    mouth.frequency.exponentialRampToValueAtTime(2300, start + lasts * 0.4);
    mouth.frequency.exponentialRampToValueAtTime(600, start + lasts);
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + lasts * 0.2);
    gain.gain.setValueAtTime(volume, start + lasts * 0.5);
    gain.gain.linearRampToValueAtTime(0, start + lasts);
    source.connect(mouth).connect(gain).connect(output);
    source.start(start);
    source.stop(start + lasts + 0.02);
  }

  /** The crowd: lots of voices together, sliding up and back down. */
  function crowd(volume: number, lasts: number, lift: number) {
    const start = context.currentTime;
    const all = new GainNode(context, { gain: 0 });
    all.gain.setValueAtTime(0, start);
    all.gain.linearRampToValueAtTime(volume, start + lasts * 0.3);
    all.gain.setValueAtTime(volume, start + lasts * 0.55);
    all.gain.linearRampToValueAtTime(0, start + lasts);
    // Mouths in an "ooo" shape.
    for (const [frequency, Q, loud] of [[330, 3, 1], [820, 5, 0.45]] as const) {
      const shape = new BiquadFilterNode(context, { type: 'bandpass', frequency, Q });
      all.connect(shape).connect(new GainNode(context, { gain: loud })).connect(output);
    }
    for (let i = 0; i < 9; i++) {
      const from = 165 * 2 ** (i / 7) * (0.97 + Math.random() * 0.06);
      const late = Math.random() * 0.12;
      const source = new OscillatorNode(context, { type: 'sawtooth', frequency: from });
      source.frequency.setValueAtTime(from, start + late);
      source.frequency.exponentialRampToValueAtTime(from * lift, start + late + lasts * 0.4);
      source.frequency.exponentialRampToValueAtTime(from * 0.92, start + lasts);
      source.connect(all);
      source.start(start + late);
      source.stop(start + lasts);
    }
  }

  const clap = (at: number, volume: number) => {
    const start = context.currentTime + at;
    const source = new AudioBufferSourceNode(context, { buffer: claps });
    const gain = new GainNode(context, { gain: volume });
    source.connect(new BiquadFilterNode(context, { type: 'bandpass', frequency: 1000 + Math.random() * 900, Q: 1.1 })).connect(gain).connect(output);
    source.start(start);
  };
  /** One clap: a burst of noise that's gone almost at once. */
  const claps = context.createBuffer(1, Math.round(context.sampleRate * 0.05), context.sampleRate);
  const samples = claps.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 3;

  const sounds = {
    /** Trying something on. */
    pick() {
      tone({ wave: 'triangle', from: 420, to: 760, lasts: 0.09, volume: 0.2 });
      tone({ from: 1100, at: 0.05, lasts: 0.08, volume: 0.07 });
    },
    /** On to another part. */
    turn() { tone({ wave: 'triangle', from: 560, to: 500, lasts: 0.05, volume: 0.1 }); },
    done() {
      tune([659, 880, 1109], 0.07, 0.13);
      sounds.meow(2, 0.2, 0.16);
    },
    /** The round's card. */
    card() {
      tune([440, 554, 659, 880], 0.09, 0.14);
      for (const from of [220, 277]) tone({ wave: 'triangle', from, at: 0.27, lasts: 0.6, volume: 0.09 });
    },
    /** The last few seconds. */
    tick(left: number) { tone({ wave: 'square', from: left <= 1 ? 1320 : 990, lasts: 0.05, volume: 0.05 }); },
    /** `which` keeps to one cat's voice. */
    meow(which = Math.floor(Math.random() * MEOWS.length), at = 0, volume = 0.22) { voice(MEOWS[which % MEOWS.length]!, at, volume); },
    /** A camera: click, clack, and a little whir. */
    camera() {
      noise(4200, 3200, 0.03, 0.22);
      tone({ wave: 'square', from: 1700, to: 900, lasts: 0.018, volume: 0.035 });
      tone({ wave: 'square', from: 1200, to: 700, at: 0.055, lasts: 0.02, volume: 0.03 });
      tone({ wave: 'sawtooth', from: 330, to: 420, at: 0.08, lasts: 0.1, volume: 0.01 });
    },
    /** The crowd goes "ooooh". */
    ooh(volume = 0.11) { crowd(volume, 1.5, 1.35); },
    /** Clapping, and an "ooooh" or a meow or two. */
    cheer() {
      for (let i = 0; i < 46; i++) clap(Math.random() * 1.9, 0.1 + Math.random() * 0.13);
      crowd(0.11, 1.3, 1.6);
      for (const at of [0.25, 0.7, 1.15]) sounds.meow(undefined, at + Math.random() * 0.2, 0.1);
    },
    /** One part counted: 3 points, 1 or none. */
    points(n: number) {
      if (n >= 3) tune([880, 1109, 1319], 0.05, 0.13);
      else if (n > 0) tone({ wave: 'triangle', from: 660, to: 700, lasts: 0.16, volume: 0.16 });
      else tone({ wave: 'triangle', from: 260, to: 170, lasts: 0.2, volume: 0.17 });
    },
    /** For a round that didn't go so well. */
    never() { tune([523, 494, 466, 440], 0.16, 0.1, 'sine'); },
    /** The spotlights go down between cats. */
    lights() { tone({ from: 190, to: 70, lasts: 0.14, volume: 0.22 }); },
    vote() {
      tone({ from: 520, to: 1040, lasts: 0.14, volume: 0.18 });
      tone({ from: 780, to: 1560, at: 0.08, lasts: 0.16, volume: 0.1 });
    },
    /** A star at the end, higher each time. */
    star(i: number) { tone({ wave: 'triangle', from: 523 * 2 ** ([0, 4, 7, 12, 16][i % 5]! / 12), lasts: 0.3, volume: 0.18 }); },
  };
  // While the browser blocks sound, nothing plays, or it would all come out at once later.
  for (const name of Object.keys(sounds) as (keyof typeof sounds)[]) {
    const play = sounds[name] as (...args: unknown[]) => void;
    (sounds as Record<string, unknown>)[name] = (...args: unknown[]) => { if (isReady()) play(...args); };
  }
  return sounds;
}
