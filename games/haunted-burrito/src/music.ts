import type { GameAudio } from '@lobster/game-sdk';
import { clamp } from './shared.ts';

/**
 * A haunted mariachi waltz, our own: two trumpets, a strummed guitar and a fat bass, in a spooky minor key, with a ghost
 * who hums along. It gets faster as the food gets smaller, and goes muffled while it's on the floor. It's all made
 * from simple waves, a moment ahead of when it's heard.
 */

/** How loud it is. It sits under everything else. */
const VOLUME = 0.25;
/** Half beats a minute with all of the food left, and with none. There are six to a bar. */
const SLOW = 260;
const FAST = 450;
/** How high a pitch gets through, in hertz, usually and while it's on the floor. */
const OPEN = 7000;
const MUFFLED = 420;

/** Notes in hertz, one each half beat; 0 is a rest. Sixteen bars, one to a line. */
export const TUNE = [
  330, 0, 440, 0, 523, 494,
  440, 0, 0, 330, 349, 330,
  415, 0, 494, 0, 587, 523,
  494, 0, 0, 0, 0, 0,
  587, 0, 523, 0, 494, 0,
  415, 0, 330, 0, 349, 415,
  440, 0, 523, 0, 330, 0,
  440, 0, 0, 0, 0, 0,
  349, 440, 587, 0, 587, 0,
  523, 494, 440, 0, 349, 0,
  330, 440, 523, 0, 523, 0,
  494, 440, 415, 0, 440, 0,
  494, 0, 494, 523, 587, 0,
  523, 0, 494, 0, 415, 0,
  440, 0, 330, 349, 415, 0,
  440, 0, 0, 0, 0, 0,
];
const A_MINOR = { bass: [110, 82.4], notes: [220, 262, 330, 440, 523] };
const E_SEVEN = { bass: [82.4, 123.5], notes: [247, 294, 330, 415, 494] };
const D_MINOR = { bass: [73.4, 110], notes: [220, 294, 349, 440, 587] };
/** Two bars of each. */
export const CHORDS = [A_MINOR, E_SEVEN, E_SEVEN, A_MINOR, D_MINOR, A_MINOR, E_SEVEN, A_MINOR];
const BAR = 6;

/** How fast it goes, with this much of the food left, from 0 to 1. */
export const paceFor = (left: number) => FAST + (SLOW - FAST) * clamp(left, 0, 1);
/** What the second trumpet plays: the next note of the chord down. */
export const under = (pitch: number, notes: readonly number[]) => [...notes].reverse().find((n) => n < pitch * 0.92) ?? pitch / 2;

export interface Music {
  /** Call it every frame. `left` is how much of the food there is, from 0 to 1. It fades out when `on` is false. */
  update(on: boolean, left: number, muffled: boolean): void;
  stop(): void;
}

export function createMusic({ context, output }: GameAudio): Music {
  const volume = new GainNode(context, { gain: 0 });
  const muffle = new BiquadFilterNode(context, { type: 'lowpass', frequency: OPEN });
  // Brass is bright, but not that bright.
  const brass = new BiquadFilterNode(context, { type: 'lowpass', frequency: 1900, Q: 1.5 });
  brass.connect(muffle);
  muffle.connect(volume).connect(output);
  let step = 0;
  let nextAt = 0;
  let playing = false;
  let wasMuffled = false;

  function note(wave: OscillatorType, from: number, at: number, lasts: number, loud: number, { to = from, rises = 0.01, into = muffle as AudioNode, wobble = 0 } = {}) {
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + rises);
    gain.gain.exponentialRampToValueAtTime(0.0005, at + lasts);
    gain.connect(into);
    const source = new OscillatorNode(context, { type: wave, frequency: from });
    source.frequency.setValueAtTime(from, at);
    if (to !== from) source.frequency.exponentialRampToValueAtTime(to, at + lasts);
    if (wobble > 0) {
      const shake = new OscillatorNode(context, { frequency: 6 });
      const depth = new GainNode(context, { gain: from * wobble });
      shake.connect(depth).connect(source.frequency);
      shake.start(at);
      shake.stop(at + lasts);
    }
    source.connect(gain);
    source.start(at);
    source.stop(at + lasts);
  }

  function playStep(at: number, gap: number) {
    const i = step % TUNE.length;
    const bar = Math.floor(i / BAR);
    const beat = i % BAR;
    const { bass, notes } = CHORDS[Math.floor(bar / 2)]!;
    // Oom, chack, chack.
    if (beat === 0) note('triangle', bass[bar % 2]! * 1.5, at, gap * 2.2, 0.5, { to: bass[bar % 2]! });
    if (beat === 2 || beat === 4) notes.slice(0, 4).forEach((n, string) => note('triangle', n, at + string * 0.012, gap * 0.9, 0.1));
    if (beat === 5 && bar % 2 === 1) notes.slice(1, 4).reverse().forEach((n, string) => note('triangle', n, at + string * 0.01, gap * 0.5, 0.06));
    const pitch = TUNE[i]!;
    if (pitch) {
      // It holds on until the next note.
      let long = 1;
      while (long < BAR && TUNE[(i + long) % TUNE.length] === 0) long++;
      const lasts = gap * (long + 0.3);
      const wobble = long > 2 ? 0.012 : 0;
      note('sawtooth', pitch, at, lasts, 0.17, { rises: 0.025, into: brass, wobble });
      note('sawtooth', under(pitch, notes), at, lasts, 0.11, { rises: 0.025, into: brass, wobble });
    }
    // The ghost slides in where the trumpets stop for breath.
    if (beat === 1 && (bar === 3 || bar === 7 || bar === 15)) {
      note('sine', notes[3]! * 2, at, gap * 2.6, 0.12, { to: notes[4]! * 2, rises: gap, wobble: 0.02 });
      note('sine', notes[4]! * 2, at + gap * 2.2, gap * 2.8, 0.12, { to: notes[2]! * 2, rises: gap * 0.6, wobble: 0.02 });
    }
  }

  return {
    update(on, left, muffled) {
      const now = context.currentTime;
      // While the browser blocks sound, nothing's lined up, or it would all come out at once later.
      const wanted = on && context.state === 'running';
      if (wanted !== playing) {
        playing = wanted;
        volume.gain.setTargetAtTime(wanted ? VOLUME : 0, now, 0.2);
        if (wanted) [step, nextAt] = [0, now + 0.05];
      }
      if (muffled !== wasMuffled) {
        wasMuffled = muffled;
        muffle.frequency.setTargetAtTime(muffled ? MUFFLED : OPEN, now, 0.08);
      }
      if (!playing) return;
      // Back from the background: don't play everything that was missed.
      if (nextAt < now) nextAt = now + 0.02;
      while (nextAt < now + 0.15) {
        const gap = 60 / paceFor(left);
        playStep(nextAt, gap);
        step++;
        nextAt += gap;
      }
    },
    stop: () => volume.disconnect(),
  };
}
