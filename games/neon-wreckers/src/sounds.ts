import type { GameAudio } from '@lobster/game-sdk';
import { beepEvery, EARSHOT, hear, LOW_EVERY } from './hearing.ts';
import type { Cue, Ear, Engine, What } from './hearing.ts';

/** Makes every sound but the music, out of simple waves and hiss. Where they come from and how loud they are is worked out in hearing.ts. */

/** Engines heard at once: yours, and the closest others. */
export const ENGINES = 4;
/** Sounds at once. Past this, quieter ones from other cars are left out. */
const MOST = 18;
/** The same sound twice within this many seconds is only played once. */
const TWICE = 0.045;
/** Engines are brought up to date this often, in seconds. They glide in between. */
const ENGINE_EVERY = 0.05;
/** Sounds quieter than this aren't worth making. */
const FAINT = 0.03;
/** How loud your own engine is, and the others' right beside you. */
const OWN_ENGINE = 0.075;
const THEIR_ENGINE = 0.08;

/** A car to hear the engine of. */
export interface Running { id: string; x: number; y: number; z: number; engine: Engine }
export interface Scene {
  ear: Ear;
  /** Yours, or null while you're wrecked. */
  mine: Running | null;
  others: Running[];
  /** The nearest missile that's after you. */
  missile: { x: number; y: number; z: number; far: number } | null;
  /** Whether you're badly hurt. */
  low: boolean;
}

export interface Sounds {
  /** Plays something that's happened, `wait` seconds from now. */
  play(cue: Cue, ear: Ear, wait?: number): void;
  /** Call it every frame, for the sounds that carry on. */
  update(scene: Scene): void;
  /** Goes quiet while the game's in the background. */
  setHidden(hidden: boolean): void;
  stop(): void;
}

interface Tone { wave?: OscillatorType; from: number; to?: number; at?: number; lasts: number; loud: number; /** Seconds it takes to get going. */ rise?: number }
interface Hiss { from: number; to: number; at?: number; lasts: number; loud: number; rise?: number; narrow?: number }
interface Maker { tone(t: Tone): void; hiss(h: Hiss): void; /** A few notes in a row. */ tune(notes: number[], gap: number, loud: number, wave?: OscillatorType): void }

