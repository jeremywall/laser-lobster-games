/**
 * Keys, mouse, touch and game controllers.
 *
 * - **Keyboard and mouse:** moving the mouse over the game, or A/D or ← →, turns the aim. Space or
 *   the left mouse button, held, fills the power meter; let go to putt. Holding the right mouse
 *   button and dragging looks around. C shows the whole hole from above.
 * - **Touch:** one finger drags back from your ball like a slingshot: the aim is the opposite of
 *   the drag, and its length is the power. Let go to putt; a drag back to nearly nothing cancels.
 *   Two fingers look around. The Map button shows the whole hole.
 * - **Game controllers:** see gamepad.ts. They're read once a frame, in `poll`.
 */
import { BUTTON, isActive, newPresses, PAD_TURN, readPads } from './gamepad.ts';
import type { PadPress, PadState } from './gamepad.ts';

/** Keys that turn the aim, and which way. */
const TURN_KEYS: Record<string, number> = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
const SWING_KEYS = new Set(['Space']);
/** How fast the keys turn the aim, in radians a second. */
export const KEY_TURN = 1.4;
/** How far one pixel of mouse movement turns the aim, in radians. */
export const MOUSE_TURN = 0.0045;
/** A slingshot drag this long, in pixels (or more), is full power. */
export const SLING_FULL = 170;
/** A slingshot drag shorter than this, in pixels, is let go without putting. */
export const SLING_CANCEL = 14;

export type Input = 'keys' | 'pad' | 'touch';

export interface Sling {
  /** The drag, in pixels: right and down. */
  dx: number;
  dy: number;
}

export interface Controls {
  /** Holding the putt: Space, the left mouse button, ✕ or R2. */
  readonly swinging: boolean;
  /** A touch slingshot being drawn, or null. */
  readonly sling: Sling | null;
  /** The last kind of input used, for the help line. */
  readonly input: Input;
  /** Reads game controllers, and returns how far to turn the aim (radians) and look around since last time. */
  poll(dt: number): { turn: number; look: [number, number] };
  destroy(): void;
}

export interface Handlers {
  /** A key or button press: the overview, or the Quality setting. */
  press(press: PadPress): void;
  /** A slingshot let go: putt this hard (0 to 1), along the drag. */
  sling(drag: Sling, power: number): void;
  /** The putt held down (keys, mouse or controller): the power meter starts. */
  start(): void;
  /** The putt let go. */
  release(): void;
}

export function createControls(area: HTMLElement, handlers: Handlers): Controls {
  const held = new Set<string>();
  let mouseSwing = false;
  let keySwing = false;
  let padSwing = false;
  let turnByMouse = 0;
  let lookX = 0;
  let lookY = 0;
  let looking = false;
  let input: Input = window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  /** Touches down, by pointer id. */
  const touches = new Map<number, { x: number; y: number; startX: number; startY: number }>();
  let sling: Sling | null = null;
  let padBefore = new Set<number>();
  let pad: PadState | null = null;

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

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    input = 'keys';
    if (e.code in TURN_KEYS || SWING_KEYS.has(e.code) || e.code === 'KeyC') e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    if (SWING_KEYS.has(e.code)) {
      const was = swinging();
      keySwing = true;
      holdDown(was);
    }
    if (e.code === 'KeyC') handlers.press('view');
  }
  function onKeyUp(e: KeyboardEvent) {
    held.delete(e.code);
    if (SWING_KEYS.has(e.code)) {
      const was = swinging();
      keySwing = false;
      letGo(was);
    }
  }
  /** Losing the window mid-swing lets go without putting. */
  function onBlur() {
    held.clear();
    keySwing = mouseSwing = false;
    sling = null;
    touches.clear();
  }

  function onPointerDown(e: PointerEvent) {
    if ((e.target as HTMLElement).closest('button')) return;
    if (e.pointerType === 'touch') {
      input = 'touch';
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY });
      sling = touches.size === 1 ? { dx: 0, dy: 0 } : null;
      capture(e.pointerId);
      return;
    }
    input = 'keys';
    if (e.button === 0) {
      const was = swinging();
      mouseSwing = true;
      holdDown(was);
      e.preventDefault();
    } else if (e.button === 2) {
      looking = true;
    }
    capture(e.pointerId);
  }
  function onPointerMove(e: PointerEvent) {
    if (e.pointerType === 'touch') {
      const t = touches.get(e.pointerId);
      if (!t) return;
      const mx = e.clientX - t.x;
      const my = e.clientY - t.y;
      t.x = e.clientX;
      t.y = e.clientY;
      if (touches.size >= 2) {
        // Two fingers look around: each moves the view half as much.
        lookX += mx / 2;
        lookY += my / 2;
      } else if (sling) {
        sling = { dx: t.x - t.startX, dy: t.y - t.startY };
      }
      return;
    }
    if (looking) {
      lookX += e.movementX;
      lookY += e.movementY;
    } else {
      turnByMouse += e.movementX * MOUSE_TURN;
    }
  }
  function onPointerUp(e: PointerEvent) {
    if (e.pointerType === 'touch') {
      const t = touches.get(e.pointerId);
      touches.delete(e.pointerId);
      if (!t) return;
      if (sling && touches.size === 0) {
        const drag = { dx: t.x - t.startX, dy: t.y - t.startY };
        const length = Math.hypot(drag.dx, drag.dy);
        sling = null;
        if (length >= SLING_CANCEL) handlers.sling(drag, Math.min(1, length / SLING_FULL));
      }
      // A second finger cancels the slingshot until everything is let go.
      if (touches.size > 0) sling = null;
      return;
    }
    if (e.button === 0 && mouseSwing) {
      const was = swinging();
      mouseSwing = false;
      letGo(was);
    }
    if (e.button === 2) looking = false;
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
    poll(dt) {
      const pads = navigator.getGamepads?.() ?? [];
      pad = readPads([...pads]);
      if (isActive(pad)) input = 'pad';
      for (const press of newPresses(padBefore, pad.down)) handlers.press(press);
      const wasSwinging = swinging();
      padSwing = pad.swing;
      holdDown(wasSwinging);
      // A controller's putt goes when ✕ and R2 are both let go.
      if (padBefore.has(BUTTON.cross) || padBefore.has(BUTTON.r2)) letGo(wasSwinging);
      padBefore = pad.down;

      let keys = 0;
      for (const code of held) keys += TURN_KEYS[code] ?? 0;
      const turn = turnByMouse + Math.sign(keys) * KEY_TURN * dt + pad.turn * PAD_TURN * dt;
      turnByMouse = 0;
      const look: [number, number] = [lookX + pad.look[0] * 600 * dt, lookY + pad.look[1] * 400 * dt];
      lookX = lookY = 0;
      return { turn, look };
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
