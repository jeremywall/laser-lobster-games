/**
 * Game controllers, laid out like Bonk Royale's so there's only one layout to learn.
 *
 * - Left stick moves, relative to the camera; how far you push sets the speed. On a motorcycle it steers.
 * - The d-pad moves too, at full speed in eight directions.
 * - Right stick looks around. Up looks up.
 * - ✕ jumps. R2 or R1 bonks (in Hide & Seek, tags, for seekers only). □ rides a motorcycle or hops off. △ switches 1st and 3rd person.
 *
 * Buttons are numbered by the browser's "standard" layout, which Xbox pads share: Cross is A,
 * Square is X, Triangle is Y, R1 is RB and R2 is RT.
 *
 * Bonk City and Bonk City Hide & Seek share this file: copy any change across.
 *
 * Everything here works on plain numbers, so the tests can run it without a browser.
 */
import type { Press } from './controls.ts';

/** Stick travel ignored around the middle, so a worn stick doesn't drift. */
export const DEADZONE = 0.15;
/** How far a trigger must go down to count. */
export const TRIGGER = 0.3;
/** Above 1, small pushes of the right stick look slowly and the edge speeds up. */
export const LOOK_CURVE = 1.5;
/** How fast the right stick turns the camera at full push, in radians a second. */
export const PAD_TURN = 3.2;
/** How fast the right stick tips the camera up and down at full push, in radians a second. */
export const PAD_TILT = 1.8;

export const BUTTON = {
  cross: 0, circle: 1, square: 2, triangle: 3,
  l1: 4, r1: 5, l2: 6, r2: 7,
  share: 8, options: 9, l3: 10, r3: 11,
  up: 12, down: 13, left: 14, right: 15,
} as const;

/** What a button press does. */
export const PAD_PRESSES: [number, Press][] = [
  [BUTTON.cross, 'jump'],
  [BUTTON.r2, 'bonk'],
  [BUTTON.r1, 'bonk'],
  [BUTTON.square, 'bike'],
  [BUTTON.triangle, 'view'],
];

/** The parts of the browser's Gamepad we read. */
export interface PadLike {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

export interface PadState {
  /** [right, forward], -1 to 1, never longer than 1. */
  move: [number, number];
  /** [right, down], -1 to 1, never longer than 1, curved so small pushes look slowly. */
  look: [number, number];
  /** Which buttons are down, by number. */
  down: Set<number>;
}

/**
 * A stick, with the dead middle cut out and the rest stretched back to fill 0 to 1.
 * `curve` above 1 makes small pushes smaller.
 */
export function shapeStick(x: number, y: number, curve = 1): [number, number] {
  const length = Math.hypot(x, y);
  if (length <= DEADZONE) return [0, 0];
  const strength = Math.min(1, (length - DEADZONE) / (1 - DEADZONE)) ** curve;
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
  let mx = 0, my = 0, lx = 0, ly = 0;
  const down = new Set<number>();
  for (const pad of pads) {
    if (!pad) continue;
    pad.buttons.forEach((b, i) => {
      if (isDown(b, i === BUTTON.l2 || i === BUTTON.r2)) down.add(i);
    });
    const [sx, sy] = shapeStick(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
    // Sticks read down as positive; forward is up.
    mx += sx;
    my -= sy;
    const [rx, ry] = shapeStick(pad.axes[2] ?? 0, pad.axes[3] ?? 0, LOOK_CURVE);
    lx += rx;
    ly += ry;
    // The d-pad is full speed, in eight directions.
    const dx = (pad.buttons[BUTTON.right]?.pressed ? 1 : 0) - (pad.buttons[BUTTON.left]?.pressed ? 1 : 0);
    const dy = (pad.buttons[BUTTON.up]?.pressed ? 1 : 0) - (pad.buttons[BUTTON.down]?.pressed ? 1 : 0);
    const d = Math.hypot(dx, dy) || 1;
    mx += dx / d;
    my += dy / d;
  }
  return { move: cap([mx + 0, my + 0]), look: cap([lx + 0, ly + 0]), down };
}

/**
 * The presses for buttons that went down since last time, each once, however long it's held.
 * Bonking is only for those who may: in Hide & Seek, R2 and R1 do nothing for hiders.
 */
export function newPresses(before: ReadonlySet<number>, now: ReadonlySet<number>, mayBonk: boolean): Press[] {
  const presses = new Set<Press>();
  for (const [button, press] of PAD_PRESSES) {
    if (!now.has(button) || before.has(button)) continue;
    if (press === 'bonk' && !mayBonk) continue;
    presses.add(press);
  }
  return [...presses];
}

/** How far the right stick turns the camera in `dt` seconds: [yaw left, pitch down], in radians. */
export function lookTurn(look: readonly [number, number], dt: number): [number, number] {
  return [-look[0] * PAD_TURN * dt, look[1] * PAD_TILT * dt];
}

/** Whether a pad is being touched at all. */
export function isActive(state: PadState): boolean {
  return state.down.size > 0 || state.move.some((v) => v !== 0) || state.look.some((v) => v !== 0);
}
