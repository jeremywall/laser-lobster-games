import type { GameAudio } from '@lobster/game-sdk';
import { clamp } from './room.ts';
import type { RoomId } from './room.ts';

/**
 * The zoo's music: a cheerful oom-pah tune on a tinny loudspeaker, which gets stranger every day. The notes start to
 * wobble, some come out wrong, the beat limps, and by the last day the animals have joined in. In the office there's a
 * typewriter too. It's our own tune, made from simple waves a moment ahead of when it's heard.
 */

/** How loud it is. It sits under everything else. */
const VOLUME = 0.36;
/** Half beats a minute. */
const PACE = 300;

/** Notes as half steps up from middle C, one each half beat; null is a rest. Two bars each of C, F, G and C. */
const _ = null;
const TUNE = [
  7, _, 12, _, 11, 12, 16, _, 12, _, 7, _, 4, _, 7, _,
  9, _, 12, _, 11, 12, 17, _, 12, _, 9, _, 5, _, 9, _,
  11, _, 14, _, 13, 14, 19, _, 17, _, 14, _, 11, _, 7, _,
  12, _, 16, 14, 12, _, 7, _, 12, _, _, 7, 12, _, _, _,
];
const CHORDS = [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]] as const;
export const STEPS = TUNE.length;

const hertz = (half: number) => 261.63 * 2 ** (half / 12);

/** How strange the music is, from 0 on the first day to 1 on the last. */
export const strangeness = (day: number, days: number) => (days > 1 ? clamp((day - 1) / (days - 1), 0, 1) : 0);

export interface Step {
  /** The tune's note, in half steps up from middle C, once it's gone wrong or not. */
  note: number | null;
  /** How far it slides while it sounds, in half steps. */
  bend: number;
  /** How late it comes, as a share of a half beat. */
  late: number;
  /** An animal sings it instead. */
  animal: boolean;
}

/** One step of the tune, on a day this strange. The same every time round, so it sounds like someone wrote it that way. */
export function stepAt(i: number, strange: number): Step {
  const n = i % STEPS;
  const note = TUNE[n]!;
  const wrong = strange > 0.35 && n % 11 === 6;
  return {
    note: note === null ? null : note + (wrong ? (n % 2 ? 1 : 6) : 0),
    bend: strange * (n % 5 === 2 ? 2.5 : n % 7 === 4 ? -3 : 0),
    // Every other half beat limps.
    late: n % 2 ? strange * 0.38 : 0,
    animal: strange > 0.45 && Math.floor(n / 8) % 2 === 1,
  };
}

export interface Music {
  /** Call it every frame. It fades out when `on` is false. */
  update(on: boolean, strange: number, room: RoomId): void;
  stop(): void;
}

export function createMusic({ context, output }: GameAudio): Music {
  const volume = new GainNode(context, { gain: 0 });
  volume.connect(output);
  let step = 0;
  let nextAt = 0;
  let playing = false;

  function note(wave: OscillatorType, from: number, at: number, lasts: number, loud: number, to = from) {
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + Math.min(0.012, lasts * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0005, at + lasts);
    gain.connect(volume);
    const source = new OscillatorNode(context, { type: wave, frequency: from });
    source.frequency.setValueAtTime(from, at);
    if (to !== from) source.frequency.exponentialRampToValueAtTime(to, at + lasts);
    source.connect(gain);
    source.start(at);
    source.stop(at + lasts);
  }

  function playStep(i: number, at: number, gap: number, strange: number, room: RoomId) {
    const { note: tune, bend, late, animal } = stepAt(i, strange);
    const n = i % STEPS;
    const when = at + late * gap;
    if (tune !== null) {
      const from = hertz(tune);
      const to = hertz(tune + bend);
      if (animal) {
        // Somebody in the crowd knows this one.
        note('sawtooth', from * 0.94, when, gap * 1.5, 0.05, to * 1.03);
        note('square', from / 2, when, gap * 1.2, 0.03, to / 2);
      } else {
        note('triangle', from, when, gap * 1.6, 0.2, to);
        note('sine', from * 2, when, gap * 0.8, 0.05, to * 2);
      }
    }
    const chord = CHORDS[Math.floor(n / 16)]!;
    // Oom...
    if (n % 4 === 0) {
      const low = hertz(chord[n % 8 ? 2 : 0] - (n % 8 ? 24 : 12) - 12);
      note('triangle', low, at, gap * 1.8, 0.34, low * (1 - strange * 0.08));
      note('sine', low * 2, at, gap, 0.1);
    }
    // ...pah.
    if (n % 4 === 2) for (const half of chord) note('triangle', hertz(half + (strange > 0.7 && n % 16 === 14 ? 1 : 0)), when, gap * 0.7, 0.06);
    if (room === 'office') {
      if ([0, 1, 3, 4, 6].includes(n % 8)) note('square', 1500 + ((n * 7) % 5) * 130, when, 0.025, 0.035);
      // Ding! goes the end of the line.
      if (n % 32 === 31) note('sine', 2093, at, 0.5, 0.07);
    }
  }

  return {
    update(on, strange, room) {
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
      while (nextAt < now + 0.15) {
        // It hurries and dawdles, a bar at a time, more every day.
        const gap = (60 / PACE) * (1 + strange * 0.14 * Math.sin((step / 16) * Math.PI));
        playStep(step, nextAt, gap, strange, room);
        step++;
        nextAt += gap;
      }
    },
    stop: () => volume.disconnect(),
  };
}
