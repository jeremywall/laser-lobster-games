/**
 * Game controllers. Based on Snack Bombers'.
 *
 * - Left stick (or the d-pad) steers and points the nose up or down. While you're picking, left and right choose a fold, and up and down a paper.
 * - A (Cross) throws what you're holding.
 * - Y (Triangle on a PlayStation pad) turns the easy setting on or off, and X (Square) flips up and down.
 *
 * Buttons are numbered by the browser's "standard" layout, which Xbox and PlayStation pads share.
 * Everything here works on plain numbers, so the tests can run it without a browser.
 */

/** Stick travel ignored around the middle, so a worn stick doesn't drift. */
export const DEADZONE = 0.15;
/** How far the stick has to go to choose the next fold, and how far back before it can again. */
export const CHOOSE = 0.6;
export const CHOOSE_AGAIN = 0.3;

export const BUTTON = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, up: 12, down: 13, left: 14, right: 15 } as const;

/** The parts of the browser's Gamepad we read. */
export interface PadLike {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

export interface PadState {
  /** -1 (left) to 1 (right). */
  steer: number;
  /** -1 (pushed down) to 1 (pushed up), before any flipping. */
  up: number;
  throw: boolean;
  easy: boolean;
  flip: boolean;
  /** Whether anything at all is being touched. */
  active: boolean;
}

/** A stick or a thumb, with the dead middle cut out, and the rest stretched back to fill 0 to 1. */
export function shape(x: number, y: number, dead = DEADZONE): { x: number; y: number } {
  const size = Math.hypot(x, y);
  if (size <= dead) return { x: 0, y: 0 };
  const scale = Math.min(1, (size - dead) / (1 - dead)) / size;
  return { x: x * scale, y: y * scale };
}

/** Reads every connected pad as one, so whichever is picked up just works. */
export function readPads(pads: readonly (PadLike | null)[]): PadState {
  let stick = { x: 0, y: 0 };
  const down = new Set<number>();
  for (const pad of pads) {
    if (!pad) continue;
    const one = shape(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
    if (Math.hypot(one.x, one.y) > Math.hypot(stick.x, stick.y)) stick = one;
    pad.buttons.forEach((b, i) => { if (b.pressed) down.add(i); });
  }
  const across = (down.has(BUTTON.right) ? 1 : 0) - (down.has(BUTTON.left) ? 1 : 0);
  const along = (down.has(BUTTON.up) ? 1 : 0) - (down.has(BUTTON.down) ? 1 : 0);
  // Pushing a stick away from you is -1.
  const [steer, up] = across !== 0 || along !== 0 ? [across, along] : [stick.x, -stick.y || 0];
  return { steer, up, throw: down.has(BUTTON.a), easy: down.has(BUTTON.y), flip: down.has(BUTTON.x), active: down.size > 0 || steer !== 0 || up !== 0 };
}
