import type { GameAudio } from '@lobster/game-sdk';
import { AGES } from './history.ts';

/**
 * One proud tune about a very good lawn, played by whoever's around in each age: horns and log
 * drums, a harpsichord, a whistling cowboy, a garage band, and robots. It's our own tune, made from
 * simple waves a moment ahead of when it's heard.
 */

/** How loud it is, beside the mower's engine. */
const VOLUME = 0.4;
/** The quieter bands are turned up to match the ones with big drums. */
const LEVELS = [1, 1.8, 1.8, 1, 0.95];
/** Half beats a minute, and how much quicker the last lap is. */
export const PACE = 236;
export const LAST_LAP = 1.24;

/** Notes as half steps up from middle C, one each half beat; null is a rest. Eight bars. */
const _ = null;
const TUNE = [
  12, _, _, 12, 16, _, 14, 12, 19, _, _, 16, 19, _, _, _,
  21, _, _, 19, 17, _, 16, 14, 16, _, _, 14, 12, _, 7, _,
  12, _, _, 12, 16, _, 14, 12, 19, _, _, 21, 24, _, _, _,
  23, _, 21, _, 19, _, 14, _, 12, _, _, 7, 12, _, _, _,
];
/** The chord under each bar, from the bottom. */
const [C, F, G] = [[0, 4, 7], [5, 9, 12], [7, 11, 14]] as const;
const CHORDS = [C, C, F, C, C, C, G, C];
export const STEPS = TUNE.length;

/** One note: times are in half beats, and `at` is how late in this one it comes. */
export interface Note {
  wave: OscillatorType;
  half: number;
  at?: number;
  lasts: number;
  loud: number;
  /** Where it starts, in half steps away, before sliding to its pitch. */
  from?: number;
  /** Whether it's the tune, and not something going on under it. */
  lead?: boolean;
}
export interface Drum { drum: 'kick' | 'tom' | 'snare' | 'hat' | 'block'; at?: number; loud: number }

type Bar = { n: number; beat: number; tune: number | null; long: number; chord: readonly number[] };
type Band = (bar: Bar) => (Note | Drum)[];

