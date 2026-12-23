import type { GameAudio } from '@lobster/game-sdk';

/**
 * A tiptoeing little tune for an office at midnight, all our own: a plucked bass, a vibraphone and somebody typing along. It's quiet
 * while you pick, the whole band joins in for the race, and it hurries once somebody's out. Made from simple waves a moment ahead of
 * when they're heard. The way it's put together is based on Snack Bombers'.
 */

const VOLUME = 0.2;
/** Quarter beats a minute while picking and in a race, and how much quicker the last 20 seconds are. */
const PACES = { hush: 384, race: 452 } as const;
export const HURRY = 1.2;
export type Mood = keyof typeof PACES;

/** Notes as half steps up from the A below middle C, one each quarter beat; null is a rest. Eight bars. */
const _ = null;
const TUNE = [
  12, _, _, 15, _, 14, 12, _, _, 7, _, _, 10, _, _, _,
  12, _, _, 15, _, 14, 12, _, 17, _, _, 15, _, _, _, _,
  20, _, _, 19, _, 17, 15, _, _, 12, _, _, 14, _, 15, _,
  14, _, 11, _, 8, _, 7, _, _, _, _, _, 11, _, _, _,
  12, _, _, 15, _, 14, 12, _, _, 7, _, _, 10, _, _, _,
  12, _, _, 15, _, 19, 24, _, _, _, 22, _, _, 19, _, _,
  20, _, 17, _, _, 15, 14, _, _, 17, _, _, 11, _, _, 14,
  12, _, _, 12, _, _, 7, _, 0, _, _, _, _, _, _, _,
];
/** Each bar's chord, and the walk the bass takes through it. */
const CHORDS = [[0, 3, 7], [0, 3, 7], [5, 8, 12], [7, 11, 14], [0, 3, 7], [3, 7, 10], [5, 8, 12], [0, 3, 7]] as const;
const WALKS = [[0, 3, 7, 10], [0, 7, 5, 3], [5, 8, 12, 8], [7, 5, 2, -1], [0, 3, 7, 10], [3, 7, 10, 7], [5, 8, 7, 2], [0, 7, 0, -5]] as const;
export const STEPS = TUNE.length;

/** One note: times are in quarter beats. */
export interface Note { wave: OscillatorType; half: number; at?: number; lasts: number; loud: number; lead?: boolean }
export interface Tap { tap: 'key' | 'thump' | 'brush' | 'ding'; at?: number; loud: number }

/** How long a quarter beat is, in seconds. */
export const stepSeconds = (mood: Mood, hurry: boolean) => 60 / PACES[mood] / (hurry ? HURRY : 1);

/** Everything that starts in one quarter beat of the tune. */
export function stepAt(i: number, mood: Mood): (Note | Tap)[] {
  const n = i % STEPS;
  const bar = Math.floor(n / 16);
  const beat = n % 16;
  const racing = mood === 'race';
  const half = TUNE[n]!;
  let long = 1;
  while (long < 6 && n + long < STEPS && TUNE[n + long] === null) long++;
  const parts: (Note | Tap)[] = [];
  // The vibraphone: a clear note with a glassy one high above it.
  if (half !== null) {
    parts.push({ wave: 'sine', half, lasts: long + 3, loud: 0.2, lead: true }, { wave: 'sine', half: half + 24, lasts: 1.6, loud: 0.05, lead: true });
    if (racing) parts.push({ wave: 'triangle', half: half - 12, lasts: Math.min(2, long), loud: 0.07, lead: true });
  }
  // The bass, on tiptoe.
  if (beat % 4 === 0) parts.push({ wave: 'triangle', half: WALKS[bar]![beat / 4]! - 24, lasts: racing ? 2.6 : 3.2, loud: 0.3 });
  if (racing && beat === 14) parts.push({ wave: 'triangle', half: WALKS[bar]![3]! - 23, lasts: 1.4, loud: 0.16 });
  // Little chords off the beat.
  if (racing && (beat === 6 || beat === 12)) for (const note of CHORDS[bar]!) parts.push({ wave: 'triangle', half: note, lasts: 1, loud: 0.05 });
  // Typing, with a ding at the end of every other line.
  if (racing ? [0, 3, 4, 6, 7, 10, 12, 13, 15].includes(beat) : beat % 8 === 4) parts.push({ tap: 'key', loud: beat % 4 === 0 ? 0.16 : 0.1 });
  if (racing && beat % 8 === 0) parts.push({ tap: 'thump', loud: 0.4 });
  if (racing && beat % 8 === 4) parts.push({ tap: 'brush', loud: 0.13 });
  if (racing && beat === 14 && bar % 2 === 1) parts.push({ tap: 'ding', loud: 0.07 });
  return parts;
}

const hertz = (half: number) => 220 * 2 ** (half / 12);

export function createMusic({ context, output }: GameAudio) {
  const volume = new GainNode(context, { gain: 0 });
  const soften = new BiquadFilterNode(context, { type: 'lowpass', frequency: 3200, Q: 0.4 });
  soften.connect(volume).connect(output);
  const hiss = context.createBuffer(1, context.sampleRate / 4, context.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  let [step, nextAt, playing] = [0, 0, false];

  function swell(at: number, lasts: number, loud: number): GainNode {
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + Math.min(0.01, lasts * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0005, at + lasts);
    return gain;
  }
  function pitched(wave: OscillatorType, from: number, to: number, at: number, lasts: number, loud: number, into: AudioNode) {
    const source = new OscillatorNode(context, { type: wave, frequency: from });
    source.frequency.setValueAtTime(from, at);
    if (to !== from) source.frequency.exponentialRampToValueAtTime(to, at + lasts * 0.6);
    source.connect(swell(at, lasts, loud)).connect(into);
    source.start(at);
    source.stop(at + lasts);
  }
  function tapped({ tap, loud }: Tap, at: number) {
    if (tap === 'thump') return pitched('sine', 120, 46, at, 0.2, loud, volume);
    if (tap === 'ding') return pitched('sine', 2637, 2637, at, 0.9, loud, volume);
    const lasts = tap === 'key' ? 0.028 : 0.11;
    const source = new AudioBufferSourceNode(context, { buffer: hiss });
    source.connect(new BiquadFilterNode(context, tap === 'key' ? { type: 'bandpass', frequency: 2300, Q: 2.2 } : { type: 'highpass', frequency: 5200 })).connect(swell(at, lasts, loud * (tap === 'key' ? 2.2 : 1))).connect(volume);
    source.start(at, Math.random() * 0.1);
    source.stop(at + lasts);
  }

  return {
    /** Call it every frame. It fades out when `on` is false. */
    update(on: boolean, mood: Mood, hurry: boolean) {
      const now = context.currentTime;
      // While the browser blocks sound, nothing's lined up, or it would all come out at once later.
      const wanted = on && context.state === 'running';
      if (wanted && !playing) [step, nextAt] = [0, now + 0.05];
      playing = wanted;
      volume.gain.setTargetAtTime(wanted ? VOLUME : 0, now, 0.25);
      if (!playing) return;
      // Back from the background: don't play everything that was missed.
      if (nextAt < now) nextAt = now + 0.02;
      const gap = stepSeconds(mood, hurry);
      for (; nextAt < now + 0.15; nextAt += gap) {
        for (const part of stepAt(step, mood)) {
          const at = nextAt + (part.at ?? 0) * gap;
          if ('tap' in part) tapped(part, at);
          else pitched(part.wave, hertz(part.half), hertz(part.half), at, part.lasts * gap, part.loud, soften);
        }
        step++;
      }
    },
    stop: () => volume.disconnect(),
  };
}
