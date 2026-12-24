import type { GameAudio } from '@lobster/game-sdk';
import { clamp } from './hotel.ts';

/**
 * The music, all of it our own tunes made from simple waves a moment ahead of when they're heard:
 * - **sneaking about:** a tiptoeing plucked bass, which picks up a tune, a ticking woodblock, a busy
 *   second part and a drum, and speeds up, as the fright meter rises;
 * - **the boss:** a stomping, grumpy march that hurries as he's worn out;
 * - **the boss in a daze:** a music-box lullaby over a ticking clock.
 */

export type Tune = 'sneak' | 'boss' | 'daze';

/** How loud it is. It sits under everything else. */
const VOLUME = 0.42;
/** Half beats a minute: how each tune starts, and as fast as it gets. */
const PACE: Record<Tune, [number, number]> = { sneak: [196, 330], boss: [276, 356], daze: [230, 230] };

/** Notes in hertz, one each half beat; 0 is a rest. Four bars each. */
const SNEAK = {
  bass: [
    147, 0, 175, 0, 165, 0, 156, 0, 147, 0, 220, 0, 208, 0, 196, 0,
    117, 0, 147, 0, 139, 0, 131, 0, 110, 0, 139, 0, 165, 0, 139, 0,
  ],
  tune: [
    0, 0, 0, 587, 0, 698, 0, 0, 880, 0, 831, 0, 0, 0, 0, 0,
    0, 0, 0, 587, 0, 698, 0, 932, 880, 0, 554, 0, 659, 0, 0, 0,
  ],
  busy: [
    294, 349, 440, 349, 294, 349, 440, 349, 294, 349, 415, 349, 294, 349, 392, 349,
    233, 294, 349, 294, 233, 294, 349, 294, 277, 330, 440, 330, 277, 330, 392, 330,
  ],
};
const BOSS = {
  bass: [
    82, 0, 82, 98, 0, 82, 117, 110, 82, 0, 82, 98, 0, 82, 73, 78,
    65, 0, 65, 78, 0, 65, 98, 92, 62, 0, 62, 78, 0, 93, 87, 78,
  ],
  tune: [
    330, 0, 0, 330, 392, 0, 466, 440, 330, 0, 0, 0, 247, 294, 311, 0,
    262, 0, 0, 262, 330, 0, 392, 370, 311, 0, 370, 0, 466, 0, 494, 0,
  ],
};
const LULLABY = [
  659, 0, 784, 0, 988, 0, 784, 0, 880, 0, 784, 0, 659, 0, 0, 0,
  587, 0, 740, 0, 880, 0, 740, 0, 784, 0, 740, 0, 587, 0, 0, 0,
];

/** How much of each part there is, from 0 to 1, when the hotel is this scared (0 to 1). */
export function partsAt(scare: number): { tune: number; tick: number; busy: number; drum: number } {
  const from = (start: number) => clamp((scare - start) / 0.15, 0, 1);
  return { tune: from(0.08), tick: from(0.28), busy: from(0.5), drum: from(0.7) };
}
/** Half beats a minute. `heat` is how scared the hotel is, or how worn out the boss is, from 0 to 1. */
export const paceOf = (tune: Tune, heat: number) => PACE[tune][0] + (PACE[tune][1] - PACE[tune][0]) * clamp(heat, 0, 1);

export interface Music {
  /** Call it every frame. It fades out when `tune` is null. */
  update(tune: Tune | null, heat: number): void;
  stop(): void;
}

