/**
 * Makes up a synthwave tune from a seed. Everything here is plain numbers, with no sound, so the
 * tests can read the notes. `Music` in music.ts plays them and `Mood` in mood.ts picks the parts.
 *
 * The tune is laid out round the moment the last 30 s begin: bar 0 starts right then, and bars
 * before it count down to it. Bars are in sections of 8, so the big finish always lands on time.
 */

import { DOUBLE_SECONDS } from './tuning.ts';

/** A bar is four beats, and sixteen of these. */
export const STEPS = 16;
/** Bars in a section, and in a round of chords. */
export const SECTION = 8;
const ROUND = 4;

/** Beats a minute, until the last 30 s. */
export const PACE = { slowest: 100, fastest: 118 } as const;
/** Bars in the last 30 s: whole ones, so the game ends on a bar line. That's 104, 112 or 120 beats a minute. */
const FINALE_BARS = [13, 14, 15];

export type Mode = 'minor' | 'dorian' | 'major';
/** Half tones above the key's first note. */
export const SCALES: Record<Mode, readonly number[]> = { minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], major: [0, 2, 4, 5, 7, 9, 11] };
/** Mostly minor, which is what makes it sound like the 1980s at night. */
const MODES: Mode[] = ['minor', 'minor', 'minor', 'minor', 'minor', 'dorian', 'dorian', 'dorian', 'major', 'major'];

/** Four chords each, one a bar, numbered by the step of the scale they're built on. None is the sour one. */
const CHORDS: Record<Mode, { verse: number[][]; chorus: number[][]; /** The chord that leads home. */ turn: number }> = {
  minor: {
    verse: [[0, 5, 2, 6], [0, 0, 5, 6], [0, 3, 5, 6], [0, 6, 5, 6], [0, 5, 3, 4], [0, 2, 5, 6]],
    chorus: [[5, 6, 0, 2], [5, 2, 6, 0], [3, 5, 6, 0], [5, 6, 4, 0], [2, 6, 0, 5], [3, 6, 2, 5]],
    turn: 6,
  },
  dorian: {
    verse: [[0, 3, 0, 3], [0, 0, 3, 6], [0, 6, 3, 0], [0, 2, 3, 6], [0, 6, 2, 3]],
    chorus: [[6, 3, 0, 0], [2, 6, 3, 0], [3, 6, 0, 2], [2, 3, 0, 6]],
    turn: 6,
  },
  major: {
    verse: [[0, 5, 3, 4], [0, 2, 3, 4], [0, 0, 3, 4], [5, 3, 0, 4]],
    chorus: [[3, 4, 5, 0], [3, 0, 4, 5], [3, 4, 2, 5], [0, 4, 3, 3]],
    turn: 4,
  },
};

/** One bar each: r is the chord's root, o the octave over it, f its fifth, and a dot a rest. */
const BASSES = ['r.r.r.r.r.r.r.r.', 'r.rrr.rrr.rrr.rr', 'r.o.r.o.r.o.r.o.', 'rrorrrorrrorrror', 'r..r..r.r..r..o.', 'r.r.r.r.r.r.o.f.', 'rr.rr.rr.rr.r.o.'];
const KICKS = ['x...x...x...x...', 'x...x...x...x...', 'x.....x.x.......', 'x.......x.x.....', 'x..x....x.x.....'];
/** Closed hi-hats, with o for open ones. */
const HATS = ['x.x.x.x.x.x.x.x.', 'xxxxxxxxxxxxxxxx', '..o...o...o...o.', 'x.xxx.xxx.xxx.xo'];
/** Rungs of a ladder of the chord's notes, one each step; a dot is a rest. */
const ARPS = [
  '0123012301230123', '0123432101234321', '0213021302130213', '0120120120120123', '0313231303132313', '4321432143214321', '0.2.3.210.2.3.42', '01.301.301.30123',
];

