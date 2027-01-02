import type { GameAudio } from '@lobster/game-sdk';
import { bakeDrum, DRUMS } from './drums.ts';
import { barAt, barOf, bounced, ENDING_BARS, LAST_BARS, scoreBar, scoreEnding, stepIn, STEPS } from './tune.ts';
import type { Drum, Hit, Level, Note, Part, Score, Tune } from './tune.ts';

/**
 * Plays a tune (tune.ts) with simple waves, a moment before it's heard. It keeps time with the game's
 * clock, so everybody hears the same bar at once and the quick bit starts right on the last 30 s.
 */

/** The music setting, and how loud each choice is. */
export const VOLUMES = { normal: 1, low: 0.45, off: 0 } as const;
export type Volume = keyof typeof VOLUMES;
export const VOLUME_NAMES: Record<Volume, string> = { normal: 'Normal', low: 'Low', off: 'Off' };
/** What the music button goes to next. */
export const nextVolume = (v: Volume): Volume => (v === 'normal' ? 'low' : v === 'low' ? 'off' : 'normal');
/** Anything that isn't a choice, such as nothing saved yet, is normal. */
export const readVolume = (saved: string | null): Volume => (saved !== null && Object.hasOwn(VOLUMES, saved) ? (saved as Volume) : 'normal');
const SAVED = 'dogfight-club-music';
export function savedVolume(): Volume {
  try { return readVolume(localStorage.getItem(SAVED)); } catch { return 'normal'; }
}
export function saveVolume(v: Volume): void {
  try { localStorage.setItem(SAVED, v); } catch { /* It just won't be remembered. */ }
}

/** How loud it all is at normal, which is under the other sounds. */
const MIX = 0.26;
/** And each part. */
const LOUD: Record<Part, number> = { tuba: 0.3, horns: 0.05, whistle: 0.115, reeds: 0.055, bells: 0.06 };
const BEATS: Record<Drum, number> = { bass: 0.42, snare: 0.2, clash: 0.11, splash: 0.16, woof: 0.3 };
/** From left, -1, to right, 1. The tuba and the bass drum are in the middle. */
const SIDES: Record<Part, number> = { tuba: 0, horns: -0.35, whistle: 0.15, reeds: 0.45, bells: -0.2 };
/** Seconds each takes to get going, and to die away after. */
const SHAPES: Record<Part, readonly [rise: number, fall: number]> = { tuba: [0.018, 0.09], horns: [0.012, 0.07], whistle: [0.03, 0.09], reeds: [0.05, 0.14], bells: [0.002, 0.5] };
/** Notes are handed to the browser this many seconds early, so a slow frame doesn't leave a gap. */
export const AHEAD = 0.4;
/** Further off the game's clock than this, and it jumps to where it should be. Any less and it eases back. */
const ADRIFT = 0.15;
/** The most notes and drums at once. The fullest bars need fewer, so nothing's usually left out. */
export const MOST_NOTES = 24;

const hertz = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12);

export interface Now {
  /** Seconds since the last 30 s began: below 0 before that. */
  at: number;
  /** Whether you won, once the game's over. */
  won: boolean | null;
}

export class Music {
  /** The most notes there have been at once. */
  most = 0;
  /** The bar that's being handed over, and how much of the band's in it. */
  bar: number | null = null;
  level: Level = 0;
  private context: AudioContext;
  private out: GainNode;
  private hush: GainNode;
  private into: Record<Part, AudioNode>;
  private wobble: OscillatorNode;
  private vibrato: GainNode;
  /** Made one a frame as the music starts, or when they're first needed. */
  private drums = new Map<Drum, AudioBuffer>();
  private tune: Tune;
  private pickLevel: () => Level;
  private volume: Volume;
  private hidden = false;
  private score: Score = { notes: [], hits: [] };
  private step = 0;
  /** When the next step is heard, on the sound clock. */
  private nextAt = 0;
  /** When each note that's been handed over starts and ends. */
  private given: { at: number; end: number }[] = [];
  private ended = false;

