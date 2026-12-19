/**
 * Turns keys, drags and game controllers into a direction. Dragging anywhere in `area` works
 * like a joystick that appears under your finger or mouse.
 *
 * Game controllers: see gamepad.ts. They're read once a frame, in `poll`. Their push adds to
 * the keys' or the drag's, and the whole is capped at length 1.
 */
import { AT_REST, cap, dashPressed, isActive, readPads } from './gamepad.ts';
import type { PadState } from './gamepad.ts';

export interface Controls {
  /** Each part is -1 to 1, and the whole is never longer than 1. */
  readonly dir: [number, number];
  /** Whether a game controller has been used, for the help text. */
  readonly usingPad: boolean;
  /** Reads the game controllers. Call once a frame. */
  poll(): void;
  destroy(): void;
}

const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
};
const DASH_KEYS = new Set(['Space', 'Enter', 'NumpadEnter']);
const STICK_SIZE = 44;

export function createControls(area: HTMLElement, stick: HTMLElement, onDash: () => void): Controls {
  const held = new Set<string>();
  let drag: { id: number; x: number; y: number } | null = null;
  let dragDir: [number, number] = [0, 0];
  let padState: PadState = AT_REST;
  let usingPad = false;

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code in KEYS) {
      held.add(e.code);
      e.preventDefault();
    } else if (DASH_KEYS.has(e.code) && !(e.target instanceof HTMLButtonElement)) {
      // A focused button handles Space and Enter itself, so don't dash twice.
      e.preventDefault();
      if (!e.repeat) onDash();
    }
  }
  const onKeyUp = (e: KeyboardEvent) => held.delete(e.code);

  function endDrag() {
    drag = null;
    dragDir = [0, 0];
    stick.hidden = true;
  }
  /** Letting go while the window is in the background never reaches us. */
  function letGo() {
    held.clear();
    endDrag();
  }

  function onPointerDown(e: PointerEvent) {
    if (drag || e.button !== 0 || (e.target as Element).closest('button')) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    area.setPointerCapture(e.pointerId);
    const box = area.getBoundingClientRect();
    stick.style.left = `${e.clientX - box.left}px`;
    stick.style.top = `${e.clientY - box.top}px`;
    stick.style.setProperty('--x', '0px');
    stick.style.setProperty('--y', '0px');
    stick.hidden = false;
  }
  function onPointerMove(e: PointerEvent) {
    if (e.pointerId !== drag?.id) return;
    const x = (e.clientX - drag.x) / STICK_SIZE;
    const y = (e.clientY - drag.y) / STICK_SIZE;
    const length = Math.hypot(x, y);
    const shrink = Math.max(1, length);
    // Ignore tiny wobbles, then go full speed, so it's easy for small hands.
    dragDir = length < 0.2 ? [0, 0] : [x / length, y / length];
    stick.style.setProperty('--x', `${(x / shrink) * STICK_SIZE}px`);
    stick.style.setProperty('--y', `${(y / shrink) * STICK_SIZE}px`);
  }
  const onPointerEnd = (e: PointerEvent) => { if (e.pointerId === drag?.id) endDrag(); };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', letGo);
  area.addEventListener('pointerdown', onPointerDown);
  area.addEventListener('pointermove', onPointerMove);
  area.addEventListener('pointerup', onPointerEnd);
  area.addEventListener('pointercancel', onPointerEnd);
  stick.hidden = true;

  return {
    get dir(): [number, number] {
      const [px, py] = padState.dir;
      if (drag) return cap(dragDir[0] + px, dragDir[1] + py);
      let x = 0;
      let y = 0;
      for (const code of held) {
        x += KEYS[code]![0];
        y += KEYS[code]![1];
      }
      x = Math.sign(x);
      y = Math.sign(y);
      const length = Math.hypot(x, y) || 1;
      return cap(x / length + px, y / length + py);
    },
    get usingPad() { return usingPad; },
    poll() {
      // While the tab is in the background, the controller is ignored.
      if (document.hidden) {
        padState = { ...AT_REST, down: padState.down };
        return;
      }
      let pads: readonly (Gamepad | null)[] = [];
      // Browsers only offer controllers to secure (https or localhost) pages; elsewhere this is missing or throws.
      try { pads = navigator.getGamepads?.() ?? []; } catch { /* No controllers here. */ }
      const before = padState.down;
      padState = readPads([...pads]);
      if (isActive(padState)) usingPad = true;
      if (dashPressed(before, padState.down)) onDash();
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', letGo);
      // The area's own listeners go away with it.
    },
  };
}
