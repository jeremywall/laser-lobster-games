/**
 * Game controllers.
 *
 * - The left stick aims. Looking at the whole table, the aim points the way the stick is pushed,
 *   as seen on screen (up is away from you). Behind your ball, pushing it left or right turns the
 *   aim, faster the further it's pushed.
 * - ✕ (A) or R2 (RT), held, fills the power meter; let go to shoot. R2 counts as let go as soon
 *   as it comes up a little from the deepest it went (`TriggerWatch`), so a light release is quick.
 * - ○ (B) cancels the shot being charged, or one waiting for your ball to be ready.
 * - △ (Y) switches the camera: the whole table, or behind your ball.
 * - Share (Create, or Back/View on an Xbox pad) steps the Quality setting: Auto, Low, Medium, High.
 *
 * Buttons are numbered by the browser's "standard" layout, which Xbox pads share.
 * Everything here works on plain numbers, so the tests can run it without a browser.
 */

/** Stick travel ignored around the middle, so a worn stick doesn't drift. */
export const DEADZONE = 0.15;
/** Pointing the aim with the stick needs a firmer push than this, so letting go doesn't swing it. */
export const POINT_PUSH = 0.5;
/** How far a trigger must go down to count. */
export const TRIGGER = 0.3;
/** A held trigger counts as let go once it comes up this far from the deepest it went this press. */
export const RELEASE_DROP = 0.25;
/** Behind your ball, the aim turns this fast with the stick pushed all the way, in radians a second. */
export const PAD_TURN = 1.8;

export const BUTTON = {
  cross: 0, circle: 1, square: 2, triangle: 3,
  l1: 4, r1: 5, l2: 6, r2: 7,
  share: 8, options: 9, l3: 10, r3: 11,
  up: 12, down: 13, left: 14, right: 15,
} as const;

export type PadPress = 'camera' | 'quality' | 'cancel';

/** What a button press does. Shooting (held) isn't here. */
export const PAD_PRESSES: [number, PadPress][] = [
  [BUTTON.triangle, 'camera'],
  [BUTTON.share, 'quality'],
  [BUTTON.circle, 'cancel'],
];

/** The parts of the browser's Gamepad we read. */
export interface PadLike {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

export interface PadState {
  /** How hard the left stick turns the aim, -1 (left) to 1 (right), curved so small pushes aim finely. */
  turn: number;
  /** Where the left stick points, [right, down], when pushed firmly (`POINT_PUSH`); else null. */
  point: [number, number] | null;
  /** Holding the shot: ✕ or R2. */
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

/**
 * One analog trigger, followed from frame to frame so a natural release counts straight away.
 *
 * - **Pressed** once it goes past `TRIGGER` (or reads as pressed with no value: a trigger that's
 *   only a button).
 * - **Let go** as soon as it has come up `RELEASE_DROP` from the deepest it went during this
 *   press, or is back under `TRIGGER`, whichever comes first.
 * - **Pressed again** only once it goes `RELEASE_DROP` deeper than the shallowest it got since
 *   (and past `TRIGGER`), so a release that stops part way up doesn't start a new press.
 */
export class TriggerWatch {
  down = false;
  /** While down, the deepest it's been this press; while up, the shallowest since let go. */
  private mark = 0;

  update(value: number, pressed: boolean): boolean {
    if (pressed && value === 0) {
      this.down = true;
      this.mark = 1;
      return true;
    }
    if (this.down) {
      this.mark = Math.max(this.mark, value);
      if (value <= TRIGGER || value <= this.mark - RELEASE_DROP) {
        this.down = false;
        this.mark = value;
      }
    } else {
      this.mark = Math.min(this.mark, value);
      if (value > TRIGGER && value >= this.mark + RELEASE_DROP) {
        this.down = true;
        this.mark = value;
      }
    }
    return this.down;
  }
}

/** Triggers followed from frame to frame, by pad and button. */
export type Triggers = Map<string, TriggerWatch>;

function isDown(b: { pressed: boolean; value: number } | undefined, analog: boolean, watch?: TriggerWatch): boolean {
  if (!b) return false;
  if (!analog) return b.pressed;
  if (watch) return watch.update(b.value, b.pressed);
  return b.value > TRIGGER || (b.pressed && b.value === 0);
}

/**
 * Reads every connected pad as one, so whichever is picked up just works. Pass `triggers`, kept
 * from frame to frame, for the quick trigger release (`TriggerWatch`); without it a trigger is
 * simply down past `TRIGGER`.
 */
export function readPads(pads: readonly (PadLike | null)[], triggers?: Triggers): PadState {
  let lx = 0, ly = 0;
  const bigger = (a: number, b: number) => (Math.abs(b) > Math.abs(a) ? b : a);
  const down = new Set<number>();
  pads.forEach((pad, p) => {
    if (!pad) return;
    lx = bigger(lx, pad.axes[0] ?? 0);
    ly = bigger(ly, pad.axes[1] ?? 0);
    pad.buttons.forEach((b, i) => {
      const analog = i === BUTTON.l2 || i === BUTTON.r2;
      let watch: TriggerWatch | undefined;
      if (analog && triggers) {
        const key = `${p}:${i}`;
        watch = triggers.get(key);
        if (!watch) triggers.set(key, (watch = new TriggerWatch()));
      }
      if (isDown(b, analog, watch)) down.add(i);
    });
  });
  const [turn] = shapeStick(lx, 0, 2);
  const pushed = Math.hypot(lx, ly);
  return {
    turn,
    point: pushed >= POINT_PUSH ? [lx / pushed, ly / pushed] : null,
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
  return state.down.size > 0 || state.turn !== 0 || state.point !== null;
}