  /** `pickLevel` is asked how much to play as each bar starts. */
  constructor({ context, output }: GameAudio, tune: Tune, volume: Volume, pickLevel: () => Level) {
    this.context = context;
    this.tune = tune;
    this.volume = volume;
    this.pickLevel = pickLevel;
    this.hush = new GainNode(context, { gain: 1 });
    this.out = new GainNode(context, { gain: MIX * VOLUMES[volume] });
    this.out.connect(this.hush).connect(output);
    const place = (part: Part, type: BiquadFilterType, frequency: number, Q: number): AudioNode => {
      const tone = new BiquadFilterNode(context, { type, frequency, Q });
      tone.connect(new StereoPannerNode(context, { pan: SIDES[part] })).connect(this.out);
      return tone;
    };
    this.into = {
      tuba: place('tuba', 'lowpass', 520, 1.4), horns: place('horns', 'lowpass', 1500, 0.8), whistle: place('whistle', 'lowpass', 5000, 0.5),
      reeds: place('reeds', 'lowpass', 1100, 1.2), bells: place('bells', 'highpass', 600, 0.5),
    };
    // Whistling wavers a little.
    this.wobble = new OscillatorNode(context, { frequency: 5.6 });
    this.vibrato = new GainNode(context, { gain: 14 });
    this.wobble.connect(this.vibrato);
    this.wobble.start();
  }

  private drum(name: Drum): AudioBuffer {
    const made = this.drums.get(name);
    if (made) return made;
    const samples = bakeDrum(name, this.context.sampleRate);
    const buffer = this.context.createBuffer(1, samples.length, this.context.sampleRate);
    buffer.copyToChannel(samples, 0);
    this.drums.set(name, buffer);
    return buffer;
  }

  /** Notes being heard right now. */
  get playing(): number {
    const now = this.context.currentTime;
    return this.given.filter((n) => n.at <= now && n.end > now).length;
  }

  setVolume(v: Volume): void {
    this.volume = v;
    this.out.gain.setTargetAtTime(MIX * VOLUMES[v], this.context.currentTime, 0.05);
  }

