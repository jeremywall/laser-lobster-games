/**
 * Game controllers. Copied from Grandma’s Purse, with a grab you hold instead of a shove.
 *
 * - Left stick moves; how far you push sets the speed. Ghosts float in any direction.
 * - The d-pad moves too, at full speed in eight directions.
 * - ✕ hops, and climbs back in.
 * - R2 or R1 grabs while held, or nudges as a ghost.
 * - □ does your trick, or chills as a ghost.
 *
 * Buttons are numbered by the browser's "standard" layout, which Xbox pads share: Cross is A,
 * Square is X, R2 is RT and R1 is RB.
 *
 * Everything here works on plain numbers, so the tests can run it without a browser.
 */

/** Stick travel ignored around the middle, so a worn stick doesn't drift. */
export const DEADZONE = 0.15;
/** How far a trigger must go down to count. */
export const TRIGGER = 0.3;

export const BUTTON = {
  cross: 0, circle: 1, square: 2, triangle: 3,
  l1: 4, r1: 5, l2: 6, r2: 7,
  share: 8, options: 9, l3: 10, r3: 11,
  up: 12, down: 13, left: 14, right: 15,
} as const;

/** The buttons that hop, grab or nudge, and do your trick or chill. */
export const HOP_BUTTONS: readonly number[] = [BUTTON.cross];
export const GRAB_BUTTONS: readonly number[] = [BUTTON.r2, BUTTON.r1];
export const TRICK_BUTTONS: readonly number[] = [BUTTON.square];

/** The parts of the browser's Gamepad we read. */
export interface PadLike {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

export interface PadState {
  /** [right, down the screen], -1 to 1, never longer than 1. */
  move: [number, number];
  /** Which buttons are down, by number. */
  down: Set<number>;
}

/** A stick, with the dead middle cut out and the rest stretched back to fill 0 to 1. */
export function shapeStick(x: number, y: number): [number, number] {
  const length = Math.hypot(x, y);
  if (length <= DEADZONE) return [0, 0];
  const strength = Math.min(1, (length - DEADZONE) / (1 - DEADZONE));
  return [(x / length) * strength, (y / length) * strength];
}

/** Shortens a push to length 1 if it's longer. */
export function cap([x, y]: [number, number]): [number, number] {
  const length = Math.hypot(x, y);
  return length > 1 ? [x / length, y / length] : [x, y];
}

function isDown(b: { pressed: boolean; value: number } | undefined, analog: boolean): boolean {
  if (!b) return false;
  return analog ? b.value > TRIGGER || (b.pressed && b.value === 0) : b.pressed;
}

/** Reads every connected pad as one: their pushes add up, capped at length 1, and any of them can press. */
export function readPads(pads: readonly (PadLike | null | undefined)[]): PadState {
  let mx = 0, my = 0;
  const down = new Set<number>();
  for (const pad of pads) {
    if (!pad) continue;
    pad.buttons.forEach((b, i) => {
      if (isDown(b, i === BUTTON.l2 || i === BUTTON.r2)) down.add(i);
    });
    const [sx, sy] = shapeStick(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
    // Sticks read down as positive, the same as the screen.
    mx += sx;
    my += sy;
    // The d-pad is full speed, in eight directions.
    const dx = (pad.buttons[BUTTON.right]?.pressed ? 1 : 0) - (pad.buttons[BUTTON.left]?.pressed ? 1 : 0);
    const dy = (pad.buttons[BUTTON.down]?.pressed ? 1 : 0) - (pad.buttons[BUTTON.up]?.pressed ? 1 : 0);
    const d = Math.hypot(dx, dy) || 1;
    mx += dx / d;
    my += dy / d;
  }
  return { move: cap([mx + 0, my + 0]), down };
}

/** Whether one of these buttons went down since last time. Holding it doesn't count again. */
export function newPress(buttons: readonly number[], before: ReadonlySet<number>, now: ReadonlySet<number>): boolean {
  return buttons.some((button) => now.has(button) && !before.has(button));
}

/** Whether a pad is being touched at all. */
export function isActive(state: PadState): boolean {
  return state.down.size > 0 || state.move.some((v) => v !== 0);
}

/** Whether any of these buttons is held. */
export function isHeld(buttons: readonly number[], down: ReadonlySet<number>): boolean {
  return buttons.some((button) => down.has(button));
}
