import type { GameAudio } from '@lobster/game-sdk';
import { clamp } from './physics.ts';
import type { State } from './shared.ts';
import { ROUNDS } from './tuning.ts';

/**
 * A grand march for a monster movie, on toy instruments: a plinky toy piano, a stomping bass and a little tin drum. A glockenspiel joins in for
 * the city, and a kazoo for the skyscraper. It's our own tune. It stops dead when Dad's footsteps start, and strikes up again from the top once he's gone.
 */

/** How loud it is. It sits under everything else. */
const VOLUME = 0.34;
/** Half beats a minute, and how much quicker that gets over the last seconds of a round. */
const PACE = 232;
const HURRY = 0.3;
const HURRY_SECONDS = 15;

/** Notes as half steps up from the D above middle C, one each half beat; null is a rest. Eight bars, each with a chord. */
const _ = null;
export const TUNE = [
  0, _, 0, 3, 7, _, 3, _, 8, _, 7, 5, 7, _, _, _,
  0, _, 0, 3, 7, _, 12, _, 10, _, 8, 5, 7, _, _, _,
  15, _, 14, 12, 10, _, 7, _, 8, _, 12, 8, 7, _, 3, _,
  5, _, 8, 5, 2, _, -1, _, 0, _, 7, 7, 12, _, _, _,
];
const CHORDS = [[0, 3, 7], [5, 8, 12], [0, 3, 7], [-2, 2, 5], [3, 7, 10], [-4, 0, 3], [-5, -1, 2], [0, 3, 7]] as const;
const BAR = 8;

const hertz = (half: number) => 293.66 * 2 ** (half / 12);

/** Whether the march plays: all game long until the winner's jingle, but never while Dad's about. */
export const isMarching = (state: Pick<State, 'phase' | 'dad'>) => state.phase !== 'over' && state.dad === null;

/** How fast it goes, in half beats a minute. */
export function paceFor(state: Pick<State, 'phase' | 'clock'>): number {
  return PACE * (1 + (state.phase === 'play' ? HURRY * clamp(1 - state.clock / HURRY_SECONDS, 0, 1) : 0));
}

export interface Music {
  /** Call it every frame. */
  update(state: Pick<State, 'phase' | 'dad' | 'clock' | 'round'>): void;
  stop(): void;
}

export function createMusic({ context, output }: GameAudio): Music {
  const volume = new GainNode(context, { gain: 0 });
  volume.connect(output);
  const hiss = context.createBuffer(1, context.sampleRate / 4, context.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  let step = 0;
  let nextAt = 0;
  let playing = false;

  function fade(at: number, lasts: number, loud: number): GainNode {
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + Math.min(0.01, lasts * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0005, at + lasts);
    gain.connect(volume);
    return gain;
  }
  function note(wave: OscillatorType, from: number, at: number, lasts: number, loud: number, to = from) {
    const source = new OscillatorNode(context, { type: wave, frequency: from });
    source.frequency.setValueAtTime(from, at);
    if (to !== from) source.frequency.exponentialRampToValueAtTime(to, at + lasts);
    source.connect(fade(at, lasts, loud));
    source.start(at);
    source.stop(at + lasts);
  }
  /** A tap on the tin drum. */
  function tap(at: number, loud: number) {
    const source = new AudioBufferSourceNode(context, { buffer: hiss });
    source.connect(new BiquadFilterNode(context, { type: 'bandpass', frequency: 2300, Q: 0.8 })).connect(fade(at, 0.09, loud));
    source.start(at, Math.random() * 0.1);
    source.stop(at + 0.09);
  }

  function playStep(at: number, gap: number, round: number) {
    const i = step % TUNE.length;
    const beat = i % BAR;
    const bar = Math.floor(i / BAR);
    const chord = CHORDS[bar]!;
    const half = TUNE[i]!;
    if (half !== null) {
      // The toy piano, a bit clanky.
      note('triangle', hertz(half), at, 0.5, 0.2);
      note('sine', hertz(half) * 3.01, at, 0.16, 0.06);
      note('square', hertz(half - 12), at, gap * 0.9, 0.035);
      // The kazoo, for the big finish.
      if (round >= ROUNDS) note('sawtooth', hertz(half - 12) * 0.985, at, gap * 1.7, 0.06, hertz(half - 12));
    }
    // Stomp, stomp.
    if (beat % 4 === 0) {
      const low = hertz((beat ? chord[2] - 12 : chord[0]) - 24);
      note('triangle', low * 1.5, at, 0.34, 0.42, low);
      note('sine', 110, at, 0.14, 0.3, 48);
    }
    if (beat % 4 === 2) for (const n of chord) note('triangle', hertz(n - 12), at, gap * 0.6, 0.055);
    // Rum, tum, and a roll into every other bar.
    if (beat % 2 === 0) tap(at, beat % 4 === 2 ? 0.16 : 0.08);
    if (bar % 2 && beat >= 5) for (const n of [0, 0.5]) tap(at + n * gap, 0.05 + (beat - 5) * 0.03);
    // The glockenspiel, up and down the chord.
    if (round >= 2 && beat % 2 === 1) note('sine', hertz(chord[[0, 1, 2, 1][(beat - 1) / 2]!]! + 24), at, 0.4, 0.05);
  }

  return {
    update(state) {
      const now = context.currentTime;
      // While the browser blocks sound, nothing's lined up, or it would all come out at once later.
      const wanted = isMarching(state) && context.state === 'running';
      if (wanted !== playing) {
        playing = wanted;
        // It stops dead, even in the middle of a note.
        volume.gain.cancelScheduledValues(now);
        volume.gain.setTargetAtTime(wanted ? VOLUME : 0, now, wanted ? 0.02 : 0.006);
        if (wanted) [step, nextAt] = [0, now + 0.2];
      }
      if (!playing) return;
      // Back from the background: don't play everything that was missed.
      if (nextAt < now) nextAt = now + 0.02;
      while (nextAt < now + 0.15) {
        const gap = 60 / paceFor(state);
        playStep(nextAt, gap, state.round);
        step++;
        nextAt += gap;
      }
    },
    stop: () => volume.disconnect(),
  };
}
