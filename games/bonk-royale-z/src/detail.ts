import type { Fineness } from './bumps.ts';
import type { Cladding } from './materials.ts';
import { has } from './quality.ts';

/**
 * Which version of a model to draw. Every high-poly model comes in three: `full` with everything
 * modeled, a `lighter` one with the same outline and less in it, and a `simple` one, which is
 * Bonk Royale's own model. The quality level picks the best a device gets (High the full one,
 * Medium the lighter one, Low the simple one), and things further away get simpler ones.
 *
 * It's plain math, so the tests can run it without a browser.
 */
export type Detail = 'full' | 'lighter' | 'simple';

/** From the best down. */
export const DETAILS: readonly Detail[] = ['full', 'lighter', 'simple'];

// Change these to tune how far off models get simpler, in units.
/** The full version is drawn up to this far away. */
export const FULL_RANGE = 5;
/** The lighter version is drawn up to this far away, and past it the simple one. */
export const LIGHTER_RANGE = 32;
/** Once a version is on, it stays on for this much further, so nothing flickers between two of them at the edge. */
export const DETAIL_HOLD = 1.15;

/** At most this many people are drawn in full at once: the nearest. In a crowd nobody can look at more. */
export const PEOPLE_FULL = 2;

/** People further off than this are posed at most so many times a second, the furthest first: they're small enough that nobody can tell. */
export const POSE_LESS: readonly (readonly [away: number, times: number])[] = [[80, 15], [40, 30]];
/** How long to leave between posing someone `away` units off, in seconds: 0 for every frame. */
export function poseEvery(away: number): number {
  const less = POSE_LESS.find(([from]) => away > from);
  return less ? 1 / less[1] : 0;
}

// The map's things go square by square (see squares.ts), by how far off the nearest edge of their square is.
/** The full versions of a square's things are drawn up to this far away. */
export const SQUARE_FULL_RANGE = 5;
/** The lighter versions are drawn up to this far away, and past it the simple ones, all the way out to the fog. */
export const SQUARE_LIGHTER_RANGE = 42;

// Trees go one by one instead (see grove.ts), and melt from one version into the next between these two distances.
/** Up to the first of these a tree is in full, and past the second it's the lighter version. */
export const TREE_FULL_FADE: readonly [number, number] = [17, 23];
/** Up to the first of these it's the lighter version, and past the second the simple one, all the way out to the fog. */
export const TREE_LIGHTER_FADE: readonly [number, number] = [42, 52];
/** Which stretches trees change version over at this rung of the quality ladder. Under 0 they never have the version before it. */
export interface TreeFades { full: readonly [number, number]; lighter: readonly [number, number] }
export function treeFades(rung: number): TreeFades {
  const never = [-2, -1] as const;
  const best = bestDetail(rung);
  return { full: best === 'full' ? TREE_FULL_FADE : never, lighter: best === 'simple' ? never : TREE_LIGHTER_FADE };
}

/** The best version this rung of the quality ladder draws, however close it is. */
export function bestDetail(rung: number): Detail {
  return has(rung, 'fullModels') ? 'full' : has(rung, 'models') ? 'lighter' : 'simple';
}

/** How much of the materials (see materials.ts) this rung of the quality ladder draws. */
export function claddingAt(rung: number): Cladding {
  return has(rung, 'fullMaterials') ? 'full' : has(rung, 'materials') ? 'light' : 'none';
}

/** How finely this rung draws the big hills' rough ground (see bumps.ts), or null for plain ground. */
export function bumpsAt(rung: number): Fineness | null {
  return has(rung, 'fineHills') ? 'fine' : has(rung, 'roughHills') ? 'rough' : null;
}

/**
 * The version to draw of something `away` units off. `was` is the version it's drawn as now.
 * `zoom` is how many times bigger the view makes things, as through the sniper's scope.
 */
export function detailAt(rung: number, away: number, was: Detail = 'simple', zoom = 1): Detail {
  return pick(rung, away / zoom, was, FULL_RANGE, LIGHTER_RANGE);
}

