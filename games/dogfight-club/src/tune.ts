import { PLAY_SECONDS, READY_SECONDS } from '@lobster/dogfight/tuning';

/**
 * Makes up a marching tune from a seed, for a band of puppies. Everything here is plain numbers,
 * with no sound, so the tests can read the notes. music.ts plays them and mood.ts picks the parts.
 *
 * It's laid out round the moment the last 30 s begin: bar 0 starts right then, and the bars before
 * count down to it, so the quick bit always lands on time and the game ends on a bar line.
 */

/** A bar is four beats, and sixteen of these. */
export const STEPS = 16;
/** Bars in a strain: the tune, or the other tune. */
export const STRAIN = 8;
export const LAST_SECONDS = 30;
/** Beats a minute, until the last 30 s. */
export const PACE = { slowest: 100, fastest: 112 } as const;
/** Bars in the last 30 s: both tunes, once each. */
export const LAST_BARS = 2 * STRAIN;
export const LAST_PACE = (LAST_BARS * 240) / LAST_SECONDS;
/** The snare rolls for this many bars before it. */
const ROLLS = 2;

/** Half tones above the key's first note. It's always a major key, as those are the cheerful ones. */
export const MAJOR = [0, 2, 4, 5, 7, 9, 11] as const;
/** Chords are numbered by the step of the scale they're built on. This is the one that leads home. */
const LEADS_HOME = 4;
/** Four bars of chords. The second time round they always end with the one that leads home, and home. */
const CHORDS = {
  tune: [[0, 0, 4, 0], [0, 3, 4, 0], [0, 5, 1, 4], [0, 4, 0, 4], [0, 3, 0, 4], [0, 0, 3, 4], [0, 5, 3, 4]],
  other: [[3, 3, 0, 0], [3, 4, 0, 5], [5, 2, 3, 4], [3, 0, 4, 0], [1, 4, 0, 5], [3, 0, 1, 4], [4, 0, 4, 0]],
} as const;

/** One bar each. The tuba: r is the chord's root, f its fifth, o the root higher up. */
const TUBAS = ['r.......f.......', 'r...f...r...f...', 'r...r...f...r...', 'r...f...o...f...'];
/** The horns answer it: an x is a short chord. */
const HORNS = ['....x.......x...', '..x...x...x...x.', '....x.x.....x.x.', '....x.......x.x.'];
/** X is a loud tap of the snare, x a softer one and o barely there. */
const SNARES = ['X..oX.ooX..oX.x.', 'X.o.X.ooX.o.Xooo', 'X...x.ooX...xoxo', 'X..xX..xX.xxX...', 'o.X.o.X.o.X.ooX.'];
const DRUMS = ['x.......x.......', 'x...x...x...x...', 'x.......x...x...'];

/** When a bar of the tune's notes start, and how long they last, in steps. `ASKS` lead on and `ANSWERS` settle. */
type Rhythm = readonly (readonly [step: number, lasts: number])[];
const ASKS: readonly Rhythm[] = [
  [[0, 3], [3, 1], [4, 4], [8, 4], [12, 4]], [[0, 4], [4, 2], [6, 2], [8, 4], [12, 4]], [[0, 2], [2, 2], [4, 4], [8, 2], [10, 2], [12, 4]], [[0, 4], [4, 4], [8, 7]],
  [[0, 3], [3, 1], [4, 3], [7, 1], [8, 7]], [[0, 6], [6, 2], [8, 4], [12, 4]], [[4, 2], [6, 2], [8, 4], [12, 4]], [[0, 4], [4, 4], [8, 3], [11, 1], [12, 4]], [[0, 2], [4, 2], [6, 2], [8, 2], [12, 2], [14, 2]],
];
const ANSWERS: readonly Rhythm[] = [[[0, 4], [4, 4], [8, 6]], [[0, 12]], [[0, 2], [2, 2], [4, 4], [8, 6]], [[0, 3], [3, 1], [4, 9]], [[0, 4], [4, 2], [6, 2], [8, 6]]];
/** Four bars of it: a and b ask, and c answers. */
const PHRASES = ['abac', 'aabc', 'abbc'];
/** Strains before the last 30 s, counting back from it. t is the tune and o the other one. */
const FORMS = ['ot', 'ott', 'tot', 'otot', 'oott'];