/** When a bar of the lead's notes start, and how long they last, in steps. `CALLS` ask and `ANSWERS` settle. */
type Rhythm = [step: number, lasts: number][];
const CALLS: Rhythm[] = [
  [[0, 6], [6, 2], [8, 6]], [[0, 3], [3, 3], [6, 4], [12, 2], [14, 2]], [[0, 4], [4, 2], [6, 6]], [[2, 2], [4, 2], [6, 4], [10, 5]],
  [[0, 2], [2, 2], [4, 4], [8, 7]], [[0, 3], [3, 3], [6, 8]], [[0, 8], [8, 2], [10, 2], [12, 4]], [[0, 2], [4, 2], [6, 2], [8, 6]],
];
const ANSWERS: Rhythm[] = [[[0, 11]], [[0, 6], [6, 8]], [[0, 4], [4, 10]], [[0, 3], [3, 3], [6, 8]], [[0, 2], [2, 2], [4, 9]]];
/** Four bars of the lead: a and b are calls, and c is the answer. */
const PHRASES = ['abac', 'aabc', 'abbc', 'aaac'];
/** Sections before the build, counting back from it. */
const FORMS: ('verse' | 'chorus')[][] = [['verse', 'chorus'], ['verse', 'verse', 'chorus'], ['chorus', 'verse'], ['verse', 'chorus', 'chorus', 'verse']];

/** Where each part sits, as MIDI notes (60 is middle C). */
export const RANGE = { bass: [33, 56], chords: [45, 79], arp: [57, 91], lead: [64, 86] } as const;
/** The lead never jumps further than this between two notes, in half tones, and never by 6, which is hard to sing. */
export const MOST_LEAP = 9;

export type Part = 'bass' | 'chords' | 'arp' | 'lead';
export type Drum = 'kick' | 'snare' | 'hat' | 'open' | 'tom' | 'crash' | 'rise';
/** `step` and `lasts` are in sixteenths of a bar, and `loud` is from 0 to 1. */
export interface Note { part: Part; step: number; lasts: number; pitch: number; loud: number }
/** `pitch` is for toms: higher is higher. */
export interface Hit { drum: Drum; step: number; loud: number; pitch: number }
export interface Score { notes: Note[]; hits: Hit[] }
type Tone = Pick<Note, 'step' | 'lasts' | 'pitch'>;

interface Chord {
  /** The step of the scale it's built on. */
  degree: number;
  /** What the warm chords play: its root down low, and three notes spread out over that. */
  voices: number[];
}
export interface Section {
  /** One a bar. */
  chords: Chord[];
  /** The lead's notes in each bar. */
  lead: Tone[][];
}

export interface Tune {
  seed: number;
  /** The key: 0 for C up to 11 for B. */
  key: number;
  mode: Mode;
  /** Beats a minute, until the last 30 s. */
  pace: number;
  /** Bars in the last 30 s, and how fast that makes them. */
  finaleBars: number;
  finalePace: number;
  verse: Section;
  chorus: Section;
  form: ('verse' | 'chorus')[];
  bass: string;
  kick: string;
  hats: string;
  arp: string;
}

/** The same numbers every time for the same seed. */
function dice(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, pick: <T>(from: readonly T[]): T => from[Math.floor(next() * from.length)]! };
}
type Dice = ReturnType<typeof dice>;

interface Key { key: number; mode: Mode }
/** Goes up the scale: 0 is the key's first note low down, 7 the same an octave up, and so on. It can't leave the key. */
const pitchAt = ({ key, mode }: Key, step: number) => 24 + key + 12 * Math.floor(step / 7) + SCALES[mode][((step % 7) + 7) % 7]!;
/** Every note of the key between two pitches, or only a chord's three. */
function notesIn(key: Key, [low, high]: readonly [number, number], chord?: number): number[] {
  const all: number[] = [];
  for (let s = 0; s < 49; s++) {
    const p = pitchAt(key, s);
    if (p >= low && p <= high && (chord === undefined || [0, 2, 4].includes((s - chord + 49) % 7))) all.push(p);
  }
  return all;
}
/** The lowest this step of the scale goes in a range. */
function lowest(key: Key, degree: number, low: number): number {
  let p = pitchAt(key, degree);
  while (p < low) p += 12;
  while (p - 12 >= low) p -= 12;
  return p;
}

