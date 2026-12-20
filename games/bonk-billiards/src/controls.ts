/**
 * Keys, mouse, touch and game controllers.
 *
 * - **Mouse:** looking at the whole table, your aim points at the spot on the felt under the mouse.
 *   Behind your ball, moving the mouse left and right turns the aim. Hold the left button to fill
 *   the power meter; let go to shoot. A right click cancels the shot.
 * - **Keyboard:** A/D or ← → turn the aim, slowly with Shift held. Hold Space to fill the power
 *   meter; let go to shoot. Escape cancels the shot. C switches the camera.
 * - **Touch:** drag back from your ball like a slingshot: the aim is the opposite of the drag (on
 *   the felt), and its length is the power (full at `slingFull`). Let go to shoot; a drag back to
 *   nearly nothing cancels. The Camera button switches the camera.
 * - **Game controllers:** see gamepad.ts. They're read once a frame, in `poll`.
 */
import { BUTTON, isActive, newPresses, PAD_TURN, readPads } from './gamepad.ts';
import type { PadPress, Triggers } from './gamepad.ts';

/** Keys that turn the aim, and which way. */
const TURN_KEYS: Record<string, number> = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
const SWING_KEYS = new Set(['Space']);
/** How fast the keys turn the aim, in radians a second... */
export const KEY_TURN = 1.6;
/** ...and with Shift held, this share of that. */
export const FINE = 0.2;
/** Behind your ball, how far one pixel of mouse movement turns the aim, in radians. */
export const MOUSE_TURN = 0.0045;
/** A slingshot drag this long, in pixels (or more), is full power... */
export const SLING_FULL = 170;
/** ...or this share of the game's shorter side, if that's less, so it's an easy reach on a phone. */
export const SLING_SHARE = 0.38;
/** A slingshot drag shorter than this, in pixels, is let go without shooting. */
export const SLING_CANCEL = 14;

export type Input = 'keys' | 'pad' | 'touch';

export interface Sling {
  /** Where the drag started and where it is now, in pixels from the game's top left. */
  startX: number;
  startY: number;
  x: number;
  y: number;
}

export const slingLength = (s: Sling) => Math.hypot(s.x - s.startX, s.y - s.startY);

/** How long a slingshot drag is full power, on a game `width` by `height` pixels. */
export function slingFull(width: number, height: number): number {
  const short = Math.min(width, height);
  return short > 0 ? Math.min(SLING_FULL, short * SLING_SHARE) : SLING_FULL;
}

export interface Polled {
  /** How far to turn the aim, in radians, since last time (keys, the mouse behind the ball, the stick behind the ball). */
  turn: number;
  /** The stick-pointing direction on screen, [right, down], if pushed firmly. */
  point: [number, number] | null;
  /** Where the mouse is over the game, in pixels, if it moved since last time. */
  mouse: { x: number; y: number } | null;
}

export interface Controls {
  /** Holding the shot: Space, the left mouse button, ✕ or R2. */
  readonly swinging: boolean;
  /** A touch slingshot being drawn, or null. */
  readonly sling: Sling | null;
  /** The last kind of input used, for the help line. */
  readonly input: Input;
  /** A slingshot drag's power, 0 to 1, by its length. */
  slingPower(s: Sling): number;
  /** Reads game controllers, and what's moved since last time. `behind`: the camera is behind the ball. */
  poll(dt: number, behind: boolean): Polled;
  destroy(): void;
}

export interface Handlers {
  /** A key or button press: the camera, the Quality setting, or cancelling the shot. */
  press(press: PadPress): void;
  /** A slingshot let go: shoot this hard (0 to 1), along the drag. */
  sling(drag: Sling, power: number): void;
  /** The shot held down (keys, mouse or controller): the power meter starts. */
  start(): void;
  /** The shot let go. */
  release(): void;
}