/** What each one's made of. `hard` is how hard the crash or the landing was. */
const MADE: Record<What, (m: Maker, hard: number) => void> = {
  laser({ tone }) {
    tone({ wave: 'sawtooth', from: 1700, to: 240, lasts: 0.14, loud: 0.26 });
    tone({ wave: 'square', from: 850, to: 130, lasts: 0.1, loud: 0.12 });
  },
  missile({ tone, hiss }) {
    // The clunk of a tape going in, and off it goes.
    tone({ wave: 'square', from: 190, to: 90, lasts: 0.06, loud: 0.22 });
    hiss({ from: 400, to: 2400, at: 0.04, lasts: 0.55, loud: 0.54, rise: 0.05 });
    tone({ wave: 'sawtooth', from: 180, to: 520, at: 0.04, lasts: 0.45, loud: 0.09 });
  },
  mine({ tone }) {
    tone({ from: 620, to: 210, lasts: 0.14, loud: 0.36 });
    tone({ from: 1500, at: 0.1, lasts: 0.3, loud: 0.08 });
  },
  ready({ tone }) {
    tone({ from: 1320, lasts: 0.12, loud: 0.18 });
    tone({ from: 1760, at: 0.1, lasts: 0.25, loud: 0.18 });
  },
  slick({ hiss }) {
    hiss({ from: 5200, to: 3600, lasts: 0.45, loud: 0.42, rise: 0.03 });
    hiss({ from: 900, to: 500, at: 0.25, lasts: 0.25, loud: 0.22 });
  },
  charge({ tone }) {
    tone({ wave: 'sawtooth', from: 70, to: 330, lasts: 0.4, loud: 0.21, rise: 0.25 });
    tone({ from: 140, to: 660, lasts: 0.4, loud: 0.21, rise: 0.25 });
  },
  blast({ tone, hiss }) {
    // Three thumps of the bass, one behind the other, like its rings.
    [0, 0.1, 0.2].forEach((at, i) => tone({ from: 150 - i * 20, to: 38, at, lasts: 0.34, loud: 0.62 - i * 0.16 }));
    tone({ wave: 'square', from: 98, to: 62, lasts: 0.35, loud: 0.12 });
    hiss({ from: 1800, to: 160, lasts: 0.5, loud: 0.35 });
  },
  minePop({ tone, hiss }) {
    tone({ from: 190, to: 36, lasts: 0.5, loud: 0.7 });
    hiss({ from: 2600, to: 180, lasts: 0.55, loud: 0.65 });
    // Bits of mirror, tinkling down.
    [2349, 3136, 2637, 3520, 2093].forEach((from, i) => tone({ from, at: 0.12 + i * 0.07, lasts: 0.22, loud: 0.06 }));
  },
  missilePop({ tone, hiss }) {
    tone({ from: 230, to: 60, lasts: 0.28, loud: 0.5 });
    hiss({ from: 3200, to: 400, lasts: 0.3, loud: 0.45 });
  },
  magnet({ tone }) {
    for (let i = 0; i < 6; i++) tone({ wave: 'triangle', from: 120 + i * 14, to: 210 + i * 20, at: i * 0.2, lasts: 0.22, loud: 0.26, rise: 0.08 });
  },
  slip({ tone, hiss }) {
    tone({ wave: 'triangle', from: 900, to: 420, lasts: 0.25, loud: 0.28 });
    tone({ wave: 'triangle', from: 520, to: 980, at: 0.24, lasts: 0.3, loud: 0.25 });
    hiss({ from: 1200, to: 2200, lasts: 0.5, loud: 0.28, rise: 0.1, narrow: 6 });
  },
  weapon: ({ tune }) => tune([659, 988], 0.07, 0.28),
  repair: ({ tune }) => tune([523, 659, 784, 1047], 0.07, 0.28),
  refill({ tone, hiss }) {
    tone({ wave: 'triangle', from: 260, to: 1040, lasts: 0.32, loud: 0.32 });
    hiss({ from: 700, to: 4200, lasts: 0.3, loud: 0.27, rise: 0.15 });
  },
  hurt({ tone, hiss }) {
    hiss({ from: 2800, to: 900, lasts: 0.12, loud: 0.58 });
    tone({ wave: 'square', from: 320, to: 120, lasts: 0.12, loud: 0.2 });
  },
  landed: ({ tone }) => tone({ wave: 'triangle', from: 1480, to: 1760, lasts: 0.07, loud: 0.3 }),
  crash({ tone, hiss }, hard) {
    tone({ from: 130 + hard * 60, to: 42, lasts: 0.16 + hard * 0.25, loud: 0.3 + hard * 0.4 });
    hiss({ from: 1500 + hard * 1800, to: 260, lasts: 0.14 + hard * 0.34, loud: 0.3 + hard * 0.45 });
    // Bent metal.
    for (const from of [311, 467, 739]) tone({ wave: 'square', from, to: from * 0.93, lasts: 0.08 + hard * 0.2, loud: 0.03 + hard * 0.04 });
  },
  bump({ tone }) {
    tone({ from: 150, to: 70, lasts: 0.1, loud: 0.36 });
  },
  thud({ tone, hiss }, hard) {
    tone({ from: 110, to: 45, lasts: 0.2, loud: 0.2 + hard * 0.3 });
    hiss({ from: 700, to: 250, lasts: 0.12, loud: 0.08 + hard * 0.15 });
  },
  wreck({ tone, hiss }) {
    tone({ from: 170, to: 34, lasts: 0.7, loud: 0.65 });
    hiss({ from: 3400, to: 140, lasts: 0.8, loud: 0.6 });
    // Tires bouncing away, and a little parachute going up.
    [0.3, 0.52, 0.7, 0.84].forEach((at, i) => tone({ from: 190 - i * 14, to: 330 - i * 20, at, lasts: 0.1, loud: 0.17 - i * 0.03 }));
    tone({ from: 700, to: 1500, at: 0.2, lasts: 0.5, loud: 0.07, rise: 0.1 });
  },
  wrecked(m, hard) {
    MADE.wreck(m, hard);
    m.tune([392, 330, 262, 196], 0.13, 0.15, 'square');
  },
  back({ tune, hiss }) {
    hiss({ from: 500, to: 5000, lasts: 0.5, loud: 0.22, rise: 0.3 });
    tune([392, 587, 784], 0.08, 0.24);
  },
  low: ({ tone }) => [0, 0.16].forEach((at) => tone({ wave: 'triangle', from: 622, to: 494, at, lasts: 0.14, loud: 0.26 })),
  count: ({ tone }) => tone({ wave: 'triangle', from: 440, lasts: 0.2, loud: 0.4 }),
  go({ tone }) {
    tone({ wave: 'triangle', from: 880, lasts: 0.6, loud: 0.42 });
    tone({ wave: 'sawtooth', from: 440, lasts: 0.5, loud: 0.08 });
  },
  double({ tune }) {
    tune([784, 784, 1175], 0.13, 0.33);
    tune([392, 392, 587], 0.13, 0.09, 'sawtooth');
  },
  last: ({ tone }) => tone({ wave: 'triangle', from: 988, lasts: 0.12, loud: 0.45 }),
  over({ tone }) {
    for (const from of [294, 440]) tone({ wave: 'sawtooth', from, lasts: 0.7, loud: 0.11, rise: 0.02 });
    tone({ wave: 'triangle', from: 587, lasts: 0.8, loud: 0.28 });
  },
};
/** Seconds each is counted as playing for, where it's more than half a second. */
const LONG: Partial<Record<What, number>> = { magnet: 1.3, wreck: 1, wrecked: 1.1, minePop: 0.7 };

