/**
 * Game controllers, read by the browser's "standard" layout, which Xbox and PlayStation pads share.
 *
 * On foot: left stick (or the d-pad) moves, right stick looks, RT or RB fires, LT or LB scopes,
 * A (Cross) jumps, clicking the left stick sprints, X (Square) swaps weapons, Y (Triangle) gets in
 * or out of the car, and Back (View, Share) switches between first and third person.
 * In the car: left stick steers, RT or A is gas, LT brakes and then reverses, B (Circle) is the
 * handbrake, the right stick looks round, and Y gets out.
 *
 * Everything here works on plain numbers, so the tests can run it without a browser.
 */

/** Stick travel ignored around the middle, so a worn stick doesn't drift. */
export const DEADZONE = 0.18;
/** Trigger travel ignored at the top, so a resting trigger doesn't creep. */
export const TRIGGER = 0.1;

export const BUTTON = {
  a: 0, b: 1, x: 2, y: 3,
  lb: 4, rb: 5, lt: 6, rt: 7,
  back: 8, start: 9, ls: 10, rs: 11,
  up: 12, down: 13, left: 14, right: 15,
} as const;

/** Names for the readout, by button number. */
export const BUTTON_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'LS', 'RS', '↑', '↓', '←', '→', 'Home'];

/** The parts of the browser's Gamepad we read. */
export interface PadLike {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

export interface PadState {
  /** Left stick, with the dead middle cut out. Up is negative y, as on screen. */
  move: [number, number];
  /** Right stick, the same way. */
  aim: [number, number];
  /** Right and left triggers, 0 to 1. */
  rt: number;
  lt: number;
  /** Which buttons are down, by number. */
  down: Set<number>;
}

/**
 * A stick with the dead middle cut out and the rest stretched back to fill 0 to 1. Measured
 * round the middle rather than per axis, so diagonals aren't snapped to the edges.
 */
export function shapeStick(x: number, y: number): [number, number] {
  const size = Math.hypot(x, y);
  if (size <= DEADZONE) return [0, 0];
  const scaled = Math.min(1, (size - DEADZONE) / (1 - DEADZONE));
  return [(x / size) * scaled, (y / size) * scaled];
}

/** How far a trigger is squeezed, 0 to 1. Some browsers only report `pressed`. */
export function squeeze(b: { pressed: boolean; value: number } | undefined): number {
  if (!b) return 0;
  if (b.value === 0) return b.pressed ? 1 : 0;
  return b.value <= TRIGGER ? 0 : Math.min(1, (b.value - TRIGGER) / (1 - TRIGGER));
}

const bigger = (a: [number, number], b: [number, number]) => (Math.hypot(...b) > Math.hypot(...a) ? b : a);

/** Reads every connected pad as one, so whichever is picked up just works. */
export function readPads(pads: readonly (PadLike | null)[]): PadState {
  const state: PadState = { move: [0, 0], aim: [0, 0], rt: 0, lt: 0, down: new Set() };
  for (const pad of pads) {
    if (!pad) continue;
    const [lx = 0, ly = 0, rx = 0, ry = 0] = pad.axes;
    state.move = bigger(state.move, shapeStick(lx, ly));
    state.aim = bigger(state.aim, shapeStick(rx, ry));
    pad.buttons.forEach((b, i) => {
      if (b.pressed) state.down.add(i);
    });
    state.rt = Math.max(state.rt, squeeze(pad.buttons[BUTTON.rt]));
    state.lt = Math.max(state.lt, squeeze(pad.buttons[BUTTON.lt]));
  }
  // The d-pad moves too, when the stick is still.
  const dx = (state.down.has(BUTTON.right) ? 1 : 0) - (state.down.has(BUTTON.left) ? 1 : 0);
  const dy = (state.down.has(BUTTON.down) ? 1 : 0) - (state.down.has(BUTTON.up) ? 1 : 0);
  if (state.move[0] === 0 && state.move[1] === 0 && (dx || dy)) {
    const size = Math.hypot(dx, dy);
    state.move = [dx / size, dy / size];
  }
  return state;
}

/** Whether button `b` went down since last frame. */
export const pressed = (before: ReadonlySet<number>, now: ReadonlySet<number>, b: number) => now.has(b) && !before.has(b);

/** Whether a pad is being touched at all. */
export function isActive(state: PadState): boolean {
  return state.down.size > 0 || state.rt > 0 || state.lt > 0 || state.move.some((v) => v !== 0) || state.aim.some((v) => v !== 0);
}

/** How fast a full push of the right stick turns you, radians per second, and the curve it follows. */
export const STICK_LOOK = { yaw: 3.2, pitch: 2.2, curve: 2 };

/**
 * How far the right stick turns you this frame: right (+) and up (+). Small pushes turn slowly
 * for fine aim, and `zoom` (under 1 while scoped) slows it to match the narrower view.
 */
export function stickLook(aim: readonly [number, number], dt: number, zoom = 1): [number, number] {
  const size = Math.hypot(aim[0], aim[1]);
  if (size === 0) return [0, 0];
  const k = Math.pow(Math.min(1, size), STICK_LOOK.curve) / size;
  return [aim[0] * k * STICK_LOOK.yaw * dt * zoom, -aim[1] * k * STICK_LOOK.pitch * dt * zoom];
}