/** Where each part sits, as MIDI notes (60 is middle C). */
export const RANGE = { tuba: [34, 57], horns: [55, 76], whistle: [69, 93], reeds: [57, 74], bells: [86, 105] } as const;
/** And the tune itself. The second whistle goes below it. */
const SUNG = [74, 93] as const;
/** The tune never jumps further than this, in half tones, and never by 6, which is hard to hum. */
export const MOST_LEAP = 9;

export type Part = keyof typeof RANGE;
export type Drum = 'bass' | 'snare' | 'clash' | 'splash' | 'woof';
/** `step` and `lasts` are in sixteenths of a bar, and `loud` is 0 to 1. */
export interface Note { part: Part; step: number; lasts: number; pitch: number; loud: number }
export interface Hit { drum: Drum; step: number; loud: number }
export interface Score { notes: Note[]; hits: Hit[] }
type Tone = Pick<Note, 'step' | 'lasts' | 'pitch'>;

interface Strain {
  /** One of each a bar. */
  chords: number[];
  horns: number[][];
  /** What's whistled, and what the reeds hum under it. */
  sung: Tone[][];
  under: Tone[][];
}

export interface Tune {
  seed: number;
  /** 0 for C up to 11 for B. */
  key: number;
  /** Beats a minute, until the last 30 s. */
  pace: number;
  /** How late the second half of each beat comes, in steps, which makes it bounce. */
  bounce: number;
  strains: { t: Strain; o: Strain };
  form: string;
  tuba: string;
  hornsOn: string;
  snare: string;
  drum: string;
}

/** The same numbers every time for the same seed. */
function dice(seed: number) {
  let a = (seed ^ 0x5eed) >>> 0;
  const next = () => {
    a = (a + 0x9e3779b9) | 0;
    let t = a ^ (a >>> 16);
    t = Math.imul(t, 0x21f0aaad);
    t ^= t >>> 15;
    t = Math.imul(t, 0x735a2d97);
    return ((t ^ (t >>> 15)) >>> 0) / 2 ** 32;
  };
  return { next, pick: <T>(from: readonly T[]): T => from[Math.floor(next() * from.length)]! };
}
type Dice = ReturnType<typeof dice>;

/** Every note of the key in a range, or only those of the chord built on `chord`. */
export function notesIn(key: number, [low, high]: readonly [number, number], chord?: number): number[] {
  const steps = chord === undefined ? [0, 1, 2, 3, 4, 5, 6] : [chord, chord + 2, chord + 4].map((s) => s % 7);
  const all: number[] = [];
  for (let p = low; p <= high; p++) if (steps.some((s) => (p - key - MAJOR[s]!) % 12 === 0)) all.push(p);
  return all;
}
/** The lowest this step of the scale goes in a range. */
const lowest = (key: number, step: number, low: number): number => low + ((((key + MAJOR[step % 7]! - low) % 12) + 12) % 12);
const nearest = (from: readonly number[], want: number): number => from.reduce((best, p) => (Math.abs(p - want) < Math.abs(best - want) ? p : best));

/** Three notes of each chord, moving as little as they can from one to the next. */
function placeHorns(key: number, chords: readonly number[]): number[][] {
  let middle = 66;
  return chords.map((chord) => {
    const all = notesIn(key, RANGE.horns, chord);
    const choices = all.slice(0, -2).map((_, i) => all.slice(i, i + 3));
    const mean = (v: readonly number[]) => v.reduce((a, b) => a + b, 0) / v.length;
    const best = choices.reduce((a, b) => (Math.abs(mean(b) - middle) < Math.abs(mean(a) - middle) ? b : a));
    // Never wandering far from where they began.
    middle = mean(best) * 0.5 + 33;
    return best;
  });
}

