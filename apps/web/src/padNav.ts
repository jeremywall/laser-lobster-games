/**
 * Spatial focus moves for the controller on the site's pages: from where focus is, go to the
 * nearest focusable thing in the way pushed, the way a TV app does. It doesn't follow tab order.
 *
 * Works on plain rectangles, so the tests can run it without a browser.
 */
import type { Dir } from './pad.ts';

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** How far a target may overlap the thing focused and still count as past it, in px. */
const OVERLAP = 2;
/** How much being off to the side costs, against distance the way pushed. */
const SIDE_COST = 2;
/** A little extra for being off-center, so the best-lined-up of a row wins. */
const CENTER_COST = 0.25;

const centerX = (r: Rect) => (r.left + r.right) / 2;
const centerY = (r: Rect) => (r.top + r.bottom) / 2;

/** How far `to` is past `from` the way pushed (0 if touching), or null if it isn't past it. */
function ahead(from: Rect, to: Rect, dir: Dir, strict: boolean): number | null {
  switch (dir) {
    case 'right':
      if (strict ? to.left < from.right - OVERLAP : centerX(to) <= centerX(from) + 1) return null;
      return Math.max(0, to.left - from.right);
    case 'left':
      if (strict ? to.right > from.left + OVERLAP : centerX(to) >= centerX(from) - 1) return null;
      return Math.max(0, from.left - to.right);
    case 'down':
      if (strict ? to.top < from.bottom - OVERLAP : centerY(to) <= centerY(from) + 1) return null;
      return Math.max(0, to.top - from.bottom);
    case 'up':
      if (strict ? to.bottom > from.top + OVERLAP : centerY(to) >= centerY(from) - 1) return null;
      return Math.max(0, from.top - to.bottom);
  }
}

/** How far `to` is off to the side of `from`: the gap between them, and between their centers. */
function aside(from: Rect, to: Rect, dir: Dir): [gap: number, offCenter: number] {
  if (dir === 'left' || dir === 'right') {
    return [Math.max(0, to.top - from.bottom, from.top - to.bottom), Math.abs(centerY(to) - centerY(from))];
  }
  return [Math.max(0, to.left - from.right, from.left - to.right), Math.abs(centerX(to) - centerX(from))];
}

/**
 * Which of `targets` to move to from `from`, pushing `dir`: its index, or -1 if nothing is that
 * way. Things wholly past `from` come first; only if there are none do things that are mostly past
 * it count. Of those, the nearest wins, where being off to the side costs extra. Ties go to the
 * first in the list (page order).
 */
export function pickNext(from: Rect, dir: Dir, targets: readonly Rect[]): number {
  for (const strict of [true, false]) {
    let best = -1;
    let bestScore = Infinity;
    targets.forEach((to, i) => {
      const along = ahead(from, to, dir, strict);
      if (along === null) return;
      const [gap, offCenter] = aside(from, to, dir);
      const score = along + gap * SIDE_COST + offCenter * CENTER_COST;
      if (score < bestScore) {
        best = i;
        bestScore = score;
      }
    });
    if (best >= 0) return best;
  }
  return -1;
}

/** The index of the shelf `step` rows on from `current` (-1 for none yet), or -1 past either end. */
export function shelfStep(current: number, count: number, step: 1 | -1): number {
  if (count === 0) return -1;
  if (current < 0) return step > 0 ? 0 : count - 1;
  const next = current + step;
  return next >= 0 && next < count ? next : -1;
}