const BANDS: readonly Band[] = [
  // Dinosaurs: bone horns that swoop up to each note, over logs and stomping.
  ({ n, beat, tune, long, chord }) => [
    ...(tune === null ? [] : [
      { wave: 'square', half: tune - 12, lasts: long * 0.8, loud: 0.1, from: -3, lead: true },
      { wave: 'triangle', half: tune - 12, lasts: long * 0.95, loud: 0.2, from: -3, lead: true },
    ] as Note[]),
    ...(beat === 0 ? [{ drum: 'kick', loud: 0.7 }] as Drum[] : []),
    ...(beat === 3 || beat === 6 ? [{ drum: 'tom', loud: 0.45 }] as Drum[] : []),
    ...(beat % 2 ? [{ wave: 'sine', half: chord[(n >> 1) % 3]! + 12, lasts: 0.35, loud: 0.12 }] as Note[] : []),
  ],
  // Castles: a harpsichord and a recorder, over a drone and a tambourine.
  ({ beat, tune, long, chord }) => [
    ...(tune === null ? [] : [
      { wave: 'sawtooth', half: tune, lasts: 1.5, loud: 0.07, lead: true },
      { wave: 'square', half: tune + 12, lasts: 0.8, loud: 0.025, lead: true },
      { wave: 'sine', half: tune, lasts: long, loud: 0.12, lead: true },
      // A twiddle on the long ones.
      ...(long > 3 ? [{ wave: 'sawtooth', half: tune + 2, at: 1, lasts: 0.5, loud: 0.04 }, { wave: 'sawtooth', half: tune, at: 1.5, lasts: 1.4, loud: 0.05 }] : []),
    ] as Note[]),
    ...(beat === 0 ? [{ wave: 'triangle', half: chord[0]! - 24, lasts: 7.8, loud: 0.15 }, { wave: 'triangle', half: chord[0]! - 17, lasts: 7.8, loud: 0.1 }] as Note[] : []),
    ...(beat % 2 === 0 ? [{ wave: 'sawtooth', half: chord[(beat / 2) % 3]! - 12, lasts: 1, loud: 0.035 }] as Note[] : []),
    ...(beat === 2 || beat === 6 || beat === 7 ? [{ drum: 'hat', loud: 0.16 }] as Drum[] : []),
  ],
  // The Wild West: somebody whistling, a banjo, a boom-chick bass and hooves.
  ({ n, beat, tune, long, chord }) => [
    ...(tune === null ? [] : [
      { wave: 'sine', half: tune + 12, lasts: long * 0.95, loud: 0.15, from: -1.5, lead: true },
      { wave: 'triangle', half: tune, lasts: long * 0.7, loud: 0.07, lead: true },
    ] as Note[]),
    { wave: 'sawtooth', half: chord[[0, 1, 2, 1][n % 4]!]!, at: 0.5, lasts: 0.45, loud: 0.045 },
    ...(beat % 2 === 0 ? [{ wave: 'sawtooth', half: chord[2]!, lasts: 0.35, loud: 0.03 }] as Note[] : []),
    ...(beat % 4 === 0 ? [{ wave: 'triangle', half: chord[beat ? 2 : 0]! - (beat ? 36 : 24), lasts: 1.6, loud: 0.3 }] as Note[] : []),
    { drum: 'block', loud: beat % 2 ? 0.07 : 0.12 },
    ...(beat % 2 ? [{ drum: 'block', at: 0.5, loud: 0.06 }] as Drum[] : []),
  ],
  // Today: the neighbors' garage band.
  ({ beat, tune, long, chord }) => [
    ...(tune === null ? [] : [
      { wave: 'square', half: tune, lasts: long * 0.85, loud: 0.07, lead: true },
      { wave: 'sawtooth', half: tune - 12, lasts: long * 0.85, loud: 0.06, lead: true },
    ] as Note[]),
    { wave: 'triangle', half: chord[beat === 6 ? 2 : beat === 7 ? 1 : 0]! - 24, lasts: 0.85, loud: 0.26 },
    ...(beat === 2 || beat === 5 ? chord.map((half) => ({ wave: 'sawtooth', half, lasts: 0.7, loud: 0.025 })) as Note[] : []),
    ...(beat === 0 || beat === 4 || beat === 5 ? [{ drum: 'kick', loud: 0.6 }] as Drum[] : []),
    ...(beat === 2 || beat === 6 ? [{ drum: 'snare', loud: 0.3 }] as Drum[] : []),
    { drum: 'hat', loud: beat % 2 ? 0.05 : 0.1 },
  ],
  // The far future: robots, with an echo.
  ({ n, beat, tune, long, chord }) => [
    ...(tune === null ? [] : [
      { wave: 'sawtooth', half: tune + 0.08, lasts: long * 0.9, loud: 0.055, lead: true },
      { wave: 'sawtooth', half: tune - 0.08, lasts: long * 0.9, loud: 0.055, lead: true },
      { wave: 'square', half: tune + 12, at: 1.5, lasts: 0.8, loud: 0.02 },
      { wave: 'square', half: tune + 12, at: 3, lasts: 0.8, loud: 0.01 },
    ] as Note[]),
    ...[0, 0.5].map((at) => ({ wave: 'square', half: chord[(n * 2 + at * 2) % 3]! + 12, at, lasts: 0.3, loud: 0.018 })) as Note[],
    ...(beat % 2 ? [{ wave: 'sawtooth', half: chord[0]! - 24, lasts: 0.8, loud: 0.11 }] as Note[] : [{ drum: 'kick', loud: 0.6 }] as Drum[]),
    ...(beat % 4 === 2 ? [{ drum: 'snare', loud: 0.2 }] as Drum[] : []),
    ...(beat % 2 ? [{ drum: 'hat', loud: 0.09 }] as Drum[] : []),
  ],
];

