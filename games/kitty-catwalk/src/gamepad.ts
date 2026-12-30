/**
 * Game controllers, for choosing things: the d-pad or left stick steps round the buttons, ✕ (A)
 * presses one, and L1 and R1 go between your parts. Held, a direction repeats like on the site's
 * own pages.
 *
 * Buttons are numbered by the browser's "standard" layout, which Xbox pads share.
 * Everything here works on plain numbers, so the tests can run it without a browser.
 */

/** How far the stick must go to count as a step, so a gentle lean or a worn stick does nothing. */
export const STICK_PUSH = 0.5;
/** Held this long, a direction steps again, and then every REPEAT_MS. */
export const REPEAT_AFTER_MS = 400;
export const REPEAT_MS = 130;

export const BUTTON = { cross: 0, l1: 4, r1: 5, up: 12, down: 13, left: 14, right: 15 } as const;

export type Direction = 'up' | 'down' | 'left' | 'right';

/** The parts of the browser's Gamepad we read. */
export interface PadLike {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

export interface PadState {
  direction: Direction | null;
  /** Which buttons are down, by number. */
  down: Set<number>;
}

/** Reads every connected pad as one. The d-pad beats the stick. */
export function readPads(pads: readonly (PadLike | null | undefined)[]): PadState {
  const down = new Set<number>();
  let x = 0, y = 0;
  for (const pad of pads) {
    if (!pad) continue;
    pad.buttons.forEach((b, i) => { if (b?.pressed) down.add(i); });
    x += pad.axes[0] ?? 0;
    y += pad.axes[1] ?? 0;
  }
  let direction: Direction | null = null;
  for (const d of ['up', 'down', 'left', 'right'] as const) if (down.has(BUTTON[d])) direction ??= d;
  if (!direction && Math.max(Math.abs(x), Math.abs(y)) >= STICK_PUSH) {
    direction = Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up';
  }
  return { direction, down };
}

export interface PadSteps {
  step: Direction | null;
  press: boolean;
  /** -1 for L1, 1 for R1. */
  turn: -1 | 0 | 1;
}

/** Turns what's held into steps and presses. Call it once a frame. */
export class PadMenu {
  /** Until the first look, whatever's held was held before the game started, so it doesn't count. */
  private before: PadState | null = null;
  private nextRepeat = 0;

  read(now: PadState, time: number): PadSteps {
    const { before } = this;
    this.before = now;
    if (!before) {
      this.nextRepeat = time + REPEAT_AFTER_MS;
      return { step: null, press: false, turn: 0 };
    }
    let step: Direction | null = null;
    if (now.direction !== before.direction) {
      step = now.direction;
      this.nextRepeat = time + REPEAT_AFTER_MS;
    } else if (now.direction && time >= this.nextRepeat) {
      step = now.direction;
      this.nextRepeat = time + REPEAT_MS;
    }
    const pressed = (button: number) => now.down.has(button) && !before.down.has(button);
    return { step, press: pressed(BUTTON.cross), turn: pressed(BUTTON.r1) ? 1 : pressed(BUTTON.l1) ? -1 : 0 };
  }
}
