/**
 * Game controllers. Copied from Shadow Tag, but the d-pad strikes poses instead of moving.
 *
 * - Left stick moves; how far you push sets the speed.
 * - The d-pad does four poses, and ✕ jumps for as long as it's held.
 * - □ grabs or puts down, and held at the trough it eats.
 * - R2 or R1 shoves.
 *
 * Buttons are numbered by the browser's "standard" layout, which Xbox pads share: Cross is A,
 * Square is X, R1 is RB and R2 is RT.
 *
 * Everything here works on plain numbers, so the tests can run it without a browser.
 */
import type { Pose } from './signs.ts';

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

export const SHOVE_BUTTONS: readonly number[] = [BUTTON.r2, BUTTON.r1];
export const GRAB_BUTTONS: readonly number[] = [BUTTON.square];
/** Which button does each pose. */
export const POSE_BUTTONS: Record<Pose, number> = {
  sit: BUTTON.left, jump: BUTTON.cross, dance: BUTTON.right, wave: BUTTON.up, lie: BUTTON.down,
};

/** The parts of the browser's Gamepad we read. */
export interface PadLike {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

export interface PadState {
  /** [right, up the screen], -1 to 1, never longer than 1. */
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
    // Sticks read down as positive; ours go up.
    mx += sx;
    my -= sy;
  }
  return { move: cap([mx + 0, my + 0]), down };
}

/** Whether any of these buttons went down since last time. Holding one doesn't count again. */
export function newPress(buttons: readonly number[], before: ReadonlySet<number>, now: ReadonlySet<number>): boolean {
  return buttons.some((button) => now.has(button) && !before.has(button));
}

/** Whether a pad is being touched at all. */
export function isActive(state: PadState): boolean {
  return state.down.size > 0 || state.move.some((v) => v !== 0);
}
