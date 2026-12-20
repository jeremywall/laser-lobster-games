/**
 * Game controllers (PlayStation, Xbox, Switch Pro), for walking round the kitchen.
 *
 * - Left stick: walks the way you push it, with speed following how far you push. Up is up the screen.
 * - D-pad: walks in eight directions at full speed, like the arrow keys.
 * - ✕ / A or R1 / RB: pick up or put down, once per press.
 * - □ / X or R2 / RT: use (chop, wash, spray) while held.
 *
 * Buttons are numbered by the browser's "standard" layout, which Xbox pads share.
 * Everything here works on plain numbers, so the tests can run it without a browser.
 */

/** Stick travel ignored around the middle, so a worn stick doesn't drift. */
export const DEADZONE = 0.15;

export const BUTTON = { cross: 0, circle: 1, square: 2, triangle: 3, r1: 5, r2: 7, up: 12, down: 13, left: 14, right: 15 } as const;

/** Buttons that pick up and put down. */
export const GRAB_BUTTONS: readonly number[] = [BUTTON.cross, BUTTON.r1];
/** Buttons that use a station while held. */
export const USE_BUTTONS: readonly number[] = [BUTTON.square, BUTTON.r2];

/** The parts of the browser's Gamepad we read. */
export interface PadLike {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

export interface PadState {
  /** [right, down], each -1 to 1, never longer than 1. */
  dir: [number, number];
  /** Which buttons are down, by number. */
  down: Set<number>;
}

export const AT_REST: PadState = { dir: [0, 0], down: new Set() };

/** A direction no longer than 1. */
export function cap(x: number, y: number): [number, number] {
  const length = Math.hypot(x, y);
  return length > 1 ? [x / length, y / length] : [x, y];
}

/** A stick, with the dead middle cut out and the rest stretched back to fill 0 to 1. */
export function shapeStick(x: number, y: number): [number, number] {
  const length = Math.hypot(x, y);
  if (length <= DEADZONE) return [0, 0];
  const strength = Math.min(1, (length - DEADZONE) / (1 - DEADZONE));
  return [(x / length) * strength, (y / length) * strength];
}

/** Reads every connected pad as one: their pushes add up, capped at 1, and any pad's buttons count. */
export function readPads(pads: readonly (PadLike | null | undefined)[]): PadState {
  let x = 0, y = 0;
  const down = new Set<number>();
  for (const pad of pads) {
    if (!pad) continue;
    pad.buttons.forEach((b, i) => { if (b?.pressed) down.add(i); });
    const [sx, sy] = shapeStick(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
    let dx = (pad.buttons[BUTTON.right]?.pressed ? 1 : 0) - (pad.buttons[BUTTON.left]?.pressed ? 1 : 0);
    let dy = (pad.buttons[BUTTON.down]?.pressed ? 1 : 0) - (pad.buttons[BUTTON.up]?.pressed ? 1 : 0);
    // Diagonals come out the same length as straight, as the keys do.
    const length = Math.hypot(dx, dy) || 1;
    dx /= length;
    dy /= length;
    [x, y] = [x + sx + dx, y + sy + dy];
  }
  return { dir: cap(x, y), down };
}

/** Whether a grab button went down since last time. */
export function grabPressed(before: ReadonlySet<number>, now: ReadonlySet<number>): boolean {
  return GRAB_BUTTONS.some((b) => now.has(b) && !before.has(b));
}

/** Whether a use button is held. */
export function useHeld(down: ReadonlySet<number>): boolean {
  return USE_BUTTONS.some((b) => down.has(b));
}

/** Whether a pad is being touched at all. */
export function isActive(state: PadState): boolean {
  return state.down.size > 0 || state.dir[0] !== 0 || state.dir[1] !== 0;
}