/** Two long notes a bar for the reeds, each in the chord and close to the last. */
function placeReeds(key: number, chords: readonly number[]): Tone[][] {
  let last = 65;
  return chords.map((chord) => [0, 8].map((step) => {
    const all = notesIn(key, RANGE.reeds, chord);
    const moved = all.filter((p) => p !== last);
    last = nearest(moved, last + (65 - last) * 0.4);
    return { step, lasts: 7, pitch: last };
  }));
}

/** A shape for a bar of the tune, as steps up and down from its first note: a walk, or up and down a chord like a bugle. */
function contour(length: number, d: Dice): number[] {
  const bugle = d.next() < 0.4;
  let way = d.next() < 0.5 ? -1 : 1;
  const line = [0];
  for (let i = 1; i < length; i++) {
    const roll = d.next();
    line.push(line.at(-1)! + way * (bugle ? (roll < 0.15 ? 0 : 2) : roll < 0.15 ? 0 : roll < 0.8 ? 1 : 2));
    if (d.next() < (bugle ? 0.45 : 0.35)) way = -way;
  }
  return line;
}

/**
 * Eight bars to hum: a phrase of four, and the same again but for how it ends. The first time it's
 * left up in the air, and the second it comes home. Long notes and the ones on strong beats belong to
 * the chord, and the quick ones between walk past.
 */
function writeSung(key: number, chords: readonly number[], middle: number, d: Dice): Tone[][] {
  const scale = notesIn(key, SUNG);
  const cell = (rhythm: Rhythm) => ({ rhythm, line: contour(rhythm.length, d) });
  const a = d.pick(ASKS);
  const cells = { a: cell(a), b: cell(d.pick(ASKS.filter((r) => r !== a))), c: cell(d.pick(ANSWERS)) };
  const ending = cell(d.pick(ANSWERS));
  const plan = [...d.pick(PHRASES)] as ('a' | 'b' | 'c')[];
  let last = middle;
  const closest = (from: readonly number[], want: number) => {
    const cost = (p: number) => Math.abs(p - want) + (Math.abs(p - last) > MOST_LEAP || Math.abs(p - last) === 6 ? 50 : 0);
    return from.reduce((best, p) => (cost(p) < cost(best) ? p : best));
  };
  const write = ({ rhythm, line }: { rhythm: Rhythm; line: number[] }, chord: number, home: boolean): Tone[] => {
    const inChord = notesIn(key, SUNG, chord);
    const start = scale.indexOf(closest(inChord, last + (middle - last) * 0.5));
    return rhythm.map(([step, lasts], i) => {
      const want = scale[Math.max(0, Math.min(scale.length - 1, start + line[i]!))]!;
      const homeward = home && i === rhythm.length - 1;
      last = closest(homeward ? scale.filter((p) => (p - key) % 12 === 0) : step % 8 === 0 || lasts >= 4 ? inChord : scale, want);
      return { step, lasts, pitch: last };
    });
  };
  // The first three bars come round again exactly, which is what makes it stick.
  const first = plan.map((name, i) => write(cells[name], chords[i]!, false));
  const again = first.slice(0, 2).map((bar) => bar.map((n) => ({ ...n })));
  last = again[1]!.at(-1)!.pitch;
  return [...first, ...again, write(cells[plan[2]!], chords[6]!, false), write(ending, chords[7]!, true)];
}

