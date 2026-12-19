/**
 * Game controllers.
 *
 * - The left stick aims: pushed left or right, the aim line turns, faster the further it's pushed.
 * - ✕ (A) or R2 (RT), held, fills the swinging power meter; let go to putt.
 * - The right stick looks around the hole.
 * - △ (Y) shows the whole hole from above, and back.
 * - Share (Create, or Back/View on an Xbox pad) steps the Quality setting: Auto, Low, Medium, High.
 *
 * Buttons are numbered by the browser's "standard" layout, which Xbox pads share.
 * Everything here works on plain numbers, so the tests can run it without a browser.
 */

/** Stick travel ignored around the middle, so a worn stick doesn't drift. */
export const DEADZONE = 0.15;
/** How far a trigger must go down to count. */
export const TRIGGER = 0.3;
/** The aim turns this fast with the stick pushed all the way, in radians a second. */
export const PAD_TURN = 1.8;

export const BUTTON = {
  cross: 0, circle: 1, square: 2, triangle: 3,
  l1: 4, r1: 5, l2: 6, r2: 7,
  share: 8, options: 9, l3: 10, r3: 11,
  up: 12, down: 13, left: 14, right: 15,
} as const;

export type PadPress = 'view' | 'quality';

/** What a button press does. The putt (held) isn't here. */
export const PAD_PRESSES: [number, PadPress][] = [
  [BUTTON.triangle, 'view'],
  [BUTTON.share, 'quality'],
];

/** The parts of the browser's Gamepad we read. */
export interface PadLike {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

export interface PadState {
  /** How hard the left stick turns the aim, -1 (left) to 1 (right), curved so small pushes aim finely. */
  turn: number;
  /** The right stick: [right, down], -1 to 1. */
  look: [number, number];
  /** Holding the putt: ✕ or R2. */
  swing: boolean;
  down: Set<number>;
}

/** A stick, with the dead middle cut out and the rest stretched back to fill 0 to 1. */
export function shapeStick(x: number, y: number, curve = 1): [number, number] {
  const length = Math.hypot(x, y);
  if (length <= DEADZONE) return [0, 0];
  const strength = Math.min(1, (length - DEADZONE) / (1 - DEADZONE)) ** curve;
  return [(x / length) * strength, (y / length) * strength];
}

function isDown(b: { pressed: boolean; value: number } | undefined, analog: boolean): boolean {
  if (!b) return false;
  return analog ? b.value > TRIGGER || (b.pressed && b.value === 0) : b.pressed;
}

/** Reads every connected pad as one, so whichever is picked up just works. */
export function readPads(pads: readonly (PadLike | null)[]): PadState {
  let lx = 0, rx = 0, ry = 0;
  const bigger = (a: number, b: number) => (Math.abs(b) > Math.abs(a) ? b : a);
  const down = new Set<number>();
  for (const pad of pads) {
    if (!pad) continue;
    lx = bigger(lx, pad.axes[0] ?? 0);
    rx = bigger(rx, pad.axes[2] ?? 0);
    ry = bigger(ry, pad.axes[3] ?? 0);
    pad.buttons.forEach((b, i) => {
      if (isDown(b, i === BUTTON.l2 || i === BUTTON.r2)) down.add(i);
    });
  }
  // Only sideways turns the aim: the stick's up and down are ignored, so a sloppy push still aims true.
  const [turn] = shapeStick(lx, 0, 2);
  return {
    turn,
    look: shapeStick(rx, ry),
    swing: down.has(BUTTON.cross) || down.has(BUTTON.r2),
    down,
  };
}

/** The presses for buttons that went down since last time. */
export function newPresses(before: ReadonlySet<number>, now: ReadonlySet<number>): PadPress[] {
  return PAD_PRESSES.filter(([button]) => now.has(button) && !before.has(button)).map(([, press]) => press);
}

/** Whether a pad is being touched at all. */
export function isActive(state: PadState): boolean {
  return state.down.size > 0 || state.turn !== 0 || state.look.some((v) => v !== 0);
}
