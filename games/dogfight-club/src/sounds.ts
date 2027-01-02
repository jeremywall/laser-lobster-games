import type { GameAudio } from '@lobster/game-sdk';
import { hear } from './hearing.ts';
import type { Cue, Ear, Engine, What } from './hearing.ts';
import type { Spot } from '@lobster/dogfight/world';

/** Makes every sound but the music, out of simple waves and hiss. What there is to hear is worked out in hearing.ts. */

/** Engines heard at once: yours, and the closest others. */
export const ENGINES = 4;
/** The most waves and hisses at once, and how many of those may be from what isn't about you. Past that, sounds are left out. */
export const MOST = 36;
export const MOST_OTHERS = 22;
/** Sounds quieter than this aren't worth making. */
const FAINT = 0.04;
/** The same sound again within this many seconds is only played once. */
const TWICE = 0.045;
const AGAIN: Partial<Record<What, number>> = { roll: 0.4, loop: 0.8, boost: 0.5, skim: 0.15, woof: 0.12 };
/** Engines are brought up to date this often, in seconds. They glide in between. */
const ENGINE_EVERY = 0.05;
/** How loud engines and the wind are. Yours goes on all game, so it's soft. */
const OWN_ENGINE = 0.06;
const THEIR_ENGINE = 0.08;
const WIND = 0.06;

/** A plane to hear the engine of. */
export interface Running { id: string; spot: Spot; engine: Engine }

export interface Sounds {
  play(cue: Cue, ear: Ear): void;
  /** Call it every frame, for engines and wind. `mine` is null while you're under a parachute. */
  update(ear: Ear, mine: Running | null, others: readonly Running[]): void;
  /** Goes quiet while the game's in the background. */
  setHidden(hidden: boolean): void;
  /** Waves and hisses playing or about to, without the engines. */
  readonly playing: number;
  stop(): void;
}

interface Shape { at?: number; lasts: number; loud: number; /** Seconds it takes to get going. */ rise?: number }
interface Tone extends Shape { wave?: OscillatorType; from: number; to?: number; /** What it rings at, like a mouth opening from one to the other. */ mouth?: readonly [from: number, to: number] }
interface Hiss extends Shape { from: number; to: number; narrow?: number }
interface Maker { tone(t: Tone): void; hiss(h: Hiss): void }

/** A few notes in a row, with the last one left to ring. */
const tune = ({ tone }: Maker, notes: readonly number[], gap: number, loud: number, at = 0) =>
  notes.forEach((from, i) => tone({ wave: 'triangle', from, at: at + i * gap, lasts: i === notes.length - 1 ? gap * 4 : gap * 1.6, loud }));

function quack({ tone }: Maker, pitch: number, loud: number, at = 0): void {
  tone({ wave: 'sawtooth', from: 520 * pitch, to: 400 * pitch, at, lasts: 0.09, loud, rise: 0.012, mouth: [900, 1500] });
  tone({ wave: 'sawtooth', from: 430 * pitch, to: 270 * pitch, at: at + 0.06, lasts: 0.17, loud, mouth: [1500, 850] });
}