/** Whether a tune's worth humming: it goes somewhere, but not all over the place, and it comes round smoothly. */
function hummable(sung: readonly Tone[][]): boolean {
  const pitches = sung.flat().map((n) => n.pitch);
  const wide = Math.max(...pitches) - Math.min(...pitches);
  const loop = [...pitches, pitches[0]!];
  const leaps = loop.slice(1).map((p, i) => Math.abs(p - loop[i]!));
  const still = leaps.filter((l, i) => l === 0 && leaps[i - 1] === 0).length;
  return new Set(pitches).size >= 5 && wide >= 7 && wide <= 16 && still <= 1 && leaps.every((l) => l <= MOST_LEAP && l !== 6);
}

function writeStrain(key: number, four: readonly number[], middle: number, d: Dice): Strain {
  const chords = [...four, four[0]!, four[1]!, LEADS_HOME, 0];
  let sung = writeSung(key, chords, middle, d);
  for (let i = 0; i < 400 && !hummable(sung); i++) sung = writeSung(key, chords, middle, d);
  return { chords, horns: placeHorns(key, chords), sung, under: placeReeds(key, chords) };
}

export function writeTune(seed: number): Tune {
  const d = dice(seed);
  const key = Math.floor(d.next() * 12);
  const style = Math.floor(d.next() * TUBAS.length);
  return {
    seed, key, pace: PACE.slowest + Math.floor(d.next() * (PACE.fastest - PACE.slowest + 1)),
    // Two in three skip along, and the rest are straight.
    bounce: d.pick([0, 0.5, 2 / 3]),
    strains: { t: writeStrain(key, d.pick(CHORDS.tune), 81, d), o: writeStrain(key, d.pick(CHORDS.other), 84, d) },
    // The tuba and the horns take turns, so they're picked together.
    form: d.pick(FORMS), tuba: TUBAS[style]!, hornsOn: HORNS[style]!, snare: d.pick(SNARES), drum: d.pick(DRUMS),
  };
}

// --- Laying it out in time ---

/** What the clock says, as seconds since the last 30 s began: below 0 before that. */
export const sinceLast = ({ phase, clock }: { phase: 'ready' | 'play' | 'done'; clock: number }, doneSeconds: number): number =>
  phase === 'ready' ? LAST_SECONDS - PLAY_SECONDS - clock : phase === 'play' ? LAST_SECONDS - clock : LAST_SECONDS + doneSeconds - clock;
/** When the countdown begins. */
export const FIRST = LAST_SECONDS - PLAY_SECONDS - READY_SECONDS;

const paceIn = (tune: Tune, bar: number) => (bar < 0 ? tune.pace : LAST_PACE);
/** When a bar starts, in seconds since the last 30 s began. */
export const barAt = (tune: Tune, bar: number): number => (bar * 240) / paceIn(tune, bar);
/** Seconds each sixteenth lasts in this bar. */
export const stepIn = (tune: Tune, bar: number): number => 15 / paceIn(tune, bar);
export const barOf = (tune: Tune, seconds: number): number => Math.floor((seconds * paceIn(tune, seconds)) / 240 + 1e-6);
/** Where a step falls once it bounces, in steps. The first half of each beat's stretched and the second's squeezed. */
export function bounced(tune: Tune, step: number): number {
  const beat = Math.floor(step / 4) * 4;
  const on = step - beat;
  return beat + (on <= 2 ? on * (1 + tune.bounce / 2) : 4 - (4 - on) * (1 - tune.bounce / 2));
}

const within = (bar: number, size: number) => ((bar % size) + size) % size;
/** Which strain a bar's in, how far into it, and how many strains it is from the last 30 s. */
export function placeOf(tune: Tune, bar: number): { strain: Strain; at: number; back: number; last: boolean; rolling: boolean } {
  const block = Math.floor(bar / STRAIN);
  const last = bar >= 0;
  const back = last ? block : -1 - block;
  const name = last ? 'to'[block % 2]! : tune.form[back % tune.form.length]!;
  return { strain: tune.strains[name as 't' | 'o'], at: within(bar, STRAIN), back, last, rolling: bar < 0 && bar >= -ROLLS };
}

