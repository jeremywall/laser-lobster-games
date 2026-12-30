import { fits, getItem } from './items.ts';
import type { Color, Look, ThemeId } from './items.ts';
import { FEET, isFoot, PARTS } from './parts.ts';
import type { PartId, PerPart } from './parts.ts';
import { shuffled } from './random.ts';
import type { Random } from './random.ts';

/**
 * The silly titles at the end of a game, and who gets them. Whatever the game picked for someone who
 * ran out of time never counts as their own choice.
 */

export interface TitleWords { name: string; emoji: string; why: string }

// --- Mystery Makeover: six titles, which tied players share ---

export const TEAM_TITLES = {
  taste: { name: 'Purrfect Taste', emoji: '🎯', why: 'Matched the most' },
  catastrophe: { name: 'Fashion Cat-astrophe', emoji: '🙀', why: 'Matched the least' },
  quick: { name: 'Quick Whiskers', emoji: '⚡', why: 'Fastest picker' },
  shoes: { name: 'Sole Mate', emoji: '👟', why: 'Best with shoes' },
  nap: { name: 'Cat Nap', emoji: '💤', why: 'Most random picks' },
  ahead: { name: 'Ahead of Their Time', emoji: '🛸', why: 'Most off-theme picks' },
} as const satisfies Record<string, TitleWords>;
export type TeamTitleId = keyof typeof TEAM_TITLES;
export interface TeamTitle { title: TeamTitleId; by: string[] }

/** One player's game so far. */
export interface PickRecord {
  /** Parts they chose something for themselves, and how many of those matched the secret outfit or didn't fit the theme. */
  chosen: number;
  exact: number;
  wrong: number;
  /** The same, for shoes only. */
  shoes: number;
  shoesExact: number;
  /** Parts the game had to pick for them. */
  random: number;
  /** All the parts they've had, and the time they took over them. */
  parts: number;
  ms: number;
}
export const newRecord = (): PickRecord => ({ chosen: 0, exact: 0, wrong: 0, shoes: 0, shoesExact: 0, random: 0, parts: 0, ms: 0 });

export function recordPick(record: PickRecord, part: PartId, picked: string | undefined, secret: string, theme: ThemeId) {
  record.parts++;
  if (picked === undefined) {
    record.random++;
    return;
  }
  const exact = Number(picked === secret);
  record.chosen++;
  record.exact += exact;
  if (!fits(picked, theme)) record.wrong++;
  if (!isFoot(part)) return;
  record.shoes++;
  record.shoesExact += exact;
}

/** Everyone with the highest score. A score of null means they can't have this one. */
function best(players: readonly string[], score: (id: string) => number | null): string[] {
  const scores = players.map((id) => ({ id, n: score(id) })).filter((s): s is { id: string; n: number } => s.n !== null);
  const most = Math.max(...scores.map((s) => s.n));
  return scores.filter((s) => s.n === most).map((s) => s.id);
}

/**
 * Who gets each of the six, leaving out any that nobody earned. Accuracy is the share of your own
 * picks that matched, so having more parts is no advantage. Someone whose picks were all random can
 * only be Cat Nap. On your own there's nobody to compare with, so there are none.
 */
export function teamTitles(players: readonly string[], records: ReadonlyMap<string, PickRecord>): TeamTitle[] {
  if (players.length < 2) return [];
  const of = (id: string) => records.get(id) ?? newRecord();
  const accuracy = (id: string) => (of(id).chosen ? of(id).exact / of(id).chosen : null);
  /** Nobody gets it for none at all. */
  const some = (n: number) => (n > 0 ? n : null);
  const top = best(players, (id) => some(accuracy(id) ?? 0));
  const least = best(players, (id) => { const a = accuracy(id); return a === null ? null : -a; });
  const titles: Record<TeamTitleId, string[]> = {
    taste: top,
    // Not when everyone's level.
    catastrophe: least.some((id) => top.includes(id)) || top.length === 0 ? [] : least,
    quick: best(players, (id) => (of(id).chosen ? -of(id).ms / of(id).parts : null)),
    shoes: best(players, (id) => (of(id).shoes ? some(of(id).shoesExact / of(id).shoes) : null)),
    nap: best(players, (id) => some(of(id).random)),
    ahead: best(players, (id) => some(of(id).wrong)),
  };
  return (Object.keys(TEAM_TITLES) as TeamTitleId[]).filter((title) => titles[title].length > 0).map((title) => ({ title, by: titles[title] }));
}

// --- Style Contest: a title of their own for everyone ---

export const STAR_TITLES = {
  sparkles: { name: 'Most Sparkles', emoji: '✨', why: 'Wore the most sparkly things' },
  hat: { name: 'Bravest Hat', emoji: '🎩', why: 'Hats that had nothing to do with the theme' },
  rainbow: { name: 'Walking Rainbow', emoji: '🌈', why: 'Wore the most colors' },
  oddShoes: { name: 'Oddest Shoes', emoji: '👟', why: 'The most mixed-up paws' },
  onTheme: { name: 'Totally On Theme', emoji: '🎯', why: 'The most things that fit the theme' },
  ahead: { name: 'Ahead of Their Time', emoji: '🛸', why: 'The most things that didn’t fit the theme' },
  stylist: { name: 'Fur Stylist', emoji: '🎨', why: 'Changed fur the most' },
  tried: { name: 'Tried on Everything', emoji: '🛍️', why: 'Changed clothes the most' },
  stripes: { name: 'Earned Their Stripes', emoji: '🦓', why: 'Wore the most stripes' },
  spots: { name: 'Spot On', emoji: '🐞', why: 'Wore the most dots' },
  pink: { name: 'Pretty in Pink', emoji: '🌸', why: 'Wore the most pink' },
  gold: { name: 'Good as Gold', emoji: '🏅', why: 'Wore the most gold' },
  sets: { name: 'Perfectly Paired Paws', emoji: '🐾', why: 'The most matching sets of shoes' },
  quick: { name: 'Quick Whiskers', emoji: '⚡', why: 'Fastest dresser' },
  nap: { name: 'Cat Nap', emoji: '💤', why: 'Let the game dress the most parts' },
  showstopper: { name: 'Showstopper', emoji: '💖', why: 'The most votes in one round' },
} as const satisfies Record<string, TitleWords>;