/** The versions to draw people in, each this far off and drawn in the version `was` says now: as `detailAt`, with only the nearest few in full. */
export function peopleDetail(rung: number, away: readonly number[], was: readonly Detail[], zoom = 1): Detail[] {
  const versions = away.map((far, i) => detailAt(rung, far, was[i], zoom));
  // Someone already in full keeps their place until someone's clearly nearer.
  const near = (i: number) => away[i]! / (was[i] === 'full' ? DETAIL_HOLD : 1);
  const full = away.map((_, i) => i).filter((i) => versions[i] === 'full').sort((a, b) => near(a) - near(b));
  for (const i of full.slice(PEOPLE_FULL)) versions[i] = 'lighter';
  return versions;
}

/**
 * As `detailAt`, for something `size` times as big as a person, whose bits can be seen from that much
 * further off: a sasquatch, a ship. There's only one or a few of each, and its lighter version is one
 * draw where the simple one is dozens, so far off it stays the lighter one. The simple one is only for Low.
 */
export function bigDetailAt(rung: number, away: number, size: number, was: Detail = 'simple', zoom = 1): Detail {
  const version = pick(rung, away / zoom / size, was, FULL_RANGE, LIGHTER_RANGE);
  return version === 'simple' && bestDetail(rung) !== 'simple' ? 'lighter' : version;
}

/** The version to draw everything in a square of the map as, `away` units off. `was` is the version it's drawn as now. */
export function squareDetailAt(rung: number, away: number, was: Detail = 'simple'): Detail {
  return pick(rung, away, was, SQUARE_FULL_RANGE, SQUARE_LIGHTER_RANGE);
}

// Things that come in crowds: gnomes, chickens and aliens.
/** At most this many of a crowd are drawn in full at once: the nearest. */
export const CROWD_FULL = 3;
/** And all of a crowd together never takes more triangles than this, counting its shadows. */
export const CROWD_MOST = 200_000;

/**
 * The versions to draw a crowd in: each one's by how far off it is (`away`), with only the nearest in
 * full. `cost` is how many triangles one takes in each version, shadow and all, and `was` the versions
 * they're drawn as now. A crowd that would go over `most` has its furthest ones made simpler until it fits.
 */
export function crowdDetail(rung: number, away: readonly number[], cost: (version: Detail) => number, was: readonly (Detail | undefined)[] = [], most = CROWD_MOST): Detail[] {
  // At Low it's as it always was.
  if (bestDetail(rung) === 'simple') return away.map(() => 'simple');
  const nearest = away.map((_, i) => i).sort((a, b) => away[a]! - away[b]!);
  const versions: Detail[] = away.map((far, i) => pick(rung, far, was[i] ?? 'simple', FULL_RANGE, LIGHTER_RANGE));
  let full = 0;
  for (const i of nearest) if (versions[i] === 'full' && ++full > CROWD_FULL) versions[i] = 'lighter';
  let total = versions.reduce((sum, version) => sum + cost(version), 0);
  for (const [from, to] of [['lighter', 'simple'], ['full', 'lighter']] as const) {
    const saved = cost(from) - cost(to);
    if (saved <= 0) continue;
    for (let k = nearest.length - 1; k >= 0 && total > most; k--) {
      const i = nearest[k]!;
      if (versions[i] !== from) continue;
      versions[i] = to;
      total -= saved;
    }
  }
  return versions;
}

function pick(rung: number, seen: number, was: Detail, full: number, lighter: number): Detail {
  const best = DETAILS.indexOf(bestDetail(rung));
  const now = DETAILS.indexOf(was);
  const hold = (version: number) => (now <= version ? DETAIL_HOLD : 1);
  const wanted = seen <= full * hold(0) ? 0 : seen <= lighter * hold(1) ? 1 : 2;
  return DETAILS[Math.max(best, wanted)]!;
}
