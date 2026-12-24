import type { GameAudio } from '@lobster/game-sdk';
import { clamp } from './places.ts';

/**
 * The day's music and its animals: a cheerful tune that speeds up toward sunset, birds in the morning, and
 * crickets at the end of the day. It's all made from simple waves, a moment ahead of when it's heard.
 */

/** How loud the tune and the animals are. They sit under the stomps. */
const TUNE_VOLUME = 0.42;
const ANIMAL_VOLUME = 0.5;
/** Half beats a minute at sunrise and at sunset. */
const SLOW = 208;
const FAST = 352;

/** Notes in hertz, one each half beat; 0 is a rest. Two bars each of C, A minor, F and G. */
const TUNE = [
  659, 0, 784, 659, 523, 0, 587, 0, 659, 0, 523, 0, 392, 0, 0, 0,
  659, 0, 880, 784, 659, 0, 523, 0, 587, 659, 523, 0, 440, 0, 0, 0,
  698, 0, 880, 698, 523, 0, 698, 0, 880, 0, 784, 698, 659, 0, 587, 0,
  587, 0, 784, 587, 494, 0, 587, 659, 698, 659, 587, 494, 587, 0, 0, 0,
];
const CHORDS = [
  { bass: [130.8, 98], notes: [262, 330, 392] },
  { bass: [110, 164.8], notes: [262, 330, 440] },
  { bass: [87.3, 130.8], notes: [262, 349, 440] },
  { bass: [98, 146.8], notes: [247, 294, 392] },
];

/** How fast the tune goes. It hurries most as sunset gets near. */
export const paceAt = (day: number) => SLOW + (FAST - SLOW) * clamp(day, 0, 1) ** 1.6;
/** How many birds and crickets there are, from 0 to 1. */
export const birdsAt = (day: number) => clamp(1.4 - day / 0.22, 0, 1);
export const cricketsAt = (day: number) => clamp((day - 0.74) / 0.18, 0, 1);

export interface Music {
  /** Call it every frame. The tune fades out when `on` is false, and the animals carry on. */
  update(on: boolean, day: number): void;
  stop(): void;
}

export function createMusic({ context, output }: GameAudio): Music {
  const tune = new GainNode(context, { gain: 0 });
  const animals = new GainNode(context, { gain: ANIMAL_VOLUME });
  tune.connect(output);
  animals.connect(output);
  let step = 0;
  let nextAt = 0;
  let playing = false;
  let birdAt = 0;
  let cricketAt = 0;

  function note(into: AudioNode, wave: OscillatorType, from: number, at: number, lasts: number, loud: number, to = from) {
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + Math.min(0.012, lasts * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0005, at + lasts);
    gain.connect(into);
    const source = new OscillatorNode(context, { type: wave, frequency: from });
    source.frequency.setValueAtTime(from, at);
    if (to !== from) source.frequency.exponentialRampToValueAtTime(to, at + lasts);
    source.connect(gain);
    source.start(at);
    source.stop(at + lasts);
  }

  /** A plucked tune over an oom-pah bass. */
  function playStep(at: number, gap: number) {
    const i = step % TUNE.length;
    const pitch = TUNE[i]!;
    const { bass, notes } = CHORDS[Math.floor(i / 16)]!;
    if (pitch) {
      note(tune, 'triangle', pitch, at, gap * 1.7, 0.2);
      note(tune, 'sine', pitch * 2, at, gap * 0.8, 0.05);
    }
    if (i % 4 === 0) note(tune, 'triangle', bass[(i / 4) % 2]!, at, gap * 1.8, 0.3);
    if (i % 4 === 2) for (const n of notes) note(tune, 'triangle', n, at, gap * 0.7, 0.06);
  }

  /** A few quick chirps, each bird a little different. */
  function chirp(at: number, loud: number) {
    const from = 2300 + Math.random() * 1500;
    const up = Math.random() < 0.5 ? 1.35 : 0.72;
    const times = 2 + Math.floor(Math.random() * 4);
    const gap = 0.09 + Math.random() * 0.06;
    for (let i = 0; i < times; i++) note(animals, 'sine', from, at + i * gap, gap * 0.8, 0.07 * loud, from * up);
  }

  /** Three quick pulses. */
  function cricket(at: number, loud: number) {
    const pitch = Math.random() < 0.5 ? 4300 : 4700;
    for (let i = 0; i < 3; i++) note(animals, 'sine', pitch, at + i * 0.05, 0.045, 0.045 * loud);
  }

  return {
    update(on, day) {
      const now = context.currentTime;
      // While the browser blocks sound, nothing's lined up, or it would all come out at once later.
      const ready = context.state === 'running';
      const wanted = on && ready;
      if (wanted !== playing) {
        playing = wanted;
        tune.gain.setTargetAtTime(wanted ? TUNE_VOLUME : 0, now, 0.25);
        if (wanted) [step, nextAt] = [0, now + 0.05];
      }
      if (!ready) return;
      if (birdAt < now) {
        const birds = birdsAt(day);
        if (birds > 0 && birdAt > 0) chirp(now + 0.02, 0.5 + Math.random() * 0.5);
        birdAt = now + (0.5 + Math.random() * 1.6) / Math.max(0.3, birds);
      }
      if (cricketAt < now) {
        const crickets = cricketsAt(day);
        if (crickets > 0) cricket(now + 0.02, crickets);
        cricketAt = now + 0.34 + Math.random() * 0.22;
      }
      if (!playing) return;
      // Back from the background: don't play everything that was missed.
      if (nextAt < now) nextAt = now + 0.02;
      while (nextAt < now + 0.15) {
        const gap = 60 / paceAt(day);
        playStep(nextAt, gap);
        step++;
        nextAt += gap;
      }
    },
    stop() {
      tune.disconnect();
      animals.disconnect();
    },
  };
}
