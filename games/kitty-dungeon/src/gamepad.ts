/**
 * Game controllers (PlayStation, Xbox, Switch Pro), for walk-and-turn.
 *
 * - Left stick: up and down walk forward and back (any push past the deadzone walks at full
 *   speed), left and right turn, gentle near the middle like the drag stick.
 * - Right stick, left and right: also turns.
 * - D-pad: up and down walk, left and right turn at full speed, like the arrow keys.
 * - ✕ / A: makes your lantern glow, once per press.
 *
 * Buttons are numbered by the browser's "standard" layout, which Xbox pads share.
 * Everything here works on plain numbers, so the tests can run it without a browser.
 */

/** Stick travel ignored around the middle, so a worn stick doesn't drift. */
export const DEADZONE = 0.15;

export const BUTTON = { cross: 0, up: 12, down: 13, left: 14, right: 15 } as const;

/** The parts of the browser's Gamepad we read. */
export interface PadLike {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

export interface PadState {
  /** -1 turns right, 1 turns left. */
  turn: number;
  /** 1 walks forward, -1 backs up, 0 stands still. */
  forward: number;
  /** Which buttons are down, by number. */
  down: Set<number>;
}

export const AT_REST: PadState = { turn: 0, forward: 0, down: new Set() };

const clamp = (v: number) => Math.max(-1, Math.min(1, v));

/** The value with the bigger push, capped at -1..1. Used to join inputs on one axis. */
export function stronger(a: number, b: number): number {
  return clamp(Math.abs(b) > Math.abs(a) ? b : a);
}

/** One stick axis, with the dead middle cut out and the rest stretched back to fill 0 to 1. */
export function deadzone(v: number): number {
  const size = Math.abs(v);
  if (size <= DEADZONE) return 0;
  return Math.sign(v) * Math.min(1, (size - DEADZONE) / (1 - DEADZONE));
}

/** Turning from a stick's left-right: gentle near the middle, full at the edge (as the drag stick). */
export function turnCurve(x: number): number {
  const s = deadzone(x);
  return s === 0 ? 0 : -s * Math.abs(s);
}

/** Reads every connected pad as one: stick pushes add up, capped at 1, and any pad's buttons count. */
export function readPads(pads: readonly (PadLike | null | undefined)[]): PadState {
  let lx = 0, ly = 0, rx = 0;
  const down = new Set<number>();
  for (const pad of pads) {
    if (!pad) continue;
    lx += pad.axes[0] ?? 0;
    ly += pad.axes[1] ?? 0;
    rx += pad.axes[2] ?? 0;
    pad.buttons.forEach((b, i) => { if (b?.pressed) down.add(i); });
  }
  lx = clamp(lx);
  ly = clamp(ly);
  rx = clamp(rx);
  // Sticks read down as positive; forward is up. Walk or don't, like the drag stick.
  const stickForward = deadzone(ly) === 0 ? 0 : -Math.sign(ly);
  const padForward = (down.has(BUTTON.up) ? 1 : 0) - (down.has(BUTTON.down) ? 1 : 0);
  const padTurn = (down.has(BUTTON.left) ? 1 : 0) - (down.has(BUTTON.right) ? 1 : 0);
  return {
    turn: stronger(stronger(turnCurve(lx), turnCurve(rx)), padTurn),
    forward: stronger(stickForward, padForward),
    down,
  };
}

/** Whether ✕ / A went down since last time. */
export function glowPressed(before: ReadonlySet<number>, now: ReadonlySet<number>): boolean {
  return now.has(BUTTON.cross) && !before.has(BUTTON.cross);
}

/** Whether a pad is being touched at all. */
export function isActive(state: PadState): boolean {
  return state.down.size > 0 || state.turn !== 0 || state.forward !== 0;
}
