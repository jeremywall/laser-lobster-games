/**
 * Game controllers. Everything here works on plain numbers, so the tests can run it without a
 * browser. Buttons are numbered by the browser's "standard" layout, which Xbox and PlayStation
 * pads share.
 */
import { HELD } from './shared.ts';

/** Stick travel ignored around the middle, so a worn stick doesn't drift. */
export const DEADZONE = 0.15;
/** How far L2 goes before it brakes, and R2 before it shoots. */
const TRIGGER = 0.3;

const BUTTON = { a: 0, b: 1, x: 2, y: 3, r1: 5, lt: 6, rt: 7, view: 8 } as const;

/** The parts of the browser's Gamepad we read. */
export interface PadLike {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

export interface PadState {
  /** -1 (left) to 1 (right). */
  steer: number;
  /** -1 (pulled down) to 1 (pushed up), before any flipping. */
  up: number;
  /** `HELD` buttons added together. */
  held: number;
  shoot: boolean;
  /** Whether the button that turns up and down round is pressed. */
  flip: boolean;
  /** Whether anything at all is being touched. */
  active: boolean;
}

/** A stick with the dead middle cut out and the rest stretched back to fill 0 to 1. */
export function shapeStick(x: number, y: number, dead = DEADZONE): { x: number; y: number } {
  const size = Math.hypot(x, y);
  if (size <= dead) return { x: 0, y: 0 };
  const scale = Math.min(1, (size - dead) / (1 - dead)) / size;
  return { x: x * scale, y: y * scale };
}

/** Reads every connected pad as one, so whichever is picked up just works. */
export function readPads(pads: readonly (PadLike | null)[]): PadState {
  let stick = { x: 0, y: 0 };
  let brake = false;
  let shoot = false;
  // Some browsers only report `pressed`.
  const pulled = (b: PadLike['buttons'][number] | undefined) => !!b && (b.value > TRIGGER || (b.value === 0 && b.pressed));
  const down = new Set<number>();
  for (const pad of pads) {
    if (!pad) continue;
    const s = shapeStick(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
    if (Math.hypot(s.x, s.y) > Math.hypot(stick.x, stick.y)) stick = s;
    pad.buttons.forEach((b, i) => { if (b.pressed) down.add(i); });
    brake ||= pulled(pad.buttons[BUTTON.lt]);
    shoot ||= pulled(pad.buttons[BUTTON.rt]);
  }
  const held = (down.has(BUTTON.a) ? HELD.boost : 0) + (brake ? HELD.brake : 0) + (down.has(BUTTON.x) ? HELD.left : 0)
    + (down.has(BUTTON.b) ? HELD.right : 0) + (down.has(BUTTON.y) ? HELD.loop : 0) + (down.has(BUTTON.r1) ? HELD.launch : 0);
  return { steer: stick.x, up: -stick.y || 0, held, shoot, flip: down.has(BUTTON.view), active: down.size > 0 || held !== 0 || shoot || stick.x !== 0 || stick.y !== 0 };
}