/**
 * How much of the band's playing. 0 is a stroll: the tuba, soft horns and a whistle that comes and goes. 1 adds
 * the drums, and whistles all the time. 2 adds the reeds and the cymbals.
 */
export type Level = 0 | 1 | 2;

/** Every note and drum in one bar. The last 30 s have everybody, and the bells and a second whistle, whatever the level. */
export function scoreBar(tune: Tune, bar: number, level: Level): Score {
  const notes: Note[] = [];
  const hits: Hit[] = [];
  const { strain, at, back, last, rolling } = placeOf(tune, bar);
  const { key } = tune;
  const chord = bar === -1 ? LEADS_HOME : strain.chords[at]!;
  const next = bar === -1 ? 0 : strain.chords[(at + 1) % STRAIN]!;
  const full = last || level === 2;
  const drums = last || level > 0;
  const hit = (drum: Drum, step: number, loud: number) => hits.push({ drum, step, loud });
  const each = (pattern: string, fn: (mark: string, step: number) => void) => [...pattern].forEach((mark, step) => { if (mark !== '.') fn(mark, step); });

  // --- The tuba, which walks up or down to the next chord every four bars ---
  const root = lowest(key, chord, RANGE.tuba[0]);
  const walks = at % 4 === 3;
  each(last ? TUBAS[1]! : tune.tuba, (mark, step) => {
    if (walks && step >= 8) return;
    const pitch = mark === 'f' ? lowest(key, chord + 4, RANGE.tuba[0]) : mark === 'o' ? root + 12 : root;
    notes.push({ part: 'tuba', step, lasts: 2.6, pitch, loud: step === 0 ? 1 : 0.85 });
  });
  if (walks) {
    const low = notesIn(key, RANGE.tuba);
    const to = low.indexOf(lowest(key, next, RANGE.tuba[0]));
    // From below if there's room.
    const way = to >= 2 ? -1 : 1;
    [2, 1].forEach((off, i) => notes.push({ part: 'tuba', step: 8 + i * 4, lasts: 2.6, pitch: low[to + way * off]!, loud: 0.85 }));
  }
  // --- The horns, between its notes ---
  const voices = bar === -1 ? placeHorns(key, [chord])[0]! : strain.horns[at]!;
  each(last ? HORNS[1]! : tune.hornsOn, (_, step) => {
    for (const pitch of voices) notes.push({ part: 'horns', step, lasts: 1.2, pitch, loud: drums ? 0.9 : 0.6 });
  });

  // --- The tune ---
  // Strolling, it's whistled every other strain.
  if (bar !== -1 && (drums || back % 2 === 0)) {
    for (const n of strain.sung[at]!) {
      notes.push({ part: 'whistle', ...n, loud: 1 });
      if (!last) continue;
      // Another puppy joins in below, and the bells ring out the main notes.
      const scale = notesIn(key, RANGE.whistle);
      notes.push({ part: 'whistle', ...n, pitch: scale[scale.indexOf(n.pitch) - 2]!, loud: 0.45 });
      if (n.step % 4 === 0) notes.push({ part: 'bells', step: n.step, lasts: 4, pitch: n.pitch + 12, loud: 1 });
    }
  }
  if (full && bar !== -1) for (const n of strain.under[at]!) notes.push({ part: 'reeds', ...n, loud: 1 });

  // --- The drums ---
  if (rolling) {
    // Louder and louder into the quick bit.
    for (let step = 0; step < STEPS; step++) hit('snare', step, 0.12 + ((bar + ROLLS) * STEPS + step) * 0.02 + (step % 4 === 0 ? 0.12 : 0));
    hit('bass', 0, 0.8);
    return { notes, hits };
  }
  if (!drums) return { notes, hits };
  const filling = at % 4 === 3;
  each(last ? DRUMS[1]! : tune.drum, (_, step) => hit('bass', step, step === 0 ? 1 : 0.8));
  each(tune.snare, (mark, step) => { if (!filling || step < 8) hit('snare', step, mark === 'X' ? 0.9 : mark === 'x' ? 0.55 : 0.22); });
  // A roll at the end of every four bars.
  if (filling) for (let step = 8; step < STEPS; step++) if (at === STRAIN - 1 || step >= 12 || step % 2 === 0) hit('snare', step, 0.3 + (step - 8) * 0.06);
  if (full) for (const step of [4, 12]) hit('clash', step, last ? 0.8 : 0.6);
  if (at === 0 && full) hit('splash', 0, last ? 1 : 0.7);
  return { notes, hits };
}

