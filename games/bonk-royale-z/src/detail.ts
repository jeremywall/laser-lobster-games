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

// The map's things go square by square (see squares.ts), by how far off the nearest edge of their square is.
/** The full versions of a square's things are drawn up to this far away. */
export const SQUARE_FULL_RANGE = 10;
/** The lighter versions are drawn up to this far away, and past it the simple ones, all the way out to the fog. */
export const SQUARE_LIGHTER_RANGE = 48;

/** The best version this rung of the quality ladder draws, however close it is. */
export function bestDetail(rung: number): Detail {
  return has(rung, 'fullModels') ? 'full' : has(rung, 'models') ? 'lighter' : 'simple';
}

/**
 * The version to draw of something `away` units off. `was` is the version it's drawn as now.
 * `zoom` is how many times bigger the view makes things, as through the sniper's scope.
 */
export function detailAt(rung: number, away: number, was: Detail = 'simple', zoom = 1): Detail {
  return pick(rung, away / zoom, was, FULL_RANGE, LIGHTER_RANGE);
}

/** The version to draw everything in a square of the map as, `away` units off. `was` is the version it's drawn as now. */
export function squareDetailAt(rung: number, away: number, was: Detail = 'simple'): Detail {
  return pick(rung, away, was, SQUARE_FULL_RANGE, SQUARE_LIGHTER_RANGE);
}

function pick(rung: number, seen: number, was: Detail, full: number, lighter: number): Detail {
  const best = DETAILS.indexOf(bestDetail(rung));
  const now = DETAILS.indexOf(was);
  const hold = (version: number) => (now <= version ? DETAIL_HOLD : 1);
  const wanted = seen <= full * hold(0) ? 0 : seen <= lighter * hold(1) ? 1 : 2;
  return DETAILS[Math.max(best, wanted)]!;
}