  /** Fades out while the game's in the background, where nothing calls `update`, and back in after. */
  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.hush.gain.setTargetAtTime(hidden ? 0 : 1, this.context.currentTime, hidden ? 0.05 : 0.2);
  }

  /** Call it every frame. */
  update(game: Now): void {
    const { context, tune } = this;
    const now = context.currentTime;
    // Later, it finds its place again.
    if (this.ended || this.hidden || context.state !== 'running' || this.volume === 'off') return;
    const unmade = DRUMS[this.drums.size];
    if (unmade) this.drum(unmade);
    /** When a step of a bar should be heard, going by the game's clock. */
    const due = (bar: number, step: number) => now + barAt(tune, bar) + step * stepIn(tune, bar) - game.at;
    if (game.won !== null) return this.end(due(LAST_BARS, 0), game.won);
    // Just starting, or back from the background or a long freeze: pick up from the next step, without what was missed.
    if (this.bar === null || this.nextAt <= now || Math.abs(due(this.bar, this.step) - this.nextAt) > ADRIFT) {
      const soon = game.at + 0.06;
      let bar = barOf(tune, soon);
      let step = Math.ceil((soon - barAt(tune, bar)) / stepIn(tune, bar) - 1e-6);
      if (step >= STEPS) [bar, step] = [bar + 1, 0];
      if (bar >= LAST_BARS) return;
      this.bar = bar;
      this.step = step;
      this.nextAt = due(bar, step);
      // The band only changes on a bar line, so the rest of this one has what there was.
      if (step > 0) this.score = scoreBar(tune, bar, this.level);
    }
    while (this.nextAt < now + AHEAD && this.bar < LAST_BARS) {
      if (this.step === 0) {
        this.level = this.pickLevel();
        this.score = scoreBar(tune, this.bar, this.level);
      }
      const gap = stepIn(tune, this.bar);
      this.play(this.score, this.step, this.nextAt + (bounced(tune, this.step) - this.step) * gap, gap);
      // Lean toward the game's clock by a little each step, too little to hear.
      const off = due(this.bar, this.step) - this.nextAt;
      this.nextAt += gap + Math.max(-0.002, Math.min(0.002, off * 0.1));
      if (++this.step < STEPS) continue;
      this.step = 0;
      this.bar++;
    }
  }

  /** The ending, on the last bar line, or right away if the news came a little late. */
  private end(at: number, won: boolean): void {
    this.ended = true;
    this.bar = LAST_BARS;
    const now = this.context.currentTime;
    // Too late for it to make sense, such as when coming back to a finished game.
    if (at < now - 1.5) return;
    const start = Math.min(Math.max(now + 0.02, at), now + AHEAD + 0.1);
    const gap = stepIn(this.tune, 0) * (won ? 1 : 1.25);
    const ending = scoreEnding(this.tune, won);
    for (let step = 0; step < (ENDING_BARS + 1) * STEPS; step++) this.play(ending, step, start + step * gap, gap);
  }

  private play({ notes, hits }: Score, step: number, at: number, gap: number): void {
    for (const h of hits) if (h.step === step) this.hit(h, at);
    for (const n of notes) if (n.step === step) this.note(n, at, gap);
  }

  /** Whether there's room for a note, and counts it if so. */
  private room(at: number, end: number): boolean {
    const now = this.context.currentTime;
    this.given = this.given.filter((n) => n.end > now);
    const together = this.given.filter((n) => n.end > at && n.at < end).length + 1;
    if (together > MOST_NOTES) return false;
    this.most = Math.max(this.most, together);
    this.given.push({ at, end });
    return true;
  }

  private note({ part, lasts, pitch, loud }: Note, at: number, gap: number): void {
    const { context } = this;
    const [rise, fall] = SHAPES[part];
    // A tongue's width between notes, so the same one twice is heard twice.
    const long = part === 'bells' ? 0.05 : Math.max(rise + 0.02, lasts * gap - 0.035);
    const end = at + long + fall;
    if (!this.room(at, end)) return;
    const level = LOUD[part] * loud;
    const shape = new GainNode(context, { gain: 0 });
    shape.gain.setValueAtTime(0, at);
    shape.gain.linearRampToValueAtTime(level, at + rise);
    if (part === 'bells') {
      shape.gain.exponentialRampToValueAtTime(level * 0.01, end - 0.01);
    } else {
      // Brass barks and then holds.
      const held = part === 'tuba' || part === 'horns' ? level * 0.6 : level;
      shape.gain.linearRampToValueAtTime(held, at + long);
    }
    shape.gain.linearRampToValueAtTime(0, end);
    shape.connect(this.into[part]);

    const f = hertz(pitch);
    const wave = (type: OscillatorType, frequency: number, detune = 0, to: AudioNode = shape) => {
      const source = new OscillatorNode(context, { type, frequency, detune });
      source.connect(to);
      source.start(at);
      source.stop(end + 0.01);
      return source;
    };
    let last: OscillatorNode;
    if (part === 'tuba') {
      wave('sawtooth', f);
      last = wave('triangle', f, 4);
      // It scoops up into each note, which is most of what makes it sound like a tuba.
      last.frequency.setValueAtTime(f * 0.9, at);
      last.frequency.exponentialRampToValueAtTime(f, at + 0.05);
    } else if (part === 'horns') {
      last = wave('sawtooth', f, (pitch % 3) * 4 - 4);
    } else if (part === 'reeds') {
      last = wave('square', f, 3);
    } else if (part === 'bells') {
      // A bar of metal rings at one note, and faintly at one that doesn't match it.
      wave('sine', f);
      const faint = new GainNode(context, { gain: 0.22 });
      faint.connect(shape);
      last = wave('sine', f * 2.76, 0, faint);
    } else {
      last = wave('sine', f);
      last.frequency.setValueAtTime(f * 0.955, at);
      last.frequency.exponentialRampToValueAtTime(f, at + 0.04);
      if (lasts >= 3) this.vibrato.connect(last.detune);
    }
    last.onended = () => {
      if (part === 'whistle' && lasts >= 3) this.vibrato.disconnect(last.detune);
      shape.disconnect();
    };
  }

  private hit({ drum, loud }: Hit, at: number): void {
    const { context } = this;
    const buffer = this.drum(drum);
    if (!this.room(at, at + buffer.duration)) return;
    const source = new AudioBufferSourceNode(context, { buffer });
    const level = new GainNode(context, { gain: BEATS[drum] * loud });
    source.connect(level).connect(this.out);
    source.onended = () => level.disconnect();
    source.start(at);
  }

  stop(): void {
    this.ended = true;
    this.hush.gain.setTargetAtTime(0, this.context.currentTime, 0.03);
    // Once it's faded, so it doesn't click.
    setTimeout(() => {
      this.wobble.stop();
      this.hush.disconnect();
    }, 250);
  }
}