/** Spreads a chord out, moving as little as it can from the one before. `color` adds a seventh (6) or a ninth (8). */
function voice(key: Key, degree: number, color: number, before: number[] | null): number[] {
  const root = lowest(key, degree, RANGE.chords[0]);
  const choices = [2, 4, color].map((up) => {
    const p = lowest(key, degree + up, 55);
    return [p, p + 12].filter((q) => q <= RANGE.chords[1]);
  });
  let best: number[] = [];
  let least = Infinity;
  for (const a of choices[0]!) for (const b of choices[1]!) for (const c of choices[2]!) {
    const top = [a, b, c].sort((p, q) => p - q);
    const moved = before ? top.reduce((sum, p, i) => sum + Math.abs(p - before[i + 1]!), 0) : 0;
    const wide = top[2]! - top[0]!;
    // Wide, but not so much that it falls apart, and with no two notes rubbing together.
    const cost = moved + Math.abs((a + b + c) / 3 - 66) * 0.6 + Math.max(0, 8 - wide) * 2 + (top[1]! - top[0]! < 2 || top[2]! - top[1]! < 2 ? 9 : 0);
    if (cost >= least) continue;
    least = cost;
    best = top;
  }
  return [root, ...best];
}

/** Steps up and down from a bar's first note: mostly next door, with now and then a skip, and turning back after it. */
function contour(length: number, d: Dice): number[] {
  const line = [0];
  let way = d.next() < 0.5 ? -1 : 1;
  for (let i = 1; i < length; i++) {
    const roll = d.next();
    const size = roll < 0.12 ? 0 : roll < 0.72 ? 1 : roll < 0.92 ? 2 : 4;
    line.push(line[i - 1]! + way * size);
    if (size > 2 || d.next() < 0.35) way = -way;
  }
  return line;
}

/**
 * Eight bars you could hum: a four-bar phrase, and then the same again with a different ending. The
 * first time it's left hanging, and the second it comes home. Long notes and the ones on the beat
 * belong to the chord, and the quick ones between walk past.
 */
function writeLead(key: Key, chords: number[], middle: number, d: Dice): Tone[][] {
  const scale = notesIn(key, RANGE.lead);
  const a = d.pick(CALLS);
  const b = d.pick(CALLS.filter((c) => c !== a));
  const c = d.pick(ANSWERS);
  const end = d.pick(ANSWERS);
  const cells = { a: { rhythm: a, line: contour(a.length, d) }, b: { rhythm: b, line: contour(b.length, d) }, c: { rhythm: c, line: contour(c.length, d) }, end: { rhythm: end, line: contour(end.length, d) } };
  const plan = [...d.pick(PHRASES)] as ('a' | 'b' | 'c')[];
  let last = middle;

  const closest = (from: number[], want: number) => {
    const cost = (p: number) => {
      const leap = Math.abs(p - last);
      return Math.abs(p - want) + (leap > MOST_LEAP ? 50 : 0) + (leap === 6 ? 50 : 0);
    };
    return from.reduce((best, p) => (cost(p) < cost(best) ? p : best));
  };
  const write = (cell: { rhythm: Rhythm; line: number[] }, chord: number, home: boolean): Tone[] => {
    const inChord = notesIn(key, RANGE.lead, chord);
    // Start near where the last bar left off, but drift back to the middle.
    const start = scale.indexOf(closest(inChord, last + (middle - last) * 0.5));
    return cell.rhythm.map(([step, lasts], i) => {
      const want = scale[Math.max(0, Math.min(scale.length - 1, start + cell.line[i]!))]!;
      const homeward = home && i === cell.rhythm.length - 1;
      const tonics = scale.filter((p) => (p - key.key) % 12 === 0);
      const from = homeward ? tonics.filter((p) => inChord.includes(p)) : [];
      const pitch = closest(from.length > 0 ? from : step % 8 === 0 || lasts >= 4 ? inChord : scale, want);
      last = pitch;
      return { step, lasts, pitch };
    });
  };
  const phrase = plan.map((name, i) => write(cells[name], chords[i]!, false));
  last = phrase[2]!.at(-1)!.pitch;
  return [...phrase, ...phrase.slice(0, 3).map((bar) => bar.map((n) => ({ ...n }))), write(cells.end, chords[3]!, true)];
}