export function createControls(area: HTMLElement, handlers: Handlers): Controls {
  const held = new Set<string>();
  let mouseSwing = false;
  let keySwing = false;
  let padSwing = false;
  let turnByMouse = 0;
  let mouse: { x: number; y: number } | null = null;
  let input: Input = window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  let sling: Sling | null = null;
  let slingId = -1;
  let padBefore = new Set<number>();
  const triggers: Triggers = new Map();
  const slingPower = (s: Sling) => Math.min(1, slingLength(s) / slingFull(area.clientWidth, area.clientHeight));

  /** Keeps a drag coming here even off the game. Throws for a pointer that's already gone. */
  const capture = (id: number) => {
    try { area.setPointerCapture(id); } catch { /* Already let go. */ }
  };
  const swinging = () => mouseSwing || keySwing || padSwing;
  function letGo(was: boolean) {
    if (was && !swinging()) handlers.release();
  }
  function holdDown(was: boolean) {
    if (!was && swinging()) handlers.start();
  }
  const local = (e: PointerEvent) => {
    const box = area.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    input = 'keys';
    if (e.code in TURN_KEYS || SWING_KEYS.has(e.code) || e.code === 'KeyC' || e.code === 'Escape') e.preventDefault();
    held.add(e.code);
    if (e.repeat) return;
    if (SWING_KEYS.has(e.code)) {
      const was = swinging();
      keySwing = true;
      holdDown(was);
    }
    if (e.code === 'KeyC') handlers.press('camera');
    if (e.code === 'Escape') handlers.press('cancel');
  }
  function onKeyUp(e: KeyboardEvent) {
    held.delete(e.code);
    if (SWING_KEYS.has(e.code)) {
      const was = swinging();
      keySwing = false;
      letGo(was);
    }
  }
  /** Losing the window mid-swing lets go without shooting. */
  function onBlur() {
    held.clear();
    keySwing = mouseSwing = false;
    sling = null;
  }

  function onPointerDown(e: PointerEvent) {
    if ((e.target as HTMLElement).closest('button')) return;
    const at = local(e);
    if (e.pointerType === 'touch') {
      input = 'touch';
      // One finger draws the slingshot; another finger cancels it.
      if (sling) {
        sling = null;
        slingId = -1;
      } else {
        sling = { startX: at.x, startY: at.y, x: at.x, y: at.y };
        slingId = e.pointerId;
      }
      capture(e.pointerId);
      return;
    }
    input = 'keys';
    mouse = at;
    if (e.button === 0) {
      const was = swinging();
      mouseSwing = true;
      holdDown(was);
      e.preventDefault();
    } else if (e.button === 2) {
      handlers.press('cancel');
    }
    capture(e.pointerId);
  }
  function onPointerMove(e: PointerEvent) {
    const at = local(e);
    if (e.pointerType === 'touch') {
      if (sling && e.pointerId === slingId) sling = { ...sling, x: at.x, y: at.y };
      return;
    }
    mouse = at;
    turnByMouse += e.movementX * MOUSE_TURN;
  }
  function onPointerUp(e: PointerEvent) {
    if (e.pointerType === 'touch') {
      if (sling && e.pointerId === slingId) {
        const drag = { ...sling, ...local(e) };
        sling = null;
        slingId = -1;
        const length = slingLength(drag);
        if (length >= SLING_CANCEL) handlers.sling(drag, slingPower(drag));
      }
      return;
    }
    if (e.button === 0 && mouseSwing) {
      const was = swinging();
      mouseSwing = false;
      letGo(was);
    }
  }
  const onContextMenu = (e: Event) => e.preventDefault();

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  area.addEventListener('pointerdown', onPointerDown);
  area.addEventListener('pointermove', onPointerMove);
  area.addEventListener('pointerup', onPointerUp);
  area.addEventListener('pointercancel', onPointerUp);
  area.addEventListener('contextmenu', onContextMenu);

  return {
    get swinging() {
      return swinging();
    },
    get sling() {
      return sling;
    },
    get input() {
      return input;
    },
    slingPower,
    poll(dt, behind) {
      const pads = navigator.getGamepads?.() ?? [];
      const pad = readPads([...pads], triggers);
      if (isActive(pad)) input = 'pad';
      for (const press of newPresses(padBefore, pad.down)) handlers.press(press);
      const wasSwinging = swinging();
      padSwing = pad.swing;
      holdDown(wasSwinging);
      // A controller's shot goes when ✕ and R2 are both let go.
      if (padBefore.has(BUTTON.cross) || padBefore.has(BUTTON.r2)) letGo(wasSwinging);
      padBefore = pad.down;

      let keys = 0;
      for (const code of held) keys += TURN_KEYS[code] ?? 0;
      const fine = held.has('ShiftLeft') || held.has('ShiftRight') ? FINE : 1;
      let turn = Math.sign(keys) * KEY_TURN * fine * dt;
      if (behind) turn += turnByMouse + pad.turn * PAD_TURN * dt;
      const out: Polled = { turn, point: behind ? null : pad.point, mouse: behind ? null : mouse };
      turnByMouse = 0;
      mouse = null;
      return out;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      area.removeEventListener('pointerdown', onPointerDown);
      area.removeEventListener('pointermove', onPointerMove);
      area.removeEventListener('pointerup', onPointerUp);
      area.removeEventListener('pointercancel', onPointerUp);
      area.removeEventListener('contextmenu', onContextMenu);
    },
  };
}
