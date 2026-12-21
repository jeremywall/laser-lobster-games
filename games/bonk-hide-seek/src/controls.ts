/**
 * Keys, mouse, touch and game controllers. On a touch screen, dragging on the left half is a
 * joystick that appears under your thumb, and dragging anywhere else looks around.
 *
 * Game controllers: see gamepad.ts. They're read once a frame, in `poll`, and their pushes add
 * to the keys and the thumb joystick.
 *
 * Bonk City and Bonk City Hide & Seek share this file: copy any change across.
 */
import { cap, isActive, newPresses, readPads } from './gamepad.ts';
import type { PadState } from './gamepad.ts';

/** `act` is the easy-controls button: ride or bonk, whichever makes sense. `view` switches 1st and 3rd person. */
export type Press = 'jump' | 'bonk' | 'bike' | 'act' | 'view';

export interface Controls {
  /** [right, forward]. Each part is -1 to 1, and the whole is never longer than 1. */
  readonly stick: [number, number];
  /** A controller's right stick: [right, down], -1 to 1, never longer than 1. */
  readonly look: [number, number];
  /** Whether a controller was used more recently than the keyboard. */
  readonly pad: boolean;
  /** Reads the controllers, once a frame. R2 and R1 only bonk if `mayBonk` (Hide & Seek: seekers only). */
  poll(mayBonk: boolean): void;
  destroy(): void;
}

const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, 1], KeyW: [0, 1],
  ArrowDown: [0, -1], KeyS: [0, -1],
};
const PRESSES: Record<string, Press> = {
  Space: 'jump', KeyF: 'bonk', KeyE: 'bike', Enter: 'act', NumpadEnter: 'act',
};
const STICK_SIZE = 48;
/** A mouse press that moves less than this is a click, not a drag. */
const CLICK_SLOP = 6;

export function createControls(
  area: HTMLElement,
  knob: HTMLElement,
  onPress: (press: Press) => void,
  onLook: (dx: number, dy: number) => void,
  /** Whether a mouse click bonks. Easy controls say no, as touchpads click by accident. */
  clickBonks: () => boolean = () => true,
): Controls {
  const held = new Set<string>();
  let thumb: { id: number; x: number; y: number } | null = null;
  let thumbStick: [number, number] = [0, 0];
  let look: { id: number; x: number; y: number; moved: number } | null = null;
  let padState: PadState = readPads([]);
  let usingPad = false;
  /** After the window comes back, buttons already held don't count as new presses. */
  let wasAway = false;

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    usingPad = false;
    const press = PRESSES[e.code];
    if (e.code in KEYS) {
      held.add(e.code);
      e.preventDefault();
    } else if (press && !(press !== 'bonk' && press !== 'bike' && e.target instanceof HTMLButtonElement)) {
      // Space and Enter on a button press that button instead.
      e.preventDefault();
      if (!e.repeat) onPress(press);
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
    look = null;
    padState = readPads([]);
  }

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0 || (e.target as Element).closest('button')) return;
    const box = area.getBoundingClientRect();
    const x = e.clientX - box.left;
    if (e.pointerType !== 'mouse' && !thumb && x < box.width / 2) {
      thumb = { id: e.pointerId, x: e.clientX, y: e.clientY };
      knob.style.left = `${x}px`;
      knob.style.top = `${e.clientY - box.top}px`;
      knob.style.setProperty('--x', '0px');
      knob.style.setProperty('--y', '0px');
      knob.hidden = false;
    } else if (!look) {
      look = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
    } else {
      return;
    }
    area.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: PointerEvent) {
    if (e.pointerId === thumb?.id) {
      const x = (e.clientX - thumb.x) / STICK_SIZE;
      const y = (e.clientY - thumb.y) / STICK_SIZE;
      const length = Math.hypot(x, y);
      const shrink = Math.max(1, length);
      thumbStick = length < 0.2 ? [0, 0] : [x / shrink, -y / shrink];
      knob.style.setProperty('--x', `${(x / shrink) * STICK_SIZE}px`);
      knob.style.setProperty('--y', `${(y / shrink) * STICK_SIZE}px`);
    } else if (e.pointerId === look?.id) {
      const dx = e.clientX - look.x;
      const dy = e.clientY - look.y;
      look = { id: look.id, x: e.clientX, y: e.clientY, moved: look.moved + Math.abs(dx) + Math.abs(dy) };
      if (look.moved > CLICK_SLOP) onLook(dx, dy);
    }
  }
  function onPointerEnd(e: PointerEvent) {
    if (e.pointerId === thumb?.id) endThumb();
    if (e.pointerId !== look?.id) return;
    if (e.type === 'pointerup' && e.pointerType === 'mouse' && look.moved <= CLICK_SLOP && clickBonks()) onPress('bonk');
    look = null;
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
    get look() {
      return padState.look;
    },
    get pad() {
      return usingPad;
    },
    poll(mayBonk) {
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
      for (const press of newPresses(before, padState.down, mayBonk)) onPress(press);
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', letGo);
      // The area's own listeners go away with it.
    },
  };
}