/** Whether a lead is worth humming: it goes somewhere, but not all over the place. */
function singable(lead: Tone[][]): boolean {
  const pitches = lead.flat().map((n) => n.pitch);
  const wide = Math.max(...pitches) - Math.min(...pitches);
  const loop = [...pitches, pitches[0]!];
  const same = loop.filter((p, i) => i > 1 && p === loop[i - 1] && p === loop[i - 2]).length;
  return new Set(pitches).size >= 5 && wide >= 7 && wide <= 16 && same <= 1
    && loop.every((p, i) => i === 0 || Math.abs(p - loop[i - 1]!) <= MOST_LEAP && Math.abs(p - loop[i - 1]!) !== 6);
}

function writeSection(key: Key, degrees: number[], color: number, middle: number, d: Dice): Section {
  const chords: Chord[] = [];
  for (let i = 0; i < SECTION; i++) {
    const degree = degrees[i % ROUND]!;
    chords.push({ degree, voices: voice(key, degree, color, chords.at(-1)?.voices ?? null) });
  }
  // Throw away the dull and the wild ones.
  let lead = writeLead(key, degrees, middle, d);
  for (let i = 0; i < 200 && !singable(lead); i++) lead = writeLead(key, degrees, middle, d);
  return { chords, lead };
}

export function writeTune(seed: number): Tune {
  const d = dice(seed);
  // The first few numbers of seeds next to each other are alike.
  for (let i = 0; i < 4; i++) d.next();
  const mode = d.pick(MODES);
  const key: Key = { key: Math.floor(d.next() * 12), mode };
  const pace = PACE.slowest + Math.floor(d.next() * (PACE.fastest - PACE.slowest + 1));
  const finaleBars = FINALE_BARS.find((bars) => (bars * 240) / DOUBLE_SECONDS >= pace)!;
  const color = d.pick([6, 8, 8]);
  const verse = d.pick(CHORDS[mode].verse);
  const chorus = d.pick(CHORDS[mode].chorus);
  return {
    seed, ...key, pace, finaleBars, finalePace: (finaleBars * 240) / DOUBLE_SECONDS,
    verse: writeSection(key, verse, color, 72, d),
    // The chorus sings higher.
    chorus: writeSection(key, chorus, color, 76, d),
    form: d.pick(FORMS), bass: d.pick(BASSES), kick: d.pick(KICKS), hats: d.pick(HATS), arp: d.pick(ARPS),
  };
}

// --- Laying it out in time ---

/** Seconds from the start of the last 30 s to the start of a bar: below 0 for bars before it. */
export const barAt = (tune: Tune, bar: number) => (bar * 240) / (bar < 0 ? tune.pace : tune.finalePace);
/** Seconds each sixteenth lasts in this bar. */
export const stepIn = (tune: Tune, bar: number) => 15 / (bar < 0 ? tune.pace : tune.finalePace);
/** Which bar is playing at a time counted like `barAt`'s. */
export const barOf = (tune: Tune, seconds: number) => Math.floor((seconds * (seconds < 0 ? tune.pace : tune.finalePace)) / 240 + 1e-6);

/** What a bar is for. `times` is how many times this section has been counted, to play it a little differently. */
export function placeOf(tune: Tune, bar: number): { kind: 'verse' | 'chorus' | 'build' | 'finale'; at: number; times: number } {
  const at = ((bar % SECTION) + SECTION) % SECTION;
  const section = Math.floor(bar / SECTION);
  if (section >= 0) return { kind: 'finale', at, times: section };
  if (section === -1) return { kind: 'build', at, times: 0 };
  const back = -2 - section;
  return { kind: tune.form[back % tune.form.length]!, at, times: back };
}

/** How much is playing: 0 is bass and chords, 1 adds drums and the arpeggio, and 2 adds the lead. */
export type Level = 0 | 1 | 2;

/** Fills the end of a long note with a step toward the next one, for when a section comes round again. */
function dressUp(key: Key, bar: Tone[], next: number): Tone[] {
  const scale = notesIn(key, RANGE.lead);
  return bar.flatMap((n, i) => {
    const after = bar[i + 1];
    if (n.lasts < 6 || (after?.step ?? STEPS) - n.step - n.lasts > 2) return [n];
    const way = Math.sign((after?.pitch ?? next) - n.pitch) || 1;
    const passing = scale[scale.indexOf(n.pitch) + way] ?? n.pitch;
    return [{ ...n, lasts: n.lasts - 2 }, { step: n.step + n.lasts - 2, lasts: 2, pitch: passing }];
  });
}