/** Bars in the ending. */
export const ENDING_BARS = 2;

/** Once it's over: a fanfare and two woofs for whoever won, and a soft goodnight for everyone else. Steps run on past 16. */
export function scoreEnding(tune: Tune, won: boolean): Score {
  const notes: Note[] = [];
  const hits: Hit[] = [];
  const { key } = tune;
  const chord = (degree: number, step: number, lasts: number, loud: number) => {
    for (const pitch of placeHorns(key, [degree])[0]!) notes.push({ part: 'horns', step, lasts, pitch, loud });
    notes.push({ part: 'tuba', step, lasts, pitch: lowest(key, degree, RANGE.tuba[0]), loud });
  };
  const ladder = notesIn(key, RANGE.whistle, 0);
  const high = ladder.filter((p) => (p - key) % 12 === 0).at(-1)!;
  if (won) {
    for (const [degree, step, lasts] of [[0, 0, 2], [0, 3, 1], [0, 4, 3], [3, 8, 3], [4, 12, 3], [0, STEPS, 9]] as const) {
      chord(degree, step, lasts, 1);
      hits.push({ drum: 'bass', step, loud: 1 }, { drum: 'snare', step, loud: 0.9 });
    }
    // Up to the top of the key's own chord, and there it stays.
    const climb = ladder.filter((p) => p <= high).slice(-4);
    [[0, 3], [3, 1], [4, 4], [8, 4]].forEach(([step, lasts], i) => notes.push({ part: 'whistle', step: step!, lasts: lasts!, pitch: climb[i] ?? high, loud: 1 }));
    const scale = notesIn(key, RANGE.whistle);
    notes.push({ part: 'whistle', step: 12, lasts: 4, pitch: scale[scale.indexOf(high) - 1]!, loud: 1 }, { part: 'whistle', step: STEPS, lasts: 9, pitch: high, loud: 1 });
    [0, 1, 2, 3].forEach((i) => notes.push({ part: 'bells', step: STEPS + i, lasts: 6, pitch: notesIn(key, RANGE.bells, 0)[i]!, loud: 0.8 }));
    for (let step = 12; step < STEPS; step++) hits.push({ drum: 'snare', step, loud: 0.4 + (step - 12) * 0.12 });
    hits.push({ drum: 'splash', step: 0, loud: 0.8 }, { drum: 'splash', step: STEPS, loud: 1 }, { drum: 'woof', step: STEPS + 10, loud: 0.9 }, { drum: 'woof', step: STEPS + 13, loud: 1 });
  } else {
    chord(3, 0, 7, 0.55);
    chord(4, 8, 7, 0.5);
    chord(0, STEPS, 12, 0.5);
    // Down the scale and home.
    const scale = notesIn(key, RANGE.whistle);
    const home = scale.findIndex((p) => (p - key) % 12 === 0);
    [[0, 4], [4, 4], [8, 4], [12, 4], [STEPS, 11]].forEach(([step, lasts], i) => notes.push({ part: 'whistle', step: step!, lasts: lasts!, pitch: scale[home + [5, 4, 3, 1, 0][i]!]!, loud: 0.75 }));
  }
  return { notes, hits };
}