export function createMusic({ context, output }: GameAudio): Music {
  const volume = new GainNode(context, { gain: 0 });
  volume.connect(output);
  const hiss = context.createBuffer(1, context.sampleRate / 4, context.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  let playing: Tune | null = null;
  let step = 0;
  let nextAt = 0;

  function fade(at: number, lasts: number, loud: number): GainNode {
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + Math.min(0.01, lasts * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0005, at + lasts);
    gain.connect(volume);
    return gain;
  }
  function note(wave: OscillatorType, from: number, at: number, lasts: number, loud: number, to = from) {
    if (loud <= 0.001) return;
    const source = new OscillatorNode(context, { type: wave, frequency: from });
    source.frequency.setValueAtTime(from, at);
    if (to !== from) source.frequency.exponentialRampToValueAtTime(to, at + lasts);
    source.connect(fade(at, lasts, loud));
    source.start(at);
    source.stop(at + lasts);
  }
  function brush(at: number, pitch: number, lasts: number, loud: number) {
    const source = new AudioBufferSourceNode(context, { buffer: hiss });
    source.connect(new BiquadFilterNode(context, { type: 'bandpass', frequency: pitch, Q: 0.9 })).connect(fade(at, lasts, loud));
    source.start(at);
    source.stop(at + lasts);
  }

  function sneak(i: number, at: number, gap: number, scare: number) {
    const { tune, tick, busy, drum } = partsAt(scare);
    const [low, high] = [SNEAK.bass[i]!, SNEAK.tune[i]!];
    if (low) {
      note('triangle', low, at, gap * 1.1, 0.34);
      note('sine', low / 2, at, gap * 1.3, 0.24);
    }
    if (high) {
      note('triangle', high, at, gap * 1.5, 0.13 * tune);
      note('sine', high * 2, at, gap * 0.8, 0.04 * tune);
    }
    if (i % 2) note('sine', i % 8 === 7 ? 1250 : 940, at, 0.05, 0.13 * tick);
    note('sawtooth', SNEAK.busy[i]! * 2, at, gap * 0.55, 0.026 * busy);
    note('sawtooth', SNEAK.busy[(i + 1) % 32]! * 2, at + gap / 2, gap * 0.4, 0.02 * busy);
    if (i % 4 === 0) note('sine', 92, at, 0.24, 0.5 * drum, 44);
    if (i % 8 === 6) brush(at, 1900, 0.12, 0.16 * drum);
  }

  function march(i: number, at: number, gap: number, worn: number) {
    const [low, high] = [BOSS.bass[i]!, BOSS.tune[i]!];
    if (low) {
      note('sawtooth', low, at, gap * 0.95, 0.15);
      note('triangle', low, at, gap * 1.2, 0.34);
    }
    if (high) {
      note('square', high, at, gap * 1.25, 0.05);
      note('sawtooth', high * 1.005, at, gap * 1.25, 0.05);
      note('triangle', high * 2, at, gap, 0.05 + worn * 0.05);
    }
    if (i % 4 === 0) note('sine', 110, at, 0.26, 0.6, 42);
    if (i % 4 === 2) brush(at, 1700, 0.15, 0.26);
    if (i % 2) brush(at, 6200, 0.05, 0.07 + worn * 0.06);
  }

  function lullaby(i: number, at: number, gap: number) {
    const high = LULLABY[i]!;
    if (high) {
      note('sine', high * 2, at, 0.9, 0.08);
      note('triangle', high, at, 0.7, 0.13);
    }
    // Tick, tock: there isn't long.
    if (i % 2 === 0) note('square', i % 4 ? 700 : 980, at, 0.035, 0.07);
    if (i % 8 === 0) note('triangle', i < 16 ? 165 : 147, at, gap * 7, 0.2);
  }

  return {
    update(wanted, heat) {
      const now = context.currentTime;
      const tune = context.state === 'running' ? wanted : null;
      if (tune !== playing) {
        if (!tune || !playing) volume.gain.setTargetAtTime(tune ? VOLUME : 0, now, tune ? 0.2 : 0.35);
        if (tune) [step, nextAt] = [0, now + 0.05];
        playing = tune;
      }
      if (!playing) return;
      // Back from the background: don't play everything that was missed.
      if (nextAt < now) nextAt = now + 0.02;
      while (nextAt < now + 0.15) {
        const gap = 60 / paceOf(playing, heat);
        const i = step % 32;
        // Sneaking swings: every other half beat comes a little late.
        const at = nextAt + (playing === 'sneak' && i % 2 ? gap * 0.22 : 0);
        if (playing === 'sneak') sneak(i, at, gap, heat);
        else if (playing === 'boss') march(i, at, gap, heat);
        else lullaby(i, at, gap);
        step++;
        nextAt += gap;
      }
    },
    stop: () => volume.disconnect(),
  };
}