export function createSounds({ context, output }: GameAudio): Sounds {
  const master = new GainNode(context, { gain: 1 });
  master.connect(output);
  let hidden = false;
  const noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  // --- Things that happen ---

  /** Somewhere to make a sound, from one side and at a volume. It's let go of when the sound's over. */
  function maker(loudness: number, side: number, start: number): Maker {
    const to = new StereoPannerNode(context, { pan: Math.max(-1, Math.min(1, side)) });
    to.connect(master);
    let left = 0;
    const play = (source: AudioScheduledSourceNode, through: AudioNode, at: number, lasts: number, loud: number, rise = 0.005) => {
      const shape = new GainNode(context, { gain: 0 });
      shape.gain.setValueAtTime(0, at);
      shape.gain.linearRampToValueAtTime(loud * loudness, at + Math.min(rise, lasts * 0.7));
      shape.gain.exponentialRampToValueAtTime(0.0004, at + lasts);
      through.connect(shape).connect(to);
      left++;
      source.onended = () => {
        shape.disconnect();
        if (--left === 0) to.disconnect();
      };
      source.start(at);
      source.stop(at + lasts);
    };
    const m: Maker = {
      tone({ wave = 'sine', from, to: end, at = 0, lasts, loud, rise }) {
        const source = new OscillatorNode(context, { type: wave, frequency: from });
        source.frequency.setValueAtTime(from, start + at);
        if (end) source.frequency.exponentialRampToValueAtTime(end, start + at + lasts);
        play(source, source, start + at, lasts, loud, rise);
      },
      hiss({ from, to: end, at = 0, lasts, loud, rise, narrow = 1 }) {
        const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true, loopStart: Math.random() * 0.5 });
        const tone = new BiquadFilterNode(context, { type: 'bandpass', frequency: from, Q: narrow });
        tone.frequency.setValueAtTime(from, start + at);
        tone.frequency.exponentialRampToValueAtTime(end, start + at + lasts);
        source.connect(tone);
        play(source, tone, start + at, lasts, loud, rise);
      },
      tune(notes, gap, loud, wave = 'triangle') {
        notes.forEach((from, i) => m.tone({ wave, from, at: i * gap, lasts: i === notes.length - 1 ? gap * 4 : gap * 1.6, loud }));
      },
    };
    return m;
  }
  /** When each sound that's playing ends, and when each kind last began. */
  let ends: number[] = [];
  const began = new Map<What, { at: number; loud: number }>();

  function make(what: What, hard: number, loud: number, side: number, wait: number, own: boolean) {
    if (hidden || context.state !== 'running' || loud < FAINT) return;
    const now = context.currentTime;
    ends = ends.filter((end) => end > now);
    if (!own && ends.length >= MOST) return;
    const at = now + 0.005 + wait;
    const last = began.get(what);
    if (last && Math.abs(at - last.at) < TWICE && loud <= last.loud * 1.5) return;
    began.set(what, { at, loud });
    ends.push(at + (LONG[what] ?? 0.5));
    MADE[what](maker(loud, side, at), hard);
  }

  // --- Engines, which never stop: they just go silent ---

  const hum = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
  hum.start();
  const running: AudioScheduledSourceNode[] = [hum];
  const engines = Array.from({ length: ENGINES }, () => {
    const side = new StereoPannerNode(context);
    const volume = new GainNode(context, { gain: 0 });
    volume.connect(side).connect(master);
    const tone = new BiquadFilterNode(context, { type: 'lowpass', frequency: 400, Q: 1.2 });
    tone.connect(volume);
    const motor = new OscillatorNode(context, { type: 'sawtooth', frequency: 50 });
    const under = new OscillatorNode(context, { type: 'square', frequency: 25 });
    const half = new GainNode(context, { gain: 0.6 });
    motor.connect(tone);
    under.connect(half).connect(tone);
    const turbo = new GainNode(context, { gain: 0 });
    hum.connect(new BiquadFilterNode(context, { type: 'bandpass', frequency: 1100, Q: 0.7 })).connect(turbo).connect(volume);
    const squeal = new GainNode(context, { gain: 0 });
    hum.connect(new BiquadFilterNode(context, { type: 'bandpass', frequency: 1750, Q: 11 })).connect(squeal).connect(volume);
    motor.start();
    under.start();
    running.push(motor, under);
    return { id: '', side, volume, tone, motor, under, turbo, squeal };
  });
  type Voice = (typeof engines)[number];

  const ease = (param: AudioParam, value: number, quick = 0.05) => param.setTargetAtTime(value, context.currentTime, quick);
  function run(v: Voice, car: Running | null, loud: number, side: number) {
    if (!car) {
      if (v.id !== '') ease(v.volume.gain, 0);
      v.id = '';
      return;
    }
    const { engine } = car;
    const fresh = v.id !== car.id;
    v.id = car.id;
    // A new car fades in rather than sliding over from the last one.
    if (fresh) v.side.pan.setValueAtTime(side, context.currentTime);
    const quick = fresh ? 0.001 : 0.05;
    ease(v.motor.frequency, engine.pitch, quick);
    ease(v.under.frequency, engine.pitch / 2, quick);
    ease(v.tone.frequency, 180 + engine.bright * 1500, quick);
    ease(v.side.pan, side);
    ease(v.turbo.gain, engine.turbo * 0.9, 0.08);
    ease(v.squeal.gain, engine.squeal * 1.6, 0.06);
    ease(v.volume.gain, engine.loud * loud);
  }

  let enginesAt = 0;
  let beepAt = 0;
  let lowAt = 0;
  return {
    play({ what, who, at, hard }, ear, wait = 0) {
      const { loud, side } = at ? hear(ear, ...at) : { loud: 1, side: 0 };
      make(what, hard, loud, side, wait, at === null || who === '');
    },
    update({ ear, mine, others, missile, low }) {
      const now = context.currentTime;
      if (hidden || context.state !== 'running') return;
      if (now >= enginesAt) {
        enginesAt = now + ENGINE_EVERY;
        run(engines[0]!, mine, OWN_ENGINE, 0);
        const near = others.map((car) => ({ car, ...hear(ear, car.x, car.y, car.z) })).filter((o) => o.loud > FAINT)
          .sort((a, b) => b.loud - a.loud).slice(0, ENGINES - 1);
        // Each car keeps its engine while it's among the closest, so they don't swap about.
        const rest = engines.slice(1);
        const fresh = near.filter((o) => !rest.some((v) => v.id === o.car.id));
        for (const v of rest) {
          const o = near.find((n) => n.car.id === v.id) ?? fresh.shift();
          run(v, o?.car ?? null, (o?.loud ?? 0) * THEIR_ENGINE, o?.side ?? 0);
        }
      }
      if (missile && now >= beepAt) {
        beepAt = now + beepEvery(missile.far);
        // Always loud enough to notice, and from the side it's coming from.
        const { side } = hear(ear, missile.x, missile.y, missile.z);
        const m = maker(1, side, now + 0.005);
        m.tone({ wave: 'square', from: 1250 - Math.min(1, missile.far / EARSHOT) * 350, lasts: 0.06, loud: 0.11 });
      }
      if (!low) lowAt = now + LOW_EVERY;
      else if (now >= lowAt) {
        lowAt = now + LOW_EVERY;
        make('low', 1, 0.6, 0, 0, true);
      }
    },
    setHidden(next) {
      hidden = next;
      ease(master.gain, next ? 0 : 1, next ? 0.04 : 0.1);
    },
    stop() {
      hidden = true;
      ease(master.gain, 0, 0.03);
      // Once it's faded, so it doesn't click.
      setTimeout(() => {
        for (const source of running) source.stop();
        master.disconnect();
      }, 250);
    },
  };
}