/** For anyone who wasn't the most anything. */
export const SPARE_TITLES = {
  whiskers: { name: 'The Cat’s Whiskers', emoji: '😸', why: 'Simply the best' },
  legend: { name: 'Catwalk Legend', emoji: '🌟', why: 'What a walk' },
  pawsome: { name: 'Purely Pawsome', emoji: '😻', why: 'What a cat' },
  furbulous: { name: 'Absolutely Fur-bulous', emoji: '💅', why: 'What a look' },
  lives: { name: 'Nine Lives of Style', emoji: '😼', why: 'Never the same twice' },
  cool: { name: 'Too Cool for the Catwalk', emoji: '😎', why: 'What an attitude' },
  strut: { name: 'Super Strutter', emoji: '🕺', why: 'What a strut' },
  meow: { name: 'The Meow Factor', emoji: '🎤', why: 'They’ve just got it' },
} as const satisfies Record<string, TitleWords>;

export type StarTitleId = keyof typeof STAR_TITLES | keyof typeof SPARE_TITLES;
export interface StarTitle { by: string; title: StarTitleId }
export const starTitleWords = (id: StarTitleId): TitleWords => ({ ...STAR_TITLES, ...SPARE_TITLES })[id];

type Measure = keyof typeof STAR_TITLES;
/** How much of each thing one player has done. The most gets the title. */
export type StyleRecord = Record<Exclude<Measure, 'quick'>, number> & { rounds: number; finished: number; ms: number };
export const newStyle = (): StyleRecord => ({
  sparkles: 0, hat: 0, rainbow: 0, oddShoes: 0, onTheme: 0, ahead: 0, stylist: 0, tried: 0, stripes: 0, spots: 0, pink: 0, gold: 0, sets: 0, nap: 0, showstopper: 0,
  rounds: 0, finished: 0, ms: 0,
});

/** Adds what they chose this round. `took` is how long they had been dressing, and `finished` whether they said they were done. */
export function recordStyle(record: StyleRecord, chosen: Partial<PerPart<string>>, theme: ThemeId, took: number, finished: boolean) {
  const on = PARTS.flatMap((part) => chosen[part] ?? []);
  const count = (test: (id: string) => boolean) => on.filter(test).length;
  const look = (what: Look) => count((id) => getItem(id).look.includes(what));
  const color = (what: Color) => count((id) => getItem(id).colors.includes(what));
  const shoes = FEET.flatMap((foot) => chosen[foot] ?? []);
  const kinds = new Set(shoes).size;
  record.sparkles += look('sparkly');
  record.stripes += look('stripy');
  record.spots += look('spotty');
  record.pink += color('pink');
  record.gold += color('gold');
  record.rainbow += new Set(on.flatMap((id) => getItem(id).colors)).size;
  record.hat += Number(!!chosen.head && !fits(chosen.head, theme));
  record.onTheme += count((id) => fits(id, theme));
  record.ahead += count((id) => !fits(id, theme));
  record.oddShoes += Math.max(0, kinds - 1);
  record.sets += Number(shoes.length === FEET.length && kinds === 1);
  record.nap += PARTS.length - on.length;
  record.rounds++;
  record.finished += Number(finished);
  record.ms += took;
}

/**
 * One title each, all different. As many players as possible get one for being the most something. A
 * tie goes to whoever needs it for that. Anyone left gets a spare.
 */
export function starTitles(players: readonly string[], records: ReadonlyMap<string, StyleRecord>, random: Random): StarTitle[] {
  const score = (id: string, title: Measure): number | null => {
    const r = records.get(id);
    if (!r) return null;
    if (title === 'quick') return r.finished ? -r.ms / r.rounds : null;
    return r[title] > 0 ? r[title] : null;
  };
  const leaders = (Object.keys(STAR_TITLES) as Measure[]).map((title) => ({ title, by: best(players, (id) => score(id, title)) }));
  const holder = new Map<Measure, string>();
  /** Finds them a title, moving others on to another of theirs if that frees one up. */
  function place(id: string, asked: Set<Measure>): boolean {
    for (const { title, by } of leaders) {
      if (!by.includes(id) || asked.has(title)) continue;
      asked.add(title);
      const before = holder.get(title);
      if (before !== undefined && !place(before, asked)) continue;
      holder.set(title, id);
      return true;
    }
    return false;
  }
  for (const id of shuffled(players, random)) place(id, new Set());
  const earned = new Map([...holder].map(([title, id]) => [id, title]));
  const spares = shuffled(Object.keys(SPARE_TITLES) as (keyof typeof SPARE_TITLES)[], random);
  return players.map((by) => ({ by, title: earned.get(by) ?? spares.pop()! }));
}