/** What each one's made of. `hard` is 0 to 1. */
const MADE: Record<What, (m: Maker, hard: number, pitch: number) => void> = {
  // --- Bones ---
  bone({ tone, hiss }) {
    tone({ wave: 'triangle', from: 760, to: 400, lasts: 0.07, loud: 0.17 });
    hiss({ from: 2400, to: 1100, lasts: 0.035, loud: 0.1 });
  },
  bonk({ tone }) {
    // Like knocking on a coconut.
    tone({ from: 470, to: 210, lasts: 0.15, loud: 0.42 });
    tone({ wave: 'triangle', from: 940, to: 560, lasts: 0.05, loud: 0.17 });
  },
  hurt({ tone }) {
    tone({ from: 330, to: 120, lasts: 0.2, loud: 0.6 });
    tone({ wave: 'triangle', from: 820, to: 430, lasts: 0.06, loud: 0.22 });
    // Boing.
    tone({ wave: 'triangle', from: 230, to: 410, at: 0.05, lasts: 0.22, loud: 0.13 });
  },
  landed: ({ tone }) => tone({ wave: 'triangle', from: 1568, to: 1760, lasts: 0.08, loud: 0.24 }),

  // --- Flying ---
  skim({ tone, hiss }, hard) {
    hiss({ from: 1500, to: 380, lasts: 0.25 + hard * 0.2, loud: 0.25 + hard * 0.35 });
    tone({ from: 120, to: 250, lasts: 0.2, loud: 0.2 + hard * 0.3 });
  },
  roll({ tone, hiss }) {
    hiss({ from: 450, to: 1900, lasts: 0.35, loud: 0.75, rise: 0.15, narrow: 2 });
    hiss({ from: 1900, to: 500, at: 0.28, lasts: 0.4, loud: 0.65, rise: 0.08, narrow: 2 });
    tone({ from: 480, to: 960, lasts: 0.4, loud: 0.08, rise: 0.1 });
  },
  loop({ tone, hiss }) {
    // A slide whistle, up and over.
    tone({ from: 440, to: 1180, lasts: 0.95, loud: 0.13, rise: 0.12 });
    tone({ from: 1180, to: 440, at: 0.85, lasts: 0.9, loud: 0.13, rise: 0.12 });
    hiss({ from: 400, to: 1500, lasts: 1.1, loud: 0.45, rise: 0.5, narrow: 2 });
  },
  boost({ tone, hiss }) {
    hiss({ from: 320, to: 1700, lasts: 0.6, loud: 0.65, rise: 0.12 });
    tone({ wave: 'sawtooth', from: 85, to: 190, lasts: 0.45, loud: 0.12, rise: 0.08 });
  },

  // --- Ducks ---
  launch(m) {
    // A cork, a little rocket, and a quack goodbye.
    m.tone({ from: 300, to: 950, lasts: 0.07, loud: 0.4 });
    m.hiss({ from: 500, to: 2700, at: 0.03, lasts: 0.7, loud: 0.4, rise: 0.08 });
    quack(m, 1.1, 0.5, 0.16);
  },
  quack: (m, _, pitch) => quack(m, pitch, 0.85),
  squeak({ tone }) {
    tone({ from: 1300, to: 2500, lasts: 0.1, loud: 0.16 });
    tone({ from: 2500, to: 1000, at: 0.09, lasts: 0.28, loud: 0.17 });
    tone({ from: 1700, to: 800, at: 0.36, lasts: 0.2, loud: 0.1 });
  },
  plop({ tone, hiss }) {
    tone({ from: 240, to: 760, lasts: 0.1, loud: 0.34 });
    hiss({ from: 3200, to: 1300, lasts: 0.22, loud: 0.17 });
  },
  splat({ tone, hiss }) {
    tone({ from: 210, to: 62, lasts: 0.34, loud: 0.58 });
    hiss({ from: 2800, to: 320, lasts: 0.4, loud: 0.4 });
    tone({ from: 950, to: 2100, lasts: 0.08, loud: 0.17 });
    tone({ from: 2100, to: 620, at: 0.07, lasts: 0.28, loud: 0.17 });
  },
  near: ({ tone }, _, pitch) => tone({ wave: 'triangle', from: 880 * pitch, lasts: 0.085, loud: 0.3 }),

  // --- Locking on ---
  lock: ({ tone }, hard) => tone({ wave: 'triangle', from: 560 + hard * 320, lasts: 0.06, loud: 0.18 }),
  locked(m) {
    tune(m, [1175, 1568], 0.08, 0.28);
  },
  spotted(m) {
    tune(m, [494, 440], 0.1, 0.2);
  },
  caught(m) {
    tune(m, [698, 523, 698], 0.1, 0.3);
  },

  // --- Going down, and coming back ---
  confetti({ tone, hiss }) {
    tone({ from: 560, to: 75, lasts: 0.2, loud: 0.62 });
    hiss({ from: 4600, to: 800, lasts: 0.4, loud: 0.5 });
    // Paper twirling down.
    [2093, 2637, 2349, 3136].forEach((from, i) => tone({ from, at: 0.12 + i * 0.09, lasts: 0.16, loud: 0.055 }));
  },
  parachute({ tone, hiss }) {
    hiss({ from: 900, to: 260, lasts: 0.4, loud: 0.5, rise: 0.06 });
    tone({ from: 95, to: 165, lasts: 0.22, loud: 0.34, rise: 0.05 });
  },
  'mine-down': ({ tone }) => tone({ from: 1250, to: 330, at: 0.1, lasts: 1, loud: 0.15, rise: 0.06 }),
  back(m) {
    m.tone({ from: 260, to: 800, lasts: 0.1, loud: 0.3 });
    tune(m, [659, 880], 0.08, 0.12, 0.06);
  },
  'mine-back'(m) {
    m.tone({ from: 260, to: 800, lasts: 0.1, loud: 0.34 });
    tune(m, [523, 659, 784, 1047], 0.08, 0.24, 0.06);
  },
  woof({ tone, hiss }, _, pitch) {
    tone({ wave: 'sawtooth', from: 210 * pitch, to: 430 * pitch, lasts: 0.08, loud: 0.75, rise: 0.02, mouth: [500 * pitch, 1150 * pitch] });
    tone({ wave: 'sawtooth', from: 430 * pitch, to: 190 * pitch, at: 0.055, lasts: 0.19, loud: 1, mouth: [1150 * pitch, 520 * pitch] });
    hiss({ from: 1300 * pitch, to: 700 * pitch, at: 0.02, lasts: 0.12, loud: 0.14 });
  },

  // --- The clock ---
  count: ({ tone }) => tone({ wave: 'triangle', from: 523, lasts: 0.2, loud: 0.38 }),
  go(m) {
    for (const from of [784, 1047]) m.tone({ wave: 'triangle', from, lasts: 0.55, loud: 0.26 });
  },
  last({ tone }) {
    // A hand bell, three times.
    for (const at of [0, 0.17, 0.34]) for (const [from, loud] of [[1319, 0.26], [3640, 0.07]] as const) tone({ from, at, lasts: 0.4, loud });
  },
  tick: ({ tone }, hard) => tone({ wave: 'triangle', from: 784 + hard * 260, lasts: 0.12, loud: 0.36 }),
  over({ tone, hiss }) {
    // A whistle with a pea in it.
    for (let i = 0; i < 7; i++) tone({ from: i % 2 ? 2210 : 2440, at: i * 0.07, lasts: i === 6 ? 0.3 : 0.085, loud: 0.13 });
    hiss({ from: 2500, to: 2300, lasts: 0.6, loud: 0.1, rise: 0.03, narrow: 4 });
  },
};

