/**
 * Game controllers (PlayStation, Xbox, Switch Pro), by the browser's "standard" layout.
 *
 * - Left stick (or the d-pad) moves.
 * - L2 (LT) sprints while squeezed; clicking L3 sprints until you stop moving.
 * - ✕ (A): shoot (hold, let go at the meter's top) with the ball, jump and block without.
 * - R2 (RT): shoot too, with the ball.
 * - ○ (B) or R1 (RB): pass with the ball, steal without.
 * - □ (X): spin move, with the ball.
 * - L1 (LB): on defense, switch to the teammate nearest the ball.
 * - Right stick: nudges the camera.
 *
 * Everything here works on plain numbers, so the tests can run it without a browser.
 */

/** Stick travel ignored around the middle, so a worn stick doesn't drift. */
export const DEADZONE = 0.18;
/** A trigger squeezed past this counts as pressed. */
export const TRIGGER = 0.3;

export const BUTTON = {
  cross: 0, circle: 1, square: 2, triangle: 3,
  l1: 4, r1: 5, l2: 6, r2: 7, l3: 10, r3: 11,
  up: 12, down: 13, left: 14, right: 15,
} as const;

export interface PadLike {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

export interface PadState {
  /** Where to go on screen: x right, y up (away from the camera), each -1 to 1. */
  move: [number, number];
  /** The right stick, for the camera: x right, y up. */
  look: [number, number];
  /** Which buttons are down, by number. Triggers count once squeezed past TRIGGER. */
  down: Set<number>;
}

export const AT_REST: PadState = { move: [0, 0], look: [0, 0], down: new Set() };

/** A stick's push, with the dead middle cut out and the rest stretched back to fill 0 to 1. */
export function shapeStick(x: number, y: number): [number, number] {
  const size = Math.hypot(x, y);
  if (size <= DEADZONE) return [0, 0];
  const scaled = Math.min(1, (size - DEADZONE) / (1 - DEADZONE));
  return [(x / size) * scaled, (y / size) * scaled];
}

/** Reads every connected pad as one, so whichever is picked up just works. */
export function readPads(pads: readonly (PadLike | null)[]): PadState {
  let move: [number, number] = [0, 0];
  let look: [number, number] = [0, 0];
  const down = new Set<number>();
  for (const pad of pads) {
    if (!pad) continue;
    // Stick up is negative in the browser; up the screen is positive here.
    const m = shapeStick(pad.axes[0] ?? 0, -(pad.axes[1] ?? 0));
    if (Math.hypot(...m) > Math.hypot(...move)) move = m;
    const l = shapeStick(pad.axes[2] ?? 0, -(pad.axes[3] ?? 0));
    if (Math.hypot(...l) > Math.hypot(...look)) look = l;
    pad.buttons.forEach((b, i) => {
      const trigger = i === BUTTON.l2 || i === BUTTON.r2;
      // Some browsers only say whether a trigger is pressed, not how far.
      if (trigger ? b.value > TRIGGER || (b.value === 0 && b.pressed) : b.pressed) down.add(i);
    });
  }
  const dx = (down.has(BUTTON.right) ? 1 : 0) - (down.has(BUTTON.left) ? 1 : 0);
  const dy = (down.has(BUTTON.up) ? 1 : 0) - (down.has(BUTTON.down) ? 1 : 0);
  if (dx !== 0 || dy !== 0) {
    const size = Math.hypot(dx, dy);
    move = [dx / size, dy / size];
  }
  return { move, look, down };
}

export type PadPress = 'primaryDown' | 'primaryUp' | 'shootDown' | 'shootUp' | 'secondary' | 'spin' | 'switch' | 'sprintClick';

/**
 * What was pressed or let go since last time. ✕ is `primary` (shoot or jump); R2 is `shoot`
 * (shoot only, so it does nothing without the ball).
 */
export function padPresses(before: ReadonlySet<number>, now: ReadonlySet<number>): PadPress[] {
  const went = (b: number) => now.has(b) && !before.has(b);
  const left = (b: number) => !now.has(b) && before.has(b);
  const out: PadPress[] = [];
  if (went(BUTTON.cross)) out.push('primaryDown');
  if (left(BUTTON.cross)) out.push('primaryUp');
  if (went(BUTTON.r2)) out.push('shootDown');
  if (left(BUTTON.r2)) out.push('shootUp');
  if (went(BUTTON.circle) || went(BUTTON.r1)) out.push('secondary');
  if (went(BUTTON.square)) out.push('spin');
  if (went(BUTTON.l1)) out.push('switch');
  if (went(BUTTON.l3)) out.push('sprintClick');
  return out;
}

/** Whether a pad is being touched at all. */
export function isActive(state: PadState): boolean {
  return state.down.size > 0 || state.move[0] !== 0 || state.move[1] !== 0 || state.look[0] !== 0 || state.look[1] !== 0;
}
