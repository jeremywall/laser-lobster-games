import type { GameAudio } from '@lobster/game-sdk';

/**
 * Sneaky music: a tiptoeing bass and a plucked tune, for creeping round a dark house. The more ghosts there are, the
 * more joins in and the quicker it goes. It's all made from simple waves, a moment ahead of when it's heard.
 */

/** How loud it is. It sits under everything that happens. */
const VOLUME = 0.42;
/** Half beats a minute with no ghosts, and how much quicker each layer makes it. */
const SLOW = 204;
const QUICKER = 12;
/** How many ghosts it takes for each layer to join in. */
const JOINS = [0, 1, 4, 8, 16] as const;

/** How much is playing, from 1 (nobody but the living) to 5. */
export const layersFor = (ghosts: number) => JOINS.filter((n) => ghosts >= n).length;
export const paceFor = (layers: number) => SLOW + QUICKER * (layers - 1);

/** Notes in hertz, one each half beat; 0 is a rest. Two bars each of A minor, D minor, E and A minor. */
const TUNE = [
  440, 0, 523, 494, 440, 0, 415, 0, 440, 0, 0, 659, 0, 0, 622, 0,
  587, 0, 698, 659, 587, 0, 554, 0, 587, 0, 0, 440, 0, 0, 0, 0,
  494, 0, 659, 587, 494, 0, 415, 0, 330, 0, 415, 0, 494, 0, 587, 0,
  523, 494, 440, 0, 415, 0, 440, 0, 220, 0, 0, 0, 0, 0, 0, 0,
];
/** The parts of the tune that play before any ghosts have joined in: every other phrase. */
const isQuietPart = (i: number) => i % 32 < 16;
const CHORDS = [
  { bass: [110, 82.4], notes: [523, 659], high: [880, 1047] },
  { bass: [146.8, 110], notes: [587, 698], high: [880, 1175] },
  { bass: [82.4, 123.5], notes: [494, 587], high: [831, 988] },
  { bass: [110, 82.4], notes: [523, 659], high: [880, 1319] },
];

export interface Music {
  /** Call it every frame. It fades out when `on` is false. */
  update(on: boolean, ghosts: number): void;
  stop(): void;
}

export function createMusic({ context, output }: GameAudio): Music {
  const volume = new GainNode(context, { gain: 0 });
  volume.connect(output);
  let step = 0;
  let nextAt = 0;
  let playing = false;

  /** With `rises`, it swells in slowly instead of being plucked. */
  function note(wave: OscillatorType, from: number, at: number, lasts: number, loud: number, to = from, rises = 0.008) {
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + rises);
    gain.gain.exponentialRampToValueAtTime(0.0005, at + lasts);
    gain.connect(volume);
    const source = new OscillatorNode(context, { type: wave, frequency: from });
    source.frequency.setValueAtTime(from, at);
    if (to !== from) source.frequency.exponentialRampToValueAtTime(to, at + lasts);
    source.connect(gain);
    source.start(at);
    source.stop(at + lasts);
  }

  function playStep(at: number, gap: number, layers: number) {
    const i = step % TUNE.length;
    const { bass, notes, high } = CHORDS[Math.floor(i / 16)]!;
    // Tip, toe: a low pluck on every beat, one foot then the other.
    if (i % 2 === 0) note('triangle', bass[(i / 2) % 2]!, at, 0.24, 0.34);
    const pitch = TUNE[i]!;
    if (pitch && (layers >= 2 || isQuietPart(i))) {
      note('triangle', pitch, at, 0.26, 0.17);
      note('sine', pitch * 2, at, 0.12, 0.05);
    }
    if (layers >= 3 && i % 2 === 1) for (const n of notes) note('triangle', n, at, 0.11, 0.055);
    if (layers >= 4) {
      // Little bones: a tick on every half beat, and one between now and then.
      note('square', i % 4 === 2 ? 2100 : 2900, at, 0.03, 0.03);
      if (i % 4 === 3) note('square', 2500, at + gap / 2, 0.03, 0.025);
      if (i % 8 === 6) high.forEach((from, n) => note('sine', from, at + (n * gap) / 2, 0.3, 0.05));
    }
    // A ghostly wail that slides up and back.
    if (layers >= 5 && i % 16 === 0) note('sine', high[0]!, at, gap * 8, 0.06, high[1]!, gap * 3);
    if (layers >= 5 && i % 16 === 8) note('sine', high[1]!, at, gap * 8, 0.06, high[0]!, gap * 2);
  }

  return {
    update(on, ghosts) {
      const now = context.currentTime;
      // While the browser blocks sound, nothing's lined up, or it would all come out at once later.
      const wanted = on && context.state === 'running';
      if (wanted !== playing) {
        playing = wanted;
        volume.gain.setTargetAtTime(wanted ? VOLUME : 0, now, 0.12);
        if (wanted) [step, nextAt] = [0, now + 0.05];
      }
      if (!playing) return;
      // Back from the background: don't play everything that was missed.
      if (nextAt < now) nextAt = now + 0.02;
      const layers = layersFor(ghosts);
      while (nextAt < now + 0.15) {
        const gap = 60 / paceFor(layers);
        playStep(nextAt, gap, layers);
        step++;
        nextAt += gap;
      }
    },
    stop: () => volume.disconnect(),
  };
}