/** How many waves and hisses each is made of, and how long it lasts. */
const sizes = new Map<What, { waves: number; lasts: number }>();
export function sizeOf(what: What): { waves: number; lasts: number } {
  const known = sizes.get(what);
  if (known) return known;
  const size = { waves: 0, lasts: 0 };
  const count = ({ at = 0, lasts }: Shape) => {
    size.waves++;
    size.lasts = Math.max(size.lasts, at + lasts);
  };
  MADE[what]({ tone: count, hiss: count }, 1, 1);
  sizes.set(what, size);
  return size;
}
export const KINDS = Object.keys(MADE) as What[];

export function createSounds({ context, output }: GameAudio): Sounds {
  const master = new GainNode(context, { gain: 1 });
  master.connect(output);
  let hidden = false;
  const noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = new Float32Array(context.sampleRate);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  noise.copyToChannel(samples, 0);

  // --- Things that happen ---

  /** Somewhere to make a sound, from one side and at a volume. It's let go of when the sound's over. */
  function maker(loudness: number, side: number, start: number): Maker {
    const to = new StereoPannerNode(context, { pan: Math.max(-1, Math.min(1, side)) });
    to.connect(master);
    let left = 0;
    const shaped = (source: AudioScheduledSourceNode, through: AudioNode, { at = 0, lasts, loud, rise = 0.005 }: Shape) => {
      const from = start + at;
      const shape = new GainNode(context, { gain: 0 });
      shape.gain.setValueAtTime(0, from);
      shape.gain.linearRampToValueAtTime(loud * loudness, from + Math.min(rise, lasts * 0.7));
      shape.gain.exponentialRampToValueAtTime(0.0003, from + lasts);
      through.connect(shape).connect(to);
      left++;
      source.onended = () => {
        shape.disconnect();
        if (--left === 0) to.disconnect();
      };
      source.start(from);
      source.stop(from + lasts);
    };
    const filter = (from: number, end: number, Q: number, { at = 0, lasts }: Shape) => {
      const node = new BiquadFilterNode(context, { type: 'bandpass', frequency: from, Q });
      node.frequency.setValueAtTime(from, start + at);
      node.frequency.exponentialRampToValueAtTime(end, start + at + lasts);
      return node;
    };
    return {
      tone(t) {
        const source = new OscillatorNode(context, { type: t.wave ?? 'sine', frequency: t.from });
        const from = start + (t.at ?? 0);
        source.frequency.setValueAtTime(t.from, from);
        if (t.to) source.frequency.exponentialRampToValueAtTime(t.to, from + t.lasts);
        shaped(source, t.mouth ? source.connect(filter(t.mouth[0], t.mouth[1], 2.2, t)) : source, t);
      },
      hiss(h) {
        const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true, loopStart: Math.random() * 0.5 });
        shaped(source, source.connect(filter(h.from, h.to, h.narrow ?? 1, h)), h);
      },
    };
  }

  /** Every sound that's playing or about to. */
  let live: { from: number; end: number; waves: number }[] = [];
  const began = new Map<string, { at: number; loud: number }>();

  // --- Engines and wind, which never stop: they only go silent ---

  const hum = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
  const windTone = new BiquadFilterNode(context, { type: 'bandpass', frequency: 500, Q: 0.6 });
  const wind = new GainNode(context, { gain: 0 });
  hum.connect(windTone).connect(wind).connect(master);
  hum.start();
  const always: AudioScheduledSourceNode[] = [hum];
  const engines = Array.from({ length: ENGINES }, () => {
    const side = new StereoPannerNode(context);
    const volume = new GainNode(context, { gain: 0 });
    // The blades chop it up, which makes it putter.
    const chopped = new GainNode(context, { gain: 0.65 });
    const tone = new BiquadFilterNode(context, { type: 'lowpass', frequency: 400, Q: 1 });
    tone.connect(chopped).connect(volume).connect(side).connect(master);
    const motor = new OscillatorNode(context, { type: 'sawtooth', frequency: 80 });
    const under = new OscillatorNode(context, { type: 'triangle', frequency: 40 });
    const chop = new OscillatorNode(context, { frequency: 12 });
    motor.connect(tone);
    under.connect(tone);
    chop.connect(new GainNode(context, { gain: 0.35 })).connect(chopped.gain);
    for (const source of [motor, under, chop]) {
      source.start();
      always.push(source);
    }
    return { id: '', side, volume, tone, motor, under, chop };
  });
  const ease = (param: AudioParam, value: number, quick = 0.06) => param.setTargetAtTime(value, context.currentTime, quick);

  function run(v: (typeof engines)[number], plane: Running | null, loud: number, side: number) {
    if (!plane) {
      if (v.id !== '') ease(v.volume.gain, 0);
      v.id = '';
      return;
    }
    // A new one fades in, rather than sliding over from the last.
    const fresh = v.id !== plane.id;
    v.id = plane.id;
    const quick = fresh ? 0.02 : 0.06;
    const { pitch, bright, chop } = plane.engine;
    ease(v.motor.frequency, pitch, quick);
    ease(v.under.frequency, pitch / 2, quick);
    ease(v.chop.frequency, chop, quick);
    ease(v.tone.frequency, 160 + bright * 900, quick);
    ease(v.side.pan, side, quick);
    ease(v.volume.gain, plane.engine.loud * loud, 0.08);
  }

  let enginesAt = 0;
  return {
    play({ what, at, own, hard = 1, pitch = 1, wait = 0 }, ear) {
      if (hidden || context.state !== 'running') return;
      const heard = at ? hear(ear, at) : { loud: 1, side: 0 };
      const loud = own ? 1 : heard.loud;
      if (loud < FAINT) return;
      const now = context.currentTime;
      const from = now + 0.005 + wait;
      const key = own ? `${what} mine` : what;
      const last = began.get(key);
      if (last && Math.abs(from - last.at) < (AGAIN[what] ?? TWICE) && loud <= last.loud * 1.5) return;
      const { waves, lasts } = sizeOf(what);
      live = live.filter((s) => s.end > now);
      const together = live.filter((s) => s.from < from + lasts && s.end > from).reduce((sum, s) => sum + s.waves, 0);
      if (together + waves > (own ? MOST : MOST_OTHERS)) return;
      began.set(key, { at: from, loud });
      live.push({ from, end: from + lasts, waves });
      MADE[what](maker(loud, heard.side, from), hard, pitch);
    },
    update(ear, mine, others) {
      const now = context.currentTime;
      if (hidden || context.state !== 'running' || now < enginesAt) return;
      enginesAt = now + ENGINE_EVERY;
      run(engines[0]!, mine, OWN_ENGINE, 0);
      ease(wind.gain, mine ? WIND * (0.15 + mine.engine.wind) : WIND * 0.1, 0.15);
      ease(windTone.frequency, 420 + (mine?.engine.wind ?? 0) * 700, 0.15);
      const near = others.map((plane) => ({ plane, ...hear(ear, plane.spot) })).filter((o) => o.loud > FAINT).sort((a, b) => b.loud - a.loud).slice(0, ENGINES - 1);
      // Each plane keeps its engine while it's among the closest, so they don't swap about.
      const rest = engines.slice(1);
      const fresh = near.filter((o) => !rest.some((v) => v.id === o.plane.id));
      for (const v of rest) {
        const o = near.find((n) => n.plane.id === v.id) ?? fresh.shift();
        run(v, o?.plane ?? null, (o?.loud ?? 0) * THEIR_ENGINE, o?.side ?? 0);
      }
    },
    setHidden(next) {
      hidden = next;
      ease(master.gain, next ? 0 : 1, next ? 0.04 : 0.1);
    },
    get playing() {
      const now = context.currentTime;
      return live.reduce((sum, s) => sum + (s.from <= now && s.end > now ? s.waves : 0), 0);
    },
    stop() {
      hidden = true;
      ease(master.gain, 0, 0.03);
      // Once it's faded, so it doesn't click.
      setTimeout(() => {
        for (const source of always) source.stop();
        master.disconnect();
      }, 250);
    },
  };
}
