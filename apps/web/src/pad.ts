/**
 * Reading a game controller on the site's own pages: the home page, the lobby, the game browser
 * and its details panel, and the toasts. The games read controllers their own way; while one is on,
 * these pages read nothing (see padPages.ts).
 *
 * - The d-pad, or the left stick, moves focus. One step per push; held, it repeats after
 *   REPEAT_DELAY ms, then every REPEAT_EVERY ms.
 * - ✕ / A presses, ○ / B goes back, L1 / R1 jump between shelves, Start / Options plays.
 *
 * Buttons are numbered by the browser's "standard" layout, which Xbox, PlayStation and (in Chrome)
 * Switch Pro pads share. This is the site's own copy; it doesn't come from a game.
 *
 * Everything here works on plain numbers, so the tests can run it without a browser.
 */

export const BUTTON = {
  cross: 0, circle: 1, square: 2, triangle: 3,
  l1: 4, r1: 5, l2: 6, r2: 7,
  share: 8, options: 9, l3: 10, r3: 11,
  up: 12, down: 13, left: 14, right: 15,
} as const;

/** How far the stick must go before it moves focus, so a light touch doesn't jump. */
export const STICK_DEADZONE = 0.5;
/** Holding a direction repeats after this long, in ms… */
export const REPEAT_DELAY = 400;
/** …then this often. */
export const REPEAT_EVERY = 120;

export type Dir = 'up' | 'down' | 'left' | 'right';

export type PadAction =
  | { type: 'move'; dir: Dir }
  | { type: 'press' }
  | { type: 'back' }
  | { type: 'prevShelf' }
  | { type: 'nextShelf' }
  | { type: 'start' };

/** The buttons that do something once per press, and what. */
const PRESSES: [number, PadAction][] = [
  [BUTTON.cross, { type: 'press' }],
  [BUTTON.circle, { type: 'back' }],
  [BUTTON.l1, { type: 'prevShelf' }],
  [BUTTON.r1, { type: 'nextShelf' }],
  [BUTTON.options, { type: 'start' }],
];

/** The d-pad's buttons, and the way each one moves. */
const DPAD: [number, Dir][] = [
  [BUTTON.up, 'up'], [BUTTON.down, 'down'], [BUTTON.left, 'left'], [BUTTON.right, 'right'],
];

/** The parts of the browser's Gamepad we read. */
export interface PadLike {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean }[];
}

/** One look at the controllers: which buttons are down and where the left stick is. */
export interface PadFrame {
  /** Which buttons are down, by number. */
  down: Set<number>;
  /** The left stick, -1 to 1: right and down are positive. */
  x: number;
  y: number;
}

/** All the pads plugged in, read as one: any pad's button counts, and the stick pushed furthest wins. */
export function mergePads(pads: readonly (PadLike | null | undefined)[]): PadFrame {
  const frame: PadFrame = { down: new Set(), x: 0, y: 0 };
  for (const pad of pads) {
    if (!pad) continue;
    pad.buttons.forEach((b, i) => { if (b?.pressed) frame.down.add(i); });
    const x = pad.axes[0] ?? 0;
    const y = pad.axes[1] ?? 0;
    if (Math.hypot(x, y) > Math.hypot(frame.x, frame.y)) {
      frame.x = x;
      frame.y = y;
    }
  }
  return frame;
}

/** The way the stick points, by its bigger axis, or null inside the deadzone. */
export function stickDir(x: number, y: number, deadzone = STICK_DEADZONE): Dir | null {
  if (!Number.isFinite(x) || !Number.isFinite(y) || Math.hypot(x, y) < deadzone) return null;
  if (Math.abs(x) > Math.abs(y)) return x > 0 ? 'right' : 'left';
  return y > 0 ? 'down' : 'up';
}

/** The way a frame points: the d-pad first, then the stick. */
export function frameDir(frame: PadFrame): Dir | null {
  for (const [button, dir] of DPAD) if (frame.down.has(button)) return dir;
  return stickDir(frame.x, frame.y);
}

/**
 * Turns frames into actions: presses once per push, moves with a held repeat. After
 * `ignoreHeld()`, whatever is held on the next frame does nothing until it's let go, so the
 * button that started a game doesn't press again when the lobby comes back.
 */
export class PadReader {
  private held = new Set<number>();
  /** Buttons held when ignoreHeld() was called, until they're let go. */
  private ignored = new Set<number>();
  private ignoreNext = false;
  private dir: Dir | null = null;
  private dirIgnored = false;
  private nextRepeat = 0;

  /** Ignore whatever is held on the next frame until it's let go. */
  ignoreHeld(): void {
    this.ignoreNext = true;
  }

  update(frame: PadFrame, now: number): PadAction[] {
    const actions: PadAction[] = [];
    const dir = frameDir(frame);

    if (this.ignoreNext) {
      this.ignoreNext = false;
      this.ignored = new Set(frame.down);
      this.dirIgnored = dir !== null;
    }
    for (const b of this.ignored) if (!frame.down.has(b)) this.ignored.delete(b);
    if (dir === null) this.dirIgnored = false;

    for (const [button, action] of PRESSES) {
      if (frame.down.has(button) && !this.held.has(button) && !this.ignored.has(button)) actions.push(action);
    }
    this.held = new Set(frame.down);

    if (dir === null || this.dirIgnored) {
      this.dir = null;
    } else if (dir !== this.dir) {
      this.dir = dir;
      this.nextRepeat = now + REPEAT_DELAY;
      actions.push({ type: 'move', dir });
    } else if (now >= this.nextRepeat) {
      // Keep to the beat, but after a stall start the beat again rather than firing to catch up.
      this.nextRepeat += REPEAT_EVERY;
      if (this.nextRepeat <= now) this.nextRepeat = now + REPEAT_EVERY;
      actions.push({ type: 'move', dir });
    }
    return actions;
  }
}
