import type { GameAudio } from '@lobster/game-sdk';

/**
 * The museum's quiet night music: slow music-box notes over a low hum. As the flashlight's beam
 * gets closer it speeds up, a heartbeat comes in and the notes turn sour. It's all made from
 * simple waves, a moment ahead of when it's heard.
 */

/** How loud it is. It sits under the footsteps and scraping. */
const VOLUME = 0.5;
/** Steps a minute, calm and tense. */
const CALM = 132;
const TENSE = 264;
/** How quickly it tightens up, and how slowly it relaxes, per second. */
const TIGHTEN = 5;
const RELAX = 1.2;

/** Notes in hertz, one a step; 0 is a rest. A minor, then F. */
const TUNE = [
  440, 0, 659, 0, 523, 0, 0, 0, 494, 0, 659, 0, 440, 0, 0, 0,
  440, 0, 698, 0, 523, 0, 0, 0, 587, 0, 523, 0, 415, 0, 0, 0,
];
/** The low hum under each half of the tune. */
const HUM = [110, 87.3];

export interface Music {
  /** Call it every frame. `tension` is from 0, calm, to 1, in the beam. It fades out when `on` is false. */
  update(on: boolean, tension: number, dt: number): void;
  stop(): void;
}

export function createMusic({ context, output }: GameAudio): Music {
  const volume = new GainNode(context, { gain: 0 });
  volume.connect(output);
  let step = 0;
  let nextAt = 0;
  let playing = false;
  let tense = 0;

  function note(wave: OscillatorType, from: number, at: number, lasts: number, loud: number, to = from) {
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + Math.min(0.4, lasts * 0.1));
    gain.gain.exponentialRampToValueAtTime(0.0005, at + lasts);
    gain.connect(volume);
    const source = new OscillatorNode(context, { type: wave, frequency: from });
    source.frequency.setValueAtTime(from, at);
    if (to !== from) source.frequency.exponentialRampToValueAtTime(to, at + lasts);
    source.connect(gain);
    source.start(at);
    source.stop(at + lasts);
  }

  function playStep(at: number, gap: number) {
    const i = step % TUNE.length;
    const pitch = TUNE[i]!;
    if (pitch) {
      note('triangle', pitch, at, 1.3, 0.09);
      // Tense: a sour note a half step up, right behind it.
      if (tense > 0.35) note('triangle', pitch * 1.0595, at + gap * 0.5, 0.5, 0.07 * tense);
    }
    if (i % 16 === 0) note('sine', HUM[i / 16]!, at, gap * 16, 0.16);
    // The heartbeat: two low thumps.
    if (tense > 0.2 && i % 4 < 2) note('sine', i % 4 ? 62 : 74, at, 0.2, 0.5 * tense, 40);
  }

  return {
    update(on, tension, dt) {
      const now = context.currentTime;
      tense += (tension - tense) * (1 - Math.exp(-(tension > tense ? TIGHTEN : RELAX) * dt));
      const wanted = on && context.state === 'running';
      if (wanted !== playing) {
        playing = wanted;
        volume.gain.setTargetAtTime(wanted ? VOLUME : 0, now, 0.4);
        if (wanted) [step, nextAt] = [0, now + 0.05];
      }
      if (!playing) return;
      // Back from the background: don't play everything that was missed.
      if (nextAt < now) nextAt = now + 0.02;
      while (nextAt < now + 0.15) {
        const gap = 60 / (CALM + (TENSE - CALM) * tense);
        playStep(nextAt, gap);
        step++;
        nextAt += gap;
      }
    },
    stop: () => volume.disconnect(),
  };
}