/**
 * Every note and drum in one bar. `fresh` is whether the drums have only just come in, which gets
 * a crash cymbal. The build and the last 30 s have parts of their own, whatever the level.
 */
export function scoreBar(tune: Tune, bar: number, level: Level, fresh = false): Score {
  const notes: Note[] = [];
  const hits: Hit[] = [];
  const { kind, at, times } = placeOf(tune, bar);
  const building = kind === 'build';
  const big = kind === 'finale';
  const section = kind === 'verse' || building ? tune.verse : tune.chorus;
  const turning = (building && at >= 6) || (big && bar === tune.finaleBars - 1);
  // The last bars of the build and of the game lean on the chord that leads home.
  const turn = CHORDS[tune.mode].turn;
  const chord = turning ? { degree: turn, voices: voice(tune, turn, 8, section.chords[at === 0 ? 7 : at - 1]!.voices) } : section.chords[at]!;
  const drums = building || big || level > 0;
  const hit = (drum: Drum, step: number, loud: number, pitch = 1) => hits.push({ drum, step, loud, pitch });

  const root = lowest(tune, chord.degree, RANGE.bass[0]);
  // In the build the bass stays on one note while the chords move over it.
  const low = building && !turning ? lowest(tune, 4, RANGE.bass[0]) : root;
  const line = building ? BASSES[0]! : tune.bass;
  [...line].forEach((c, step) => {
    if (c === '.') return;
    const pitch = c === 'o' ? low + 12 : c === 'f' ? lowest(tune, chord.degree + 4, low) : low;
    notes.push({ part: 'bass', step, lasts: line[step + 1] === '.' ? 1.8 : 0.9, pitch, loud: step % 4 === 0 ? 1 : 0.8 });
  });
  for (const pitch of chord.voices) notes.push({ part: 'chords', step: 0, lasts: STEPS, pitch, loud: big ? 1 : level === 0 && !building ? 0.9 : 0.75 });

  if (drums) {
    const ladder = notesIn(tune, RANGE.arp, chord.degree);
    const from = building && at >= 4 ? 2 : big && at >= 4 ? 1 : 0;
    [...tune.arp].forEach((c, step) => {
      if (c === '.') return;
      const loud = (step % 4 === 0 ? 1 : 0.7) * (building ? 0.5 + at / 14 : 1);
      notes.push({ part: 'arp', step, lasts: 1, pitch: ladder[from + Number(c)]!, loud });
    });
  }
  if (building) {
    // The snare runs faster and faster, the kick drops out at the end, and a hiss rises all through.
    if (at === 0) hit('crash', 0, 0.6);
    if (at === 4) hit('rise', 0, 1);
    for (let step = 0; step < STEPS; step++) {
      if (at < 7 && step % 4 === 0) hit('kick', step, 0.9);
      const every = at < 4 ? 8 : at < 6 ? 4 : at < 7 ? 2 : 1;
      if (at < 4 ? step % 8 === 4 : step % every === 0) hit('snare', step, at < 4 ? 0.7 : 0.25 + (at - 4 + step / STEPS) * 0.16);
    }
  } else if (drums) {
    const filling = at % ROUND === 3;
    const full = at === SECTION - 1 || turning;
    if (fresh || (at === 0 && (big || kind === 'chorus'))) hit('crash', 0, big ? 1 : 0.7);
    [...tune.kick].forEach((c, step) => { if (c === 'x') hit('kick', step, 1); });
    for (const step of [4, 12]) if (!full || step === 4) hit('snare', step, 1);
    [...tune.hats].forEach((c, step) => {
      if (c === '.' || (filling && step >= 12)) return;
      hit(c === 'o' ? 'open' : 'hat', step, step % 4 === 2 ? 0.9 : 0.6);
    });
    // Round the toms at the end of every four bars, and for longer at the end of every eight.
    if (full) [8, 9, 10, 11, 12, 13, 14, 15].forEach((step, i) => hit(i < 2 ? 'snare' : 'tom', step, 0.7 + i * 0.03, 1.5 - i * 0.1));
    else if (filling) [13, 14, 15].forEach((step, i) => hit('tom', step, 0.8, 1.4 - i * 0.2));
  }

  if (!building && (big || level === 2)) {
    const plain = turning ? climb(tune, chord.degree) : section.lead[at]!;
    const next = section.lead[(at + 1) % SECTION]![0]!.pitch;
    const sung = !turning && times % 2 === 1 && at % ROUND < 3 ? dressUp(tune, plain, next) : plain;
    for (const n of sung) notes.push({ part: 'lead', ...n, loud: 1 });
    // In the last 30 s a second voice sings along, two steps of the scale below.
    if (big) {
      const scale = notesIn(tune, [RANGE.lead[0] - 6, RANGE.lead[1]]);
      for (const n of sung) notes.push({ part: 'lead', step: n.step, lasts: n.lasts, pitch: scale[scale.indexOf(n.pitch) - 2]!, loud: 0.5 });
    }
  }
  return { notes, hits };
}

