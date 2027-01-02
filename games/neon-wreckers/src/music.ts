import type { GameAudio } from '@lobster/game-sdk';
import { bakeDrum, BAKED } from './drums.ts';
import type { Baked } from './drums.ts';
import { barAt, barOf, ENDING_BARS, placeOf, scoreBar, scoreEnding, SECTION, stepIn, STEPS } from './tune.ts';
import type { Drum, Hit, Level, Note, Part, Score, Tune } from './tune.ts';

/**
 * Plays a tune (tune.ts) with simple waves, a moment ahead of when it's heard. It keeps time with
 * the game's clock, so everybody hears the same bar at the same time and the big finish lands on
 * the last 30 s.
 */

/** The music setting, and how loud each choice is. */
export const VOLUMES = { normal: 1, low: 0.45, off: 0 } as const;
export type Volume = keyof typeof VOLUMES;
const KEY = 'neon-wreckers-music';
export const VOLUME_NAMES: Record<Volume, string> = { normal: 'Normal', low: 'Low', off: 'Off' };
/** What the music button goes to next. */
export const nextVolume = (v: Volume): Volume => (v === 'normal' ? 'low' : v === 'low' ? 'off' : 'normal');
/** Anything that isn't a choice, such as nothing saved yet, is normal. */
export const readVolume = (saved: string | null): Volume => (saved !== null && Object.hasOwn(VOLUMES, saved) ? (saved as Volume) : 'normal');
export function savedVolume(): Volume {
  try { return readVolume(localStorage.getItem(KEY)); } catch { return 'normal'; }
}
export function saveVolume(v: Volume): void {
  try { localStorage.setItem(KEY, v); } catch { /* Private browsing. */ }
}

