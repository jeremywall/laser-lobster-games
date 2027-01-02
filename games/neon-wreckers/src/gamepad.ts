/**
 * Game controllers. Everything here works on plain numbers, so the tests can run it without a
 * browser. Buttons are numbered by the browser's "standard" layout, which Xbox and PlayStation
 * pads share.
 *
 * - Left stick (or the d-pad's left and right) steers.
 * - R2 / RT is gas and L2 / LT brakes, by how far they're squeezed. So are ✕ / A and ○ / B, all the way.
 * - R1 / RB is turbo, □ / X drifts, and L1 / LB uses your weapon.
 * - Clicking the right stick (R3) changes the music's volume, and Share (Create, or Back/View on an Xbox pad) the graphics quality.
 */
import { HELD } from './shared.ts';

/** Stick travel ignored around the middle, so a worn stick doesn't drift. */
export const DEADZONE = 0.15;
/** Trigger travel ignored at the top, so a resting trigger doesn't creep. */
export const TRIGGER = 0.1;

export const BUTTON = { a: 0, b: 1, x: 2, lb: 4, rb: 5, lt: 6, rt: 7, share: 8, r3: 11, left: 14, right: 15 } as const;

/** The parts of the browser's Gamepad we read. */
export interface PadLike {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

export interface PadState {
  /** -1 (left) to 1 (right). */
  steer: number;
  /** -1 (brake, then reverse) to 1 (full gas). */
  gas: number;
  /** `HELD` buttons added together. */
  held: number;
  /** Whether the music's button is down. */
  music: boolean;
  /** Whether the graphics quality's button is down. */
  quality: boolean;
  /** Whether anything at all is being touched. */
  active: boolean;
}

/** A stick's side-to-side, with the dead middle cut out and the rest stretched back to fill 0 to 1. */
export function shapeAxis(x: number): number {
  const size = Math.abs(x);
  return size <= DEADZONE ? 0 : Math.sign(x) * Math.min(1, (size - DEADZONE) / (1 - DEADZONE));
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
  let gas = 0;
  let brake = 0;
  const down = new Set<number>();
  for (const pad of pads) {
    if (!pad) continue;
    const x = pad.axes[0] ?? 0;
    if (Math.abs(x) > Math.abs(stick)) stick = x;
    pad.buttons.forEach((b, i) => { if (b.pressed) down.add(i); });
    gas = Math.max(gas, squeeze(pad.buttons[BUTTON.rt]));
    brake = Math.max(brake, squeeze(pad.buttons[BUTTON.lt]));
  }
  if (down.has(BUTTON.a)) gas = 1;
  if (down.has(BUTTON.b)) brake = 1;
  const dpad = (down.has(BUTTON.right) ? 1 : 0) - (down.has(BUTTON.left) ? 1 : 0);
  const steer = dpad !== 0 ? dpad : shapeAxis(stick);
  const held = (down.has(BUTTON.rb) ? HELD.turbo : 0) + (down.has(BUTTON.x) ? HELD.drift : 0) + (down.has(BUTTON.lb) ? HELD.fire : 0);
  return { steer, gas: gas - brake, held, music: down.has(BUTTON.r3), quality: down.has(BUTTON.share), active: down.size > 0 || steer !== 0 || gas !== 0 || brake !== 0 };
}
