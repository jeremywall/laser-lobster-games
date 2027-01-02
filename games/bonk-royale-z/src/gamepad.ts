/**
 * Game controllers, laid out like a console battle royale on a PlayStation pad.
 *
 * - Left stick moves, right stick aims.
 * - R2 fires. L2 aims: the gun comes up, you walk slower and shoot steadier, and the sniper zooms.
 * - Cross jumps. Square reloads, with limited ammo (see ammo.ts), but next to something you can use, holding it uses
 *   that instead (see use.ts). Triangle switches 1st and 3rd person.
 * - Share (Create, or Back/View on an Xbox pad) steps the Quality setting: Auto, Low, Medium, High.
 * - Options (Menu on an Xbox pad) switches to Auto while "Try Auto quality" shows, and does nothing otherwise (see tip.ts).
 * - L1 and R1 (or the d-pad's left and right) swap weapons.
 * - Clicking the left stick (L3) sprints, until you stop moving, fire, aim or the bar runs out (see sprint.ts).
 * - Clicking the right stick (R3), or pressing ○, while sprinting slides. Let go and it carries on; press again to
 *   cancel it and sprint on (see slide.ts).
 * - D-pad up opens the dance wheel; with it open, d-pad up, right, down and left pick dances 1 to 4.
 * - D-pad down turns you into the disguise you carry, while the wheel is shut (see disguise.ts).
 * - Driving a vehicle (see vehicles.ts): the left stick steers and goes, R2 is the gas, L2 brakes and then reverses, ✕ honks, the
 *   right stick looks about, and holding □ gets out.
 * - As a ghost: ✕ held floats up and ○ held floats down, □ drops a gift (they slime players by flying into them). Ghosts
 *   don't watch anyone (see ghost.ts).
 *
 * Buttons are numbered by the browser's "standard" layout, which Xbox pads share: Cross is A,
 * Square is X, Triangle is Y, L1/R1 are LB/RB and L2/R2 are LT/RT.
 *
 * Everything here works on plain numbers, so the tests can run it without a browser.
 */
import type { Press } from './controls.ts';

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

/** Buttons that crouch, which slides while sprinting: R3 (click the right stick), like Fortnite on a PS4 pad, and ○. */
export const CROUCH_BUTTONS: readonly number[] = [BUTTON.r3, BUTTON.circle];

/** What a button press does. Held buttons (the triggers) aren't here. */
export const PAD_PRESSES: [number, Press][] = [
  [BUTTON.cross, 'jump'],
  [BUTTON.square, 'reload'],
  [BUTTON.triangle, 'view'],
  [BUTTON.share, 'quality'],
  [BUTTON.options, 'auto'],
  [BUTTON.l3, 'sprint'],
  [BUTTON.l1, 'prev'],
  [BUTTON.r1, 'next'],
  [BUTTON.left, 'prev'],
  [BUTTON.right, 'next'],
  [BUTTON.up, 'up'],
  [BUTTON.down, 'down'],
];

/** The parts of the browser's Gamepad we read. */
export interface PadLike {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

export interface PadState {
  /** [right, forward], -1 to 1, never longer than 1. */
  move: [number, number];
  /** [right, down], -1 to 1, curved so small pushes aim finely. */
  look: [number, number];
  firing: boolean;
  zooming: boolean;
  /** Holding the gun up to aim (L2), which slows walking and steadies shots. */
  aiming: boolean;
  /** Which buttons are down, by number. */
  down: Set<number>;
}

/**
 * A stick, with the dead middle cut out and the rest stretched back to fill 0 to 1.
 * `curve` above 1 makes small pushes smaller, for fine aim.
 */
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
  let lx = 0, ly = 0, rx = 0, ry = 0;
  const bigger = (a: number, b: number) => (Math.abs(b) > Math.abs(a) ? b : a);
  const down = new Set<number>();
  for (const pad of pads) {
    if (!pad) continue;
    lx = bigger(lx, pad.axes[0] ?? 0);
    ly = bigger(ly, pad.axes[1] ?? 0);
    rx = bigger(rx, pad.axes[2] ?? 0);
    ry = bigger(ry, pad.axes[3] ?? 0);
    pad.buttons.forEach((b, i) => {
      if (isDown(b, i === BUTTON.l2 || i === BUTTON.r2)) down.add(i);
    });
  }
  const [mx, my] = shapeStick(lx, ly);
  return {
    // Sticks read down as positive; forward is up.
    move: [mx, my === 0 ? 0 : -my],
    look: shapeStick(rx, ry, 2),
    firing: down.has(BUTTON.r2),
    zooming: down.has(BUTTON.l2),
    aiming: down.has(BUTTON.l2),
    down,
  };
}

/** The presses for buttons that went down since last time. */
export function newPresses(before: ReadonlySet<number>, now: ReadonlySet<number>): Press[] {
  return PAD_PRESSES.filter(([button]) => now.has(button) && !before.has(button)).map(([, press]) => press);
}

/** Whether a pad is being touched at all. */
export function isActive(state: PadState): boolean {
  return state.down.size > 0 || state.move.some((v) => v !== 0) || state.look.some((v) => v !== 0);
}