/** How loud it all is at normal. It sits under the other sounds. */
const MIX = 0.33;
/** And each part. */
const LOUD: Record<Part, number> = { bass: 0.07, chords: 0.053, arp: 0.105, lead: 0.06 };
const DRUMS: Record<Drum, number> = { kick: 0.33, snare: 0.27, hat: 0.22, open: 0.2, tom: 0.17, crash: 0.22, rise: 0.1 };
/** Notes are handed to the browser this many seconds early, so a slow frame doesn't leave a gap. */
export const AHEAD = 0.4;
/** Further off the game's clock than this, and it jumps to where it should be. Any less and it eases back. */
const ADRIFT = 0.15;
/** The most notes and drums at once. The fullest bars need less, so nothing's usually left out. */
export const MOST_NOTES = 28;
/** How far the bass, chords and arpeggio dip with each kick. */
const DIP = 0.35;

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
  /** Bars started, and the parts in the last one. */
  bar: number | null = null;
  level: Level = 0;
  private context: AudioContext;
  private out: GainNode;
  private hush: GainNode;
  private pump: GainNode;
  private into: Record<Part, AudioNode>;
  private sides: [AudioNode, AudioNode];
  private bassTone: BiquadFilterNode;
  private vibrato: GainNode;
  private echoSend: GainNode;
  private drumBus: GainNode;
  private always: AudioScheduledSourceNode[] = [];
  /** Made one a frame as the music starts, or when they're first needed. */
  private drums = new Map<Baked, AudioBuffer>();
  private hiss: AudioBuffer;
  private tune: Tune;
  private pickLevel: () => Level;
  private volume: Volume;
  private hidden = false;
  private score: Score = { notes: [], hits: [] };
  private step = 0;
  /** The last bar it played from the start. */
  private started: number | null = null;
  /** When the next step is heard, on the sound clock. */
  private nextAt = 0;
  /** When each note that's been handed over starts and ends. */
  private given: { at: number; end: number }[] = [];
  private sung = 0;
  private ended = false;

  /** `pickLevel` is asked how much to play as each bar starts. */
  constructor({ context, output }: GameAudio, tune: Tune, volume: Volume, pickLevel: () => Level) {
    this.context = context;
    this.tune = tune;
    this.volume = volume;
    this.pickLevel = pickLevel;
    const gain = (to: AudioNode, level: number) => {
      const node = new GainNode(context, { gain: level });
      node.connect(to);
      return node;
    };
    const filter = (to: AudioNode, type: BiquadFilterType, frequency: number, Q = 0.7) => {
      const node = new BiquadFilterNode(context, { type, frequency, Q });
      node.connect(to);
      return node;
    };
    const pan = (to: AudioNode, side: number) => {
      const node = new StereoPannerNode(context, { pan: side });
      node.connect(to);
      return node;
    };
    this.hush = gain(output, 1);
    this.out = gain(this.hush, MIX * VOLUMES[volume]);
    this.drumBus = gain(this.out, 1);
    this.pump = gain(this.out, 1);

    // An echo that hops from side to side, three sixteenths at a time.
    const wait = 3 * stepIn(tune, -1);
    const left = new DelayNode(context, { delayTime: wait, maxDelayTime: 1 });
    const right = new DelayNode(context, { delayTime: wait, maxDelayTime: 1 });
    this.echoSend = new GainNode(context, { gain: 0.34 });
    const soft = new BiquadFilterNode(context, { type: 'lowpass', frequency: 2600 });
    this.echoSend.connect(soft).connect(left).connect(right);
    const again = new GainNode(context, { gain: 0.36 });
    right.connect(again).connect(left);
    left.connect(pan(this.out, -0.6));
    right.connect(pan(this.out, 0.6));

    // The bass's filter snaps open on each note, which is where the pulse comes from.
    this.bassTone = filter(this.pump, 'lowpass', 300, 3);
    // Two slightly different copies of each chord, one on each side, make it wide and warm.
    const warm = filter(this.pump, 'lowpass', 1500, 0.4);
    this.sides = [pan(warm, -0.75), pan(warm, 0.75)];
    const arp = filter(this.pump, 'lowpass', 3200, 1);
    arp.connect(this.echoSend);
    const lead = filter(this.out, 'lowpass', 3000, 0.8);
    lead.connect(this.echoSend);
    this.into = { bass: this.bassTone, chords: warm, arp, lead };

    // The chords open and close slowly, and the lead wavers like a voice.
    const wave = (frequency: number, depth: number, to: AudioParam | null) => {
      const source = new OscillatorNode(context, { frequency });
      const amount = new GainNode(context, { gain: depth });
      source.connect(amount);
      if (to) amount.connect(to);
      source.start();
      this.always.push(source);
      return amount;
    };
    wave(0.07, 500, warm.frequency);
    this.vibrato = wave(5.4, 9, null);

    const hiss = new Float32Array(context.sampleRate);
    for (let i = 0; i < hiss.length; i++) hiss[i] = Math.random() * 2 - 1;
    this.hiss = this.recording(hiss);
  }

  private recording(samples: Float32Array<ArrayBuffer>): AudioBuffer {
    const b = this.context.createBuffer(1, samples.length, this.context.sampleRate);
    b.copyToChannel(samples, 0);
    return b;
  }
  private drum(name: Baked): AudioBuffer {
    const made = this.drums.get(name) ?? this.recording(bakeDrum(name, this.context.sampleRate));
    this.drums.set(name, made);
    return made;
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
    if (this.ended || this.hidden || context.state !== 'running' || this.volume === 'off') {
      // It finds its place again when it's back.
      return;
    }
    if (this.drums.size < BAKED.length) this.drum(BAKED[this.drums.size]!);
    /** When a step of a bar should be heard, going by the game's clock. */
    const due = (bar: number, step: number) => now + barAt(tune, bar) + step * stepIn(tune, bar) - game.at;
    if (game.won !== null) {
      // The ending starts on the last bar line, or right away if the news came late.
      const start = due(tune.finaleBars, 0);
      this.ended = true;
      this.bar = tune.finaleBars;
      if (start < now - 1.5) return;
      const ending = scoreEnding(tune, game.won);
      const gap = stepIn(tune, 0);
      for (let step = 0; step < (ENDING_BARS + 1) * STEPS; step++) this.play(ending, step, Math.max(now + 0.02, start) + step * gap, gap);
      return;
    }
    // Just starting, or back from the background or a long freeze: pick up from the next step, and don't play what was missed.
    if (this.bar === null || this.nextAt <= now || Math.abs(due(this.bar, this.step) - this.nextAt) > ADRIFT) {
      const soon = game.at + 0.06;
      let bar = barOf(tune, soon);
      let step = Math.ceil((soon - barAt(tune, bar)) / stepIn(tune, bar) - 1e-6);
      if (step >= STEPS) [bar, step] = [bar + 1, 0];
      if (bar >= tune.finaleBars) return;
      this.bar = bar;
      this.step = step;
      this.nextAt = due(bar, step);
      // The parts only change on a bar line, so the rest of this one has what there was.
      if (step > 0) {
        this.score = scoreBar(tune, bar, this.level);
        // The chords last all bar, so if it missed the start of them, it plays what's left.
        if (this.started !== bar) this.late(step);
      }
    }
    while (this.nextAt < now + AHEAD && this.bar < tune.finaleBars) {
      if (this.step === 0) this.startBar(this.bar);
      const gap = stepIn(tune, this.bar);
      this.play(this.score, this.step, this.nextAt, gap);
      // Lean toward the game's clock by a little each step, too little to hear.
      const off = due(this.bar, this.step) - this.nextAt;
      this.nextAt += gap + Math.max(-0.002, Math.min(0.002, off * 0.1));
      if (++this.step < STEPS) continue;
      this.step = 0;
      this.bar++;
    }
  }

  private startBar(bar: number): void {
    this.started = bar;
    const was = this.level;
    this.level = this.pickLevel();
    const { kind } = placeOf(this.tune, bar);
    this.score = scoreBar(this.tune, bar, this.level, was === 0 && this.level > 0 && kind !== 'build');
    const builds = kind === 'build' && ((bar % SECTION) + SECTION) % SECTION === 4;
    if (builds) this.rise(this.nextAt, 4 * STEPS * stepIn(this.tune, bar));
  }

  /** Plays what's left of the bar's long notes, from this step. */
  private late(step: number): void {
    const gap = stepIn(this.tune, this.bar!);
    this.started = this.bar;
    for (const n of this.score.notes) if (n.part === 'chords' && n.step < step) this.note({ ...n, lasts: n.step + n.lasts - step }, this.nextAt, gap);
  }

  private play({ notes, hits }: Score, step: number, at: number, gap: number): void {
    for (const h of hits) if (h.step === step && h.drum !== 'rise') this.hit(h as Hit & { drum: Baked }, at);
    for (const n of notes) if (n.step === step) this.note(n, at, gap);
  }

  /** Whether there's room for a note, and counts it if so. */
  private room(at: number, end: number): boolean {
    this.given = this.given.filter((n) => n.end > Math.min(at, this.context.currentTime));
    const together = this.given.filter((n) => n.end > at).length + 1;
    if (together > MOST_NOTES) return false;
    this.most = Math.max(this.most, together);
    this.given.push({ at, end });
    return true;
  }

  private note({ part, lasts, pitch, loud }: Note, at: number, gap: number): void {
    const { context } = this;
    const long = lasts * gap;
    // How quickly it starts, and how long it takes to die away.
    const [rise, fall] = { bass: [0.004, 0.05], chords: [0.12, 0.45], arp: [0.003, 0.12], lead: [0.015, 0.16] }[part] as [number, number];
    const end = at + long + fall;
    if (!this.room(at, end)) return;
    const level = LOUD[part] * loud;
    const shape = new GainNode(context, { gain: 0 });
    shape.gain.setValueAtTime(0, at);
    shape.gain.linearRampToValueAtTime(level, at + Math.min(rise, long));
    if (part === 'arp') shape.gain.exponentialRampToValueAtTime(level * 0.02, end - 0.01);
    else shape.gain.setValueAtTime(level, at + Math.max(rise, long));
    shape.gain.linearRampToValueAtTime(0, end);

    const f = hertz(pitch);
    const wave = (type: OscillatorType, frequency: number, detune: number, to: AudioNode) => {
      const source = new OscillatorNode(context, { type, frequency, detune });
      source.connect(to);
      source.start(at);
      source.stop(end + 0.01);
      return source;
    };
    let last: OscillatorNode;
    let second: GainNode | null = null;
    if (part === 'chords') {
      second = new GainNode(context, { gain: 0 });
      second.gain.setValueAtTime(0, at);
      second.gain.linearRampToValueAtTime(level, at + Math.min(rise, long));
      second.gain.setValueAtTime(level, at + Math.max(rise, long));
      second.gain.linearRampToValueAtTime(0, end);
      shape.connect(this.sides[0]);
      second.connect(this.sides[1]);
      wave('sawtooth', f, -8, shape);
      last = wave('sawtooth', f, 8, second);
    } else {
      shape.connect(this.into[part]);
      if (part === 'bass') {
        const tone = this.bassTone.frequency;
        tone.setTargetAtTime(900 + 700 * loud, at, 0.004);
        tone.setTargetAtTime(260, at + 0.03, 0.07);
        wave('square', f, 0, shape);
        last = wave('sawtooth', f, 5, shape);
      } else if (part === 'arp') {
        last = wave('square', f, 0, shape);
      } else {
        // The lead slides into each note from the one before.
        const from = this.sung > 0 && loud === 1 ? this.sung : f;
        const both = [wave('sawtooth', f, -4, shape), wave('square', f, 5, shape)];
        for (const source of both) {
          this.vibrato.connect(source.detune);
          source.frequency.setValueAtTime(from, at);
          source.frequency.exponentialRampToValueAtTime(f, at + 0.035);
        }
        if (loud === 1) this.sung = f;
        last = both[1]!;
        const [one] = both;
        one!.onended = () => this.vibrato.disconnect(one!.detune);
      }
    }
    last.onended = () => {
      if (part === 'lead') this.vibrato.disconnect(last.detune);
      shape.disconnect();
      second?.disconnect();
    };
  }

  private hit({ drum, loud, pitch }: Hit & { drum: Baked }, at: number): void {
    const { context } = this;
    const buffer = this.drum(drum);
    if (!this.room(at, at + buffer.duration / pitch)) return;
    const source = new AudioBufferSourceNode(context, { buffer, playbackRate: pitch });
    const level = new GainNode(context, { gain: DRUMS[drum] * loud });
    source.connect(level).connect(this.drumBus);
    if (drum === 'snare') level.connect(this.echoSend);
    source.onended = () => level.disconnect();
    source.start(at);
    if (drum !== 'kick') return;
    const dip = this.pump.gain;
    dip.setTargetAtTime(DIP, at, 0.006);
    dip.setTargetAtTime(1, at + 0.05, 0.08);
  }

  /** The hiss that climbs into the last 30 s. */
  private rise(at: number, long: number): void {
    const { context } = this;
    if (!this.room(at, at + long)) return;
    const source = new AudioBufferSourceNode(context, { buffer: this.hiss, loop: true });
    const tone = new BiquadFilterNode(context, { type: 'bandpass', frequency: 300, Q: 1.5 });
    tone.frequency.setValueAtTime(300, at);
    tone.frequency.exponentialRampToValueAtTime(6000, at + long);
    const level = new GainNode(context, { gain: 0 });
    level.gain.setValueAtTime(0.0005, at);
    level.gain.exponentialRampToValueAtTime(DRUMS.rise, at + long - 0.05);
    level.gain.linearRampToValueAtTime(0, at + long);
    source.connect(tone).connect(level).connect(this.out);
    source.onended = () => level.disconnect();
    source.start(at);
    source.stop(at + long + 0.01);
  }

  stop(): void {
    this.ended = true;
    this.hush.gain.setTargetAtTime(0, this.context.currentTime, 0.03);
    // Once it's faded, so it doesn't click.
    setTimeout(() => {
      for (const source of this.always) source.stop();
      this.hush.disconnect();
    }, 250);
  }
}
