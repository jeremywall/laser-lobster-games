import type { GameAudio } from '@lobster/game-sdk';
import { clamp } from './math.ts';

/**
 * A daft little beach tune, all our own: steel drums and a plucked guitar in the morning, the whole band in the afternoon, and
 * something slower with an accordion at sunset. It hurries up for the double points. Made from simple waves a moment
 * ahead of when they're heard. The way it's put together is based on Lawn Time Ago's.
 */

const VOLUME = 0.26;
/** Half beats a minute in the morning, in the afternoon and at sunset, and how much quicker the double points are. */
const PACES = [212, 236, 196] as const;
export const HURRY = 1.22;

/** Notes as half steps up from middle C, one each half beat; null is a rest. Eight bars. */
const _ = null;
const TUNE = [
  7, _, 9, 7, _, 4, _, 7, 12, _, _, 9, _, 7, _, _,
  5, _, 9, 12, _, 9, _, 5, 7, _, _, 4, _, _, 2, 4,
  7, _, 9, 7, _, 4, _, 7, 14, _, _, 12, _, 9, _, _,
  11, _, 9, 7, _, 5, _, 2, 0, _, 4, _, 0, _, _, _,
];
const [C, F, G, A] = [[0, 4, 7], [5, 9, 12], [7, 11, 14], [9, 12, 16]] as const;
const CHORDS = [C, A, F, C, C, G, G, C];
export const STEPS = TUNE.length;
export type Band = 0 | 1 | 2;

/** One note: times are in half beats. */
export interface Note { wave: OscillatorType; half: number; at?: number; lasts: number; loud: number; lead?: boolean }
export interface Drum { drum: 'kick' | 'shaker' | 'clave'; at?: number; loud: number }

/** Who's playing at this time of day. */
export const bandFor = (day: number): Band => (day < 0.4 ? 0 : day < 0.8 ? 1 : 2);
/** How long a half beat is, in seconds. */
export const stepSeconds = (band: Band, hurry: boolean) => 60 / PACES[band] / (hurry ? HURRY : 1);

/** Everything that starts in one half beat of the tune. */
export function stepAt(i: number, band: Band): (Note | Drum)[] {
  const n = i % STEPS;
  const beat = n % 8;
  const chord = CHORDS[Math.floor(n / 8)]!;
  const half = TUNE[n]!;
  let long = 1;
  while (long < 4 && n + long < STEPS && TUNE[n + long] === null) long++;
  const parts: (Note | Drum)[] = [];
  if (half !== null) {
    if (band === 2) {
      // An accordion: two reeds not quite in tune with each other.
      parts.push({ wave: 'sawtooth', half: half + 0.07, lasts: long * 0.95, loud: 0.055, lead: true }, { wave: 'sawtooth', half: half - 0.07, lasts: long * 0.95, loud: 0.055, lead: true });
    } else {
      // A steel drum: a clear note with a ringing one on top.
      parts.push({ wave: 'sine', half: half + 12, lasts: Math.min(3, long + 0.8), loud: 0.17, lead: true }, { wave: 'sine', half: half + 24.05, lasts: 0.7, loud: 0.06, lead: true }, { wave: 'triangle', half: half + 12, lasts: 0.4, loud: 0.06, lead: true });
      if (band === 1) parts.push({ wave: 'square', half, lasts: long * 0.6, loud: 0.028, lead: true });
    }
  }
  // Off the beat, on a little guitar.
  if (beat % 2 === 1) for (const [k, note] of chord.entries()) parts.push({ wave: 'triangle', half: note, at: k * 0.05, lasts: band === 2 ? 1.1 : 0.5, loud: 0.055 });
  // The bass: root, up a bit, and back.
  if (beat === 0 || beat === 3 || beat === 6) parts.push({ wave: 'triangle', half: chord[beat === 3 ? 2 : beat === 6 ? 1 : 0]! - 24, lasts: beat === 6 ? 1.6 : 2.4, loud: 0.26 });
  parts.push({ drum: 'shaker', loud: beat % 2 ? 0.09 : 0.05 });
  if (band === 1) {
    if (beat === 0 || beat === 4) parts.push({ drum: 'kick', loud: 0.45 });
    if (beat === 0 || beat === 3 || beat === 6) parts.push({ drum: 'clave', loud: 0.1 });
    parts.push({ drum: 'shaker', at: 0.5, loud: 0.04 });
  } else if (beat === 0) parts.push({ drum: 'kick', loud: 0.25 });
  return parts;
}

const hertz = (half: number) => 261.63 * 2 ** (half / 12);

export function createMusic({ context, output }: GameAudio) {
  const volume = new GainNode(context, { gain: 0 });
  const soften = new BiquadFilterNode(context, { type: 'lowpass', frequency: 3800, Q: 0.4 });
  soften.connect(volume).connect(output);
  const hiss = context.createBuffer(1, context.sampleRate / 4, context.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  let [step, nextAt, playing] = [0, 0, false];

  function swell(at: number, lasts: number, loud: number): GainNode {
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + Math.min(0.012, lasts * 0.3));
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
  function beat({ drum, loud }: Drum, at: number) {
    if (drum === 'kick') return pitched('sine', 130, 48, at, 0.22, loud, volume);
    if (drum === 'clave') return pitched('sine', 1900, 1800, at, 0.05, loud, volume);
    const source = new AudioBufferSourceNode(context, { buffer: hiss });
    source.connect(new BiquadFilterNode(context, { type: 'highpass', frequency: 6000 })).connect(swell(at, 0.07, loud)).connect(volume);
    source.start(at, Math.random() * 0.1);
    source.stop(at + 0.07);
  }

  return {
    /** Call it every frame. It fades out when `on` is false, and gets quieter while `hush` is more than 0, up to 1. */
    update(on: boolean, day: number, hurry: boolean, hush = 0) {
      const now = context.currentTime;
      // While the browser blocks sound, nothing's lined up, or it would all come out at once later.
      const wanted = on && context.state === 'running';
      if (wanted && !playing) [step, nextAt] = [0, now + 0.05];
      playing = wanted;
      volume.gain.setTargetAtTime(wanted ? VOLUME * (1 - clamp(hush, 0, 1) * 0.75) : 0, now, 0.25);
      if (!playing) return;
      // Back from the background: don't play everything that was missed.
      if (nextAt < now) nextAt = now + 0.02;
      const band = bandFor(day);
      const gap = stepSeconds(band, hurry);
      for (; nextAt < now + 0.15; nextAt += gap) {
        for (const part of stepAt(step, band)) {
          const at = nextAt + (part.at ?? 0) * gap;
          if ('drum' in part) beat(part, at);
          else pitched(part.wave, hertz(part.half), hertz(part.half), at, part.lasts * gap, part.loud, soften);
        }
        step++;
      }
    },
    stop: () => volume.disconnect(),
  };
}
