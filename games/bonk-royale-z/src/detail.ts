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
export const FULL_RANGE = 14;
/** The lighter version is drawn up to this far away, and past it the simple one. */
export const LIGHTER_RANGE = 38;
/** Once a version is on, it stays on for this much further, so nothing flickers between two of them at the edge. */
export const DETAIL_HOLD = 1.15;

/** The best version this rung of the quality ladder draws, however close it is. */
export function bestDetail(rung: number): Detail {
  return has(rung, 'fullModels') ? 'full' : has(rung, 'models') ? 'lighter' : 'simple';
}

/**
 * The version to draw of something `away` units off. `was` is the version it's drawn as now.
 * `zoom` is how many times bigger the view makes things, as through the sniper's scope.
 */
export function detailAt(rung: number, away: number, was: Detail = 'simple', zoom = 1): Detail {
  const best = DETAILS.indexOf(bestDetail(rung));
  const seen = away / zoom;
  const now = DETAILS.indexOf(was);
  const hold = (version: number) => (now <= version ? DETAIL_HOLD : 1);
  const wanted = seen <= FULL_RANGE * hold(0) ? 0 : seen <= LIGHTER_RANGE * hold(1) ? 1 : 2;
  return DETAILS[Math.max(best, wanted)]!;
}