/** A run up the chord into the ending. */
function climb(key: Key, degree: number): Tone[] {
  const ladder = notesIn(key, RANGE.lead, degree).slice(0, 6);
  return [0, 2, 4, 6, 8, 10].map((step, i) => ({ step, lasts: i === 5 ? 6 : 2, pitch: ladder[Math.min(i, ladder.length - 1)]! }));
}

/** Bars in the ending, with the last chord ringing on after them. */
export const ENDING_BARS = 2;

/** Two bars after the game: a fanfare if you won, and a soft landing if you didn't. Steps run on past 16. */
export function scoreEnding(tune: Tune, won: boolean): Score {
  const notes: Note[] = [];
  const hits: Hit[] = [];
  const home = voice(tune, 0, won ? 7 : 8, null);
  const bass = lowest(tune, 0, RANGE.bass[0]);
  const ladder = notesIn(tune, RANGE.lead, 0);
  if (won) {
    for (const [step, lasts] of [[0, 2], [3, 2], [6, 8], [STEPS, 20]] as const) {
      for (const pitch of home) notes.push({ part: 'chords', step, lasts, pitch, loud: 1 });
      notes.push({ part: 'bass', step, lasts: Math.min(lasts, 12), pitch: bass, loud: 1 });
      hits.push({ drum: 'kick', step, loud: 1, pitch: 1 }, { drum: 'snare', step, loud: step === 6 ? 1 : 0.7, pitch: 1 });
    }
    [[0, 2], [3, 2], [6, 4], [10, 2], [12, 2], [14, 2]].forEach(([step, lasts], i) => notes.push({ part: 'lead', step: step!, lasts: lasts!, pitch: ladder[[0, 1, 2, 1, 2, 3][i]!]!, loud: 1 }));
    // The last note is the key's own, up high.
    const tonic = ladder.filter((p) => (p - tune.key) % 12 === 0).at(-1)!;
    notes.push({ part: 'lead', step: STEPS, lasts: 16, pitch: tonic, loud: 1 });
    [0, 1, 2, 3, 4, 5].forEach((i) => hits.push({ drum: 'tom', step: 10 + i, loud: 0.8, pitch: 1.5 - i * 0.12 }));
    hits.push({ drum: 'crash', step: 0, loud: 0.8, pitch: 1 }, { drum: 'crash', step: STEPS, loud: 1, pitch: 1 });
  } else {
    const away = voice(tune, 3, 8, home);
    for (const pitch of away) notes.push({ part: 'chords', step: 0, lasts: STEPS, pitch, loud: 0.8 });
    for (const pitch of home) notes.push({ part: 'chords', step: STEPS, lasts: 20, pitch, loud: 0.8 });
    notes.push({ part: 'bass', step: 0, lasts: 14, pitch: lowest(tune, 3, RANGE.bass[0]), loud: 0.6 }, { part: 'bass', step: STEPS, lasts: 16, pitch: bass, loud: 0.6 });
    // A slow walk down, and home.
    const down = notesIn(tune, RANGE.arp, 3).slice(1, 5).reverse();
    down.forEach((pitch, i) => notes.push({ part: 'arp', step: i * 4, lasts: 3, pitch, loud: 0.8 }));
    notesIn(tune, RANGE.arp, 0).slice(0, 3).reverse().forEach((pitch, i) => notes.push({ part: 'arp', step: STEPS + i * 4, lasts: 4, pitch, loud: 0.7 }));
  }
  return { notes, hits };
}