/** Everything that starts in one half beat of the tune, as this age plays it. */
export function stepAt(i: number, age: number): (Note | Drum)[] {
  const n = i % STEPS;
  let long = 1;
  while (long < 4 && n + long < STEPS && TUNE[n + long] === null) long++;
  return BANDS[age]!({ n, beat: n % 8, tune: TUNE[n]!, long, chord: CHORDS[Math.floor(n / 8)]! });
}

/** How long a half beat is, in seconds. */
export const stepSeconds = (age: number): number => 60 / PACE / (age === AGES.length - 1 ? LAST_LAP : 1);

export interface Music {
  /** Call it every frame, with the age that's on screen. It fades out when `on` is false. */
  update(on: boolean, age: number): void;
  stop(): void;
}

const hertz = (half: number) => 261.63 * 2 ** (half / 12);

export function createMusic({ context, output }: GameAudio): Music {
  const volume = new GainNode(context, { gain: 0 });
  // Takes the edge off the buzzier instruments.
  const soften = new BiquadFilterNode(context, { type: 'lowpass', frequency: 4200, Q: 0.5 });
  soften.connect(volume).connect(output);
  const hiss = context.createBuffer(1, context.sampleRate / 2, context.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  let step = 0;
  let nextAt = 0;
  let playing = false;

  function swell(at: number, lasts: number, loud: number, rise = 0.01): GainNode {
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + Math.min(rise, lasts * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0005, at + lasts);
    return gain;
  }
  function pitched(wave: OscillatorType, from: number, to: number, slide: number, at: number, lasts: number, loud: number, into: AudioNode) {
    const source = new OscillatorNode(context, { type: wave, frequency: from });
    source.frequency.setValueAtTime(from, at);
    if (to !== from) source.frequency.exponentialRampToValueAtTime(to, at + slide);
    source.connect(swell(at, lasts, loud)).connect(into);
    source.start(at);
    source.stop(at + lasts);
  }
  function shh(at: number, lasts: number, loud: number, frequency: number) {
    const source = new AudioBufferSourceNode(context, { buffer: hiss });
    // Past the softener, or there'd be nothing left of it.
    source.connect(new BiquadFilterNode(context, { type: 'bandpass', frequency, Q: 0.8 })).connect(swell(at, lasts, loud, 0.002)).connect(volume);
    source.start(at, Math.random() * 0.2);
    source.stop(at + lasts);
  }

  function beat({ drum, loud }: Drum, at: number) {
    switch (drum) {
      case 'kick': return pitched('sine', 140, 45, 0.12, at, 0.24, loud, volume);
      case 'tom': return pitched('sine', 190, 95, 0.18, at, 0.3, loud, volume);
      case 'snare': shh(at, 0.16, loud, 1900); return pitched('triangle', 220, 150, 0.08, at, 0.1, loud * 0.6, volume);
      case 'hat': return shh(at, 0.06, loud, 7000);
      case 'block': return pitched('sine', 1050, 900, 0.03, at, 0.05, loud, volume);
    }
  }

  return {
    update(on, age) {
      const now = context.currentTime;
      // While the browser blocks sound, nothing's lined up, or it would all come out at once later.
      const wanted = on && context.state === 'running';
      if (wanted !== playing) {
        playing = wanted;
        volume.gain.setTargetAtTime(wanted ? VOLUME : 0, now, 0.25);
        if (wanted) [step, nextAt] = [0, now + 0.05];
      }
      if (!playing) return;
      // Back from the background: don't play everything that was missed.
      if (nextAt < now) nextAt = now + 0.02;
      const gap = stepSeconds(age);
      const level = LEVELS[age]!;
      for (; nextAt < now + 0.15; nextAt += gap) {
        for (const part of stepAt(step, age)) {
          const at = nextAt + (part.at ?? 0) * gap;
          if ('drum' in part) beat({ ...part, loud: part.loud * level }, at);
          else pitched(part.wave, hertz(part.half + (part.from ?? 0)), hertz(part.half), 0.07, at, part.lasts * gap, part.loud * level, soften);
        }
        step++;
      }
    },
    stop: () => volume.disconnect(),
  };
}
