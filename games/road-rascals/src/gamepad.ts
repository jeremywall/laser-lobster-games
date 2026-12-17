/**
 * Game controllers, laid out like a console kart racer.
 *
 * - Left stick (or the d-pad's left and right) steers.
 * - A (Cross on a PlayStation pad) is gas, B (Circle) brakes and then reverses.
 * - The right trigger is gas too, and the left trigger brakes, both by how far they're squeezed.
 * - L1 / LB (or X / Square) uses your item.
 *
 * Buttons are numbered by the browser's "standard" layout, which Xbox and PlayStation pads share.
 * Everything here works on plain numbers, so the tests can run it without a browser.
 */

/** Stick travel ignored around the middle, so a worn stick doesn't drift. */
export const DEADZONE = 0.15;
/** Trigger travel ignored at the top, so a resting trigger doesn't creep. */
export const TRIGGER = 0.1;

export const BUTTON = {
  a: 0, b: 1, x: 2, y: 3,
  lb: 4, rb: 5, lt: 6, rt: 7,
  up: 12, down: 13, left: 14, right: 15,
} as const;

/** Buttons that use your item when they go down. */
export const ITEM_BUTTONS: readonly number[] = [BUTTON.lb, BUTTON.x];

/** The parts of the browser's Gamepad we read. */
export interface PadLike {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

export interface PadState {
  /** Steering, -1 (left) to 1 (right). */
  steer: number;
  /** -1 (brake, then reverse) to 1 (full gas). */
  gas: number;
  /** Which buttons are down, by number. */
  down: Set<number>;
}

/** A stick's side-to-side, with the dead middle cut out and the rest stretched back to fill 0 to 1. */
export function shapeAxis(x: number): number {
  const size = Math.abs(x);
  if (size <= DEADZONE) return 0;
  return Math.sign(x) * Math.min(1, (size - DEADZONE) / (1 - DEADZONE));
}

/** How far a trigger is squeezed, 0 to 1. Some browsers only report `pressed`. */
function squeeze(b: { pressed: boolean; value: number } | undefined): number {
  if (!b) return 0;
  if (b.value === 0) return b.pressed ? 1 : 0;
  return b.value <= TRIGGER ? 0 : Math.min(1, (b.value - TRIGGER) / (1 - TRIGGER));
}

/** Reads every connected pad as one, so whichever is picked up just works. */
export function readPads(pads: readonly (PadLike | null)[]): PadState {
  let stick = 0;
  let accel = 0;
  let brake = 0;
  const down = new Set<number>();
  for (const pad of pads) {
    if (!pad) continue;
    const x = pad.axes[0] ?? 0;
    if (Math.abs(x) > Math.abs(stick)) stick = x;
    pad.buttons.forEach((b, i) => {
      if (b.pressed) down.add(i);
    });
    accel = Math.max(accel, squeeze(pad.buttons[BUTTON.rt]));
    brake = Math.max(brake, squeeze(pad.buttons[BUTTON.lt]));
  }
  if (down.has(BUTTON.a)) accel = 1;
  if (down.has(BUTTON.b)) brake = 1;
  const dpad = (down.has(BUTTON.right) ? 1 : 0) - (down.has(BUTTON.left) ? 1 : 0);
  return { steer: dpad !== 0 ? dpad : shapeAxis(stick), gas: accel - brake, down };
}

/** Whether a button that uses your item went down since last time. */
export function pressedItem(before: ReadonlySet<number>, now: ReadonlySet<number>): boolean {
  return ITEM_BUTTONS.some((b) => now.has(b) && !before.has(b));
}

/** Whether a pad is being touched at all. */
export function isActive(state: PadState): boolean {
  return state.down.size > 0 || state.steer !== 0 || state.gas !== 0;
}
