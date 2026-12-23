/**
 * Keys, mouse, touch and game controllers. On a touch screen, dragging on the left half is a
 * joystick that appears under your thumb. A mouse click anywhere smashes.
 *
 * Game controllers: see gamepad.ts. They're read once a frame, in `poll`, and their pushes add
 * to the keys and the thumb joystick.
 *
 * Copied from Grandma's Purse, with a smash instead of a shove and a power instead of a trick.
 */
import { cap, HOP_BUTTONS, isActive, newPress, POWER_BUTTONS, readPads, SMASH_BUTTONS } from './gamepad.ts';
import type { PadState } from './gamepad.ts';

export interface Controls {
  /** [right, up the screen]. Each part is -1 to 1, and the whole is never longer than 1. */
  readonly stick: [number, number];
  /** Whether a controller was used more recently than the keyboard. */
  readonly pad: boolean;
  /** Reads the controllers, once a frame. */
  poll(): void;
  destroy(): void;
}

const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, 1], KeyW: [0, 1],
  ArrowDown: [0, -1], KeyS: [0, -1],
};
const STICK_SIZE = 48;

export function createControls(area: HTMLElement, knob: HTMLElement, onHop: () => void, onSmash: () => void, onPower: () => void): Controls {
  const held = new Set<string>();
  let thumb: { id: number; x: number; y: number } | null = null;
  let thumbStick: [number, number] = [0, 0];
  let padState: PadState = readPads([]);
  let usingPad = false;
  /** After the window comes back, buttons already held don't count as new presses. */
  let wasAway = false;

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    usingPad = false;
    if (e.code in KEYS) {
      held.add(e.code);
      e.preventDefault();
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) onHop();
    } else if (e.code === 'KeyF') {
      e.preventDefault();
      if (!e.repeat) onSmash();
    } else if (e.code === 'KeyE') {
      e.preventDefault();
      if (!e.repeat) onPower();
    }
  }
  const onKeyUp = (e: KeyboardEvent) => held.delete(e.code);

  function endThumb() {
    thumb = null;
    thumbStick = [0, 0];
    knob.hidden = true;
  }
  /** Letting go while the window is in the background never reaches us. */
  function letGo() {
    held.clear();
    endThumb();
    padState = readPads([]);
  }

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0 || (e.target as Element).closest('button')) return;
    if (e.pointerType === 'mouse') {
      usingPad = false;
      onSmash();
      return;
    }
    const box = area.getBoundingClientRect();
    const x = e.clientX - box.left;
    if (thumb || x >= box.width / 2) return;
    thumb = { id: e.pointerId, x: e.clientX, y: e.clientY };
    knob.style.left = `${x}px`;
    knob.style.top = `${e.clientY - box.top}px`;
    knob.style.setProperty('--x', '0px');
    knob.style.setProperty('--y', '0px');
    knob.hidden = false;
    area.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: PointerEvent) {
    if (e.pointerId !== thumb?.id) return;
    const x = (e.clientX - thumb.x) / STICK_SIZE;
    const y = (e.clientY - thumb.y) / STICK_SIZE;
    const length = Math.hypot(x, y);
    const shrink = Math.max(1, length);
    thumbStick = length < 0.2 ? [0, 0] : [x / shrink, -y / shrink];
    knob.style.setProperty('--x', `${(x / shrink) * STICK_SIZE}px`);
    knob.style.setProperty('--y', `${(y / shrink) * STICK_SIZE}px`);
  }
  function onPointerEnd(e: PointerEvent) {
    if (e.pointerId === thumb?.id) endThumb();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', letGo);
  area.addEventListener('pointerdown', onPointerDown);
  area.addEventListener('pointermove', onPointerMove);
  area.addEventListener('pointerup', onPointerEnd);
  area.addEventListener('pointercancel', onPointerEnd);
  knob.hidden = true;

  return {
    get stick(): [number, number] {
      const [px, py] = padState.move;
      if (thumb) return cap([thumbStick[0] + px, thumbStick[1] + py]);
      let x = 0;
      let y = 0;
      for (const code of held) {
        x += KEYS[code]![0];
        y += KEYS[code]![1];
      }
      x = Math.sign(x);
      y = Math.sign(y);
      const length = Math.hypot(x, y) || 1;
      return cap([x / length + px, y / length + py]);
    },
    get pad() {
      return usingPad;
    },
    poll() {
      // In the background, the controller is someone else's business.
      if (document.hidden) {
        padState = readPads([]);
        wasAway = true;
        return;
      }
      let pads: (Gamepad | null)[] = [];
      // Browsers only offer controllers to secure (https or localhost) pages; elsewhere this is missing or throws.
      try { pads = [...(navigator.getGamepads?.() ?? [])]; } catch { /* No controllers here. */ }
      const before = padState.down;
      padState = readPads(pads);
      if (isActive(padState)) usingPad = true;
      if (wasAway) {
        wasAway = false;
        return;
      }
      if (newPress(HOP_BUTTONS, before, padState.down)) onHop();
      if (newPress(SMASH_BUTTONS, before, padState.down)) onSmash();
      if (newPress(POWER_BUTTONS, before, padState.down)) onPower();
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', letGo);
      // The area's own listeners go away with it.
    },
  };
}
