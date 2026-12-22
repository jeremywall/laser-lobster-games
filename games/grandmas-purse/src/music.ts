import type { GameAudio } from '@lobster/game-sdk';
import { clamp } from './purse.ts';

/**
 * Grandma's silly tune: an oom-pah bass under a kazoo. It hurries as her hand gets close, wobbles more and more out of tune as the
 * game gets weirder, and goes muffled when she shuts the purse. It's all made from simple waves, a moment ahead of when it's heard.
 */

/** How loud it is. It sits under everything else. */
const VOLUME = 0.36;
/** Half beats a minute, with no hand about and as it closes. */
const SLOW = 224;
const FAST = 440;
/** How quickly it speeds up and calms down again, per second. */
const HURRIES = 4;
const CALMS = 1.6;
/** How high a pitch gets through, in hertz, with the purse open and shut. */
const OPEN = 9000;
const SHUT = 380;

/** Notes in hertz, one each half beat; 0 is a rest. Two bars each of F, C7, C7 and F. */
const TUNE = [
  349, 0, 440, 0, 523, 523, 440, 0, 587, 523, 440, 349, 440, 0, 0, 262,
  330, 0, 392, 0, 466, 466, 392, 0, 523, 466, 392, 330, 392, 0, 0, 262,
  330, 392, 466, 0, 587, 0, 523, 0, 466, 0, 392, 466, 440, 392, 330, 0,
  349, 440, 523, 440, 698, 0, 523, 440, 349, 0, 262, 0, 349, 0, 0, 0,
];
const CHORDS = [
  { bass: [87.3, 65.4], notes: [220, 262, 349] },
  { bass: [65.4, 98], notes: [233, 262, 330] },
  { bass: [98, 65.4], notes: [233, 262, 330] },
  { bass: [87.3, 65.4], notes: [220, 262, 349] },
];

/** How fast it goes. `near` is from 0, with no hand about, to 1 as it closes. */
export const paceAt = (near: number) => SLOW + (FAST - SLOW) * clamp(near, 0, 1);

export interface Music {
  /** Call it every frame. `weird` is from 0 to 1 too. It fades out when `on` is false. */
  update(on: boolean, near: number, weird: number, shut: boolean, dt: number): void;
  stop(): void;
}

export function createMusic({ context, output }: GameAudio): Music {
  const volume = new GainNode(context, { gain: 0 });
  const muffle = new BiquadFilterNode(context, { type: 'lowpass', frequency: OPEN });
  muffle.connect(volume).connect(output);
  let step = 0;
  let nextAt = 0;
  let playing = false;
  let wasShut = false;
  let hurry = 0;

  function note(wave: OscillatorType, from: number, at: number, lasts: number, loud: number, to = from) {
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + Math.min(0.012, lasts * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0005, at + lasts);
    gain.connect(muffle);
    const source = new OscillatorNode(context, { type: wave, frequency: from });
    source.frequency.setValueAtTime(from, at);
    if (to !== from) source.frequency.exponentialRampToValueAtTime(to, at + lasts);
    source.connect(gain);
    source.start(at);
    source.stop(at + lasts);
  }

  function playStep(at: number, gap: number, weird: number) {
    const i = step % TUNE.length;
    const pitch = TUNE[i]!;
    const { bass, notes } = CHORDS[Math.floor(i / 16)]!;
    /** Off by up to a half step or so, and sliding back. */
    const off = 1 + weird * 0.07 * Math.sin(step * 2.3);
    if (pitch) {
      note('sawtooth', pitch * off, at, gap * 1.3, 0.055, pitch / off);
      note('square', pitch * 2 * off, at, gap * 0.8, 0.018, pitch * 2);
    }
    if (i % 4 === 0) note('triangle', bass[(i / 4) % 2]! * 2, at, gap * 1.6, 0.34, bass[(i / 4) % 2]!);
    if (i % 4 === 2) for (const n of notes) note('triangle', n * off, at, gap * 0.6, 0.07);
    // A boing, or a slide whistle, more often the weirder it is.
    if (i % 8 === 7 && Math.random() < weird * 0.8) {
      if (Math.random() < 0.5) note('sine', 180, at, gap * 1.8, 0.16, 620);
      else note('sine', 1400, at, gap * 2, 0.05, 500);
    }
  }

  return {
    update(on, near, weird, shut, dt) {
      const now = context.currentTime;
      hurry += (near - hurry) * (1 - Math.exp(-(near > hurry ? HURRIES : CALMS) * dt));
      const wanted = on && context.state === 'running';
      if (wanted !== playing) {
        playing = wanted;
        volume.gain.setTargetAtTime(wanted ? VOLUME : 0, now, 0.3);
        if (wanted) [step, nextAt] = [0, now + 0.05];
      }
      if (shut !== wasShut) {
        wasShut = shut;
        muffle.frequency.setTargetAtTime(shut ? SHUT : OPEN, now, 0.08);
      }
      if (!playing) return;
      // Back from the background: don't play everything that was missed.
      if (nextAt < now) nextAt = now + 0.02;
      while (nextAt < now + 0.15) {
        const gap = 60 / paceAt(hurry);
        playStep(nextAt, gap, weird);
        step++;
        nextAt += gap;
      }
    },
    stop: () => volume.disconnect(),
  };
}
