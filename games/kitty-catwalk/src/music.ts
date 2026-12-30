import type { GameAudio } from '@lobster/game-sdk';
import { DRESS_BPM, STRUT_BPM } from './tuning.ts';

/**
 * The runway beat, all our own: a cool cat's strut with a walking bass. It's played quietly while
 * everyone's dressing, with the whole band for the runway, and louder still for the party at the end.
 * Made from simple waves a moment ahead of when they're heard. The way it's put together is based on
 * Snack Bombers'.
 */

export type Band = 'dress' | 'strut' | 'party';

const VOLUME: Record<Band, number> = { dress: 0.13, strut: 0.24, party: 0.24 };
/** How late every other half beat is, as a share of one. This is the bounce. */
const SWING = 0.26;

/** Notes as half steps up from middle C, one each half beat; null is a rest. Eight bars. */
const _ = null;
const TUNE = [
  9, _, 12, 9, _, 7, 9, _,
  _, 4, 7, _, 9, _, _, _,
  9, _, 12, 9, _, 14, 12, _,
  9, _, 5, _, 9, _, _, 7,
  9, _, 12, 9, _, 7, 9, _,
  _, 12, 14, _, 16, _, _, 14,
  14, _, 11, _, 7, _, 11, 14,
  12, _, 11, _, 8, _, 4, _,
];
const [Am, C, D, E, F, G] = [[-3, 0, 4], [0, 4, 7], [2, 6, 9], [4, 8, 11], [5, 9, 12], [7, 11, 14]] as const;
const CHORDS = [Am, Am, D, F, Am, C, G, E];
export const STEPS = TUNE.length;

/** Times are in half beats. */
export interface Note { wave: OscillatorType; half: number; at?: number; lasts: number; loud: number; lead?: boolean }
export interface Drum { drum: 'kick' | 'clap' | 'hat' | 'snap'; at?: number; loud: number }

export const stepSeconds = (band: Band) => 30 / (band === 'dress' ? DRESS_BPM : STRUT_BPM);

/** Everything that starts in one half beat. */
export function stepAt(i: number, band: Band): (Note | Drum)[] {
  const n = i % STEPS;
  const beat = n % 8;
  const at = beat % 2 ? SWING : 0;
  const chord = CHORDS[Math.floor(n / 8)]!;
  const parts: (Note | Drum)[] = [];
  const half = TUNE[n]!;
  // While dressing, the tune sits out every other time round, so it doesn't get tiring.
  if (half !== null && !(band === 'dress' && Math.floor(i / STEPS) % 2 === 1)) {
    let long = 1;
    while (long < 3 && n + long < STEPS && TUNE[n + long] === null) long++;
    if (band === 'dress') parts.push({ wave: 'sine', half: half + 12, at, lasts: 1.6, loud: 0.13, lead: true }, { wave: 'triangle', half: half + 24, at, lasts: 0.5, loud: 0.03, lead: true });
    else {
      parts.push({ wave: 'square', half, at, lasts: long * 0.8, loud: 0.06, lead: true }, { wave: 'triangle', half: half + 12, at, lasts: long * 0.85, loud: 0.14, lead: true });
      if (band === 'party') parts.push({ wave: 'sine', half: half + 24, at, lasts: 0.8, loud: 0.06, lead: true });
    }
  }
  // The bass struts up the chord and back, with a skip into the next bar.
  const bass = [chord[0], null, chord[1], null, chord[2], null, chord[1], chord[0]][beat]!;
  if (bass !== null) parts.push({ wave: 'triangle', half: bass - (bass > 4 ? 36 : 24), at, lasts: beat === 7 ? 0.6 : 1.3, loud: band === 'dress' ? 0.2 : 0.3 });
  // Chords, cheekily off the beat.
  if (beat === 3 || beat === 7 || (band === 'party' && beat === 1)) for (const note of chord) parts.push({ wave: band === 'dress' ? 'triangle' : 'sawtooth', half: note + (note < 0 ? 12 : 0), at, lasts: 0.45, loud: band === 'dress' ? 0.035 : 0.04 });
  if (band === 'dress') {
    if (beat === 2 || beat === 6) parts.push({ drum: 'snap', loud: 0.14 });
    parts.push({ drum: 'hat', at, loud: beat % 2 ? 0.04 : 0.02 });
    return parts;
  }
  if (beat % 2 === 0) parts.push({ drum: 'kick', loud: 0.5 });
  if (beat === 2 || beat === 6) parts.push({ drum: 'clap', loud: 0.24 });
  parts.push({ drum: 'hat', at, loud: beat % 2 ? 0.11 : 0.05 });
  return parts;
}

const hertz = (half: number) => 261.63 * 2 ** (half / 12);

export function createMusic({ context, output }: GameAudio) {
  const volume = new GainNode(context, { gain: 0 });
  const soften = new BiquadFilterNode(context, { type: 'lowpass', frequency: 3200, Q: 0.5 });
  soften.connect(volume).connect(output);
  const hiss = context.createBuffer(1, context.sampleRate / 4, context.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  let playing: Band | null = null;
  let [step, nextAt] = [0, 0];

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
  function rustle(type: BiquadFilterType, frequency: number, at: number, lasts: number, loud: number) {
    const source = new AudioBufferSourceNode(context, { buffer: hiss });
    source.connect(new BiquadFilterNode(context, { type, frequency, Q: 0.9 })).connect(swell(at, lasts, loud)).connect(volume);
    source.start(at, Math.random() * 0.08);
    source.stop(at + lasts);
  }
  function hit({ drum, loud }: Drum, at: number) {
    if (drum === 'kick') pitched('sine', 140, 46, at, 0.2, loud, volume);
    else if (drum === 'hat') rustle('highpass', 7500, at, 0.05, loud);
    else if (drum === 'snap') rustle('bandpass', 2300, at, 0.07, loud);
    else for (const late of [0, 0.012, 0.026]) rustle('bandpass', 1500, at + late, late ? 0.13 : 0.03, loud);
  }

  return {
    /** Call it every frame, with who's playing, or null for nobody. It fades out by itself. */
    update(band: Band | null) {
      const now = context.currentTime;
      // While the browser blocks sound, nothing's lined up, or it would all come out at once later.
      const wanted = context.state === 'running' ? band : null;
      // Each band starts the tune from the top, except the party, which carries on from the runway.
      if (wanted && wanted !== playing && !(playing === 'strut' && wanted === 'party')) [step, nextAt] = [0, now + 0.05];
      if (wanted !== playing) volume.gain.setTargetAtTime(wanted ? VOLUME[wanted] : 0, now, wanted ? 0.08 : 0.3);
      playing = wanted;
      if (!wanted) return;
      // Back from the background: don't play everything that was missed.
      if (nextAt < now) nextAt = now + 0.02;
      const gap = stepSeconds(wanted);
      for (; nextAt < now + 0.15; nextAt += gap) {
        for (const part of stepAt(step, wanted)) {
          const at = nextAt + (part.at ?? 0) * gap;
          if ('drum' in part) hit(part, at);
          else pitched(part.wave, hertz(part.half), hertz(part.half), at, part.lasts * gap, part.loud, soften);
        }
        step++;
      }
    },
    stop: () => volume.disconnect(),
  };
}
