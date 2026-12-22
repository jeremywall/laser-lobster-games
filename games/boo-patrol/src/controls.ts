/**
 * Keys, mouse, touch and game controllers.
 *
 * - **Mouse:** click the game to lock the pointer, then move it to look and hold the left button for
 *   the beam. Escape lets go of the pointer. If the browser won't lock it, dragging looks around
 *   and beams.
 * - **Touch:** dragging on the left half is a joystick that appears under your thumb, and dragging
 *   anywhere else looks around. The Beam button can be held and dragged at once, so one thumb can
 *   beam and aim.
 * - **Game controllers:** see gamepad.ts. They're read once a frame, in `poll`, and their pushes add
 *   to the keys and the thumb joystick.
 *
 * Copied from Statue Sneak, with Bonk Royale's pointer lock.
 */
import { cap, isActive, isBeaming, newPresses, readPads } from './gamepad.ts';
import type { PadState } from './gamepad.ts';

/**
 * The Use button, and voting for an upgrade: for the one that's picked out (`choose`), or for one by
 * its number, from 0. The beam isn't a press: it's held.
 */
export type Press = 'use' | 'choose' | 0 | 1 | 2;

export interface Controls {
  /** [right, forward]. Each part is -1 to 1, and the whole is never longer than 1. */
  readonly stick: [number, number];
  /** A controller's right stick: [right, down], -1 to 1, never longer than 1. */
  readonly look: [number, number];
  /** Whether the beam is held, on anything. */
  readonly beam: boolean;
  /** Whether a controller was used more recently than the keyboard or mouse. */
  readonly pad: boolean;
  /** Whether the mouse pointer is locked to the game. */
  readonly locked: boolean;
  /** Reads the controllers, once a frame. */
  poll(): void;
  /** Lets go of the mouse pointer, such as when the game is over. */
  unlock(): void;
  destroy(): void;
}

const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, 1], KeyW: [0, 1],
  ArrowDown: [0, -1], KeyS: [0, -1],
};
const PRESSES: Record<string, Press> = {
  KeyE: 'use', Enter: 'choose', Space: 'choose',
  Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2,
};
const BEAM_KEY = 'KeyF';
const STICK_SIZE = 48;

export function createControls(
  area: HTMLElement,
  knob: HTMLElement,
  beamButton: HTMLElement,
  onPress: (press: Press) => void,
  onLook: (dx: number, dy: number) => void,
): Controls {
  const held = new Set<string>();
  let beamKey = false;
  let beamMouse = false;
  /** The finger (or mouse) holding the Beam button, which also looks around as it drags. */
  let beamTouch: { id: number; x: number; y: number } | null = null;
  let thumb: { id: number; x: number; y: number } | null = null;
  let thumbStick: [number, number] = [0, 0];
  let look: { id: number; x: number; y: number } | null = null;
  /** Some browsers refuse to lock the pointer. Then dragging looks instead. */
  let canLock = 'requestPointerLock' in area;
  let padState: PadState = readPads([]);
  let usingPad = false;
  /** After the window comes back, buttons already held don't count as new presses. */
  let wasAway = false;

  const isLocked = () => document.pointerLockElement === area;

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    usingPad = false;
    const press = PRESSES[e.code];
    if (e.code in KEYS) {
      held.add(e.code);
      e.preventDefault();
    } else if (e.code === BEAM_KEY) {
      beamKey = true;
      e.preventDefault();
    } else if (press !== undefined) {
      // Enter and Space press whichever button has the focus by themselves.
      if (press === 'choose' && (e.target as Element).closest?.('button, a')) return;
      e.preventDefault();
      if (!e.repeat) onPress(press);
    }
  }
  function onKeyUp(e: KeyboardEvent) {
    held.delete(e.code);
    if (e.code === BEAM_KEY) beamKey = false;
  }

  function endThumb() {
    thumb = null;
    thumbStick = [0, 0];
    knob.hidden = true;
  }
  /** Letting go while the window is in the background never reaches us. */
  function letGo() {
    held.clear();
    beamKey = beamMouse = false;
    beamTouch = null;
    endThumb();
    look = null;
    padState = readPads([]);
  }

  function onPointerDown(e: PointerEvent) {
    usingPad = false;
    if ((e.target as Element).closest('button')) return;
    if (e.pointerType === 'mouse') {
      if (e.button !== 0) return;
      beamMouse = true;
      if (isLocked()) return;
      if (canLock) {
        area.requestPointerLock()?.catch?.(() => { canLock = false; });
      }
    }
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
      look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    } else {
      return;
    }
    // While the pointer is being locked, capturing it can throw. Looking works without it.
    try { area.setPointerCapture(e.pointerId); } catch { /* Locked already. */ }
  }
  function onPointerMove(e: PointerEvent) {
    if (isLocked() && e.pointerType === 'mouse') {
      // Pressing a second button only ever arrives as a move, so read what's held from every event.
      beamMouse = (e.buttons & 1) !== 0;
      onLook(e.movementX, e.movementY);
      if (e.movementX || e.movementY) usingPad = false;
      return;
    }
    if (e.pointerId === thumb?.id) {
      const x = (e.clientX - thumb.x) / STICK_SIZE;
      const y = (e.clientY - thumb.y) / STICK_SIZE;
      const length = Math.hypot(x, y);
      const shrink = Math.max(1, length);
      thumbStick = length < 0.2 ? [0, 0] : [x / shrink, -y / shrink];
      knob.style.setProperty('--x', `${(x / shrink) * STICK_SIZE}px`);
      knob.style.setProperty('--y', `${(y / shrink) * STICK_SIZE}px`);
    } else if (e.pointerId === look?.id) {
      onLook(e.clientX - look.x, e.clientY - look.y);
      look = { id: look.id, x: e.clientX, y: e.clientY };
    }
  }
  function onPointerEnd(e: PointerEvent) {
    if (e.pointerType === 'mouse') beamMouse = false;
    if (e.pointerId === thumb?.id) endThumb();
    if (e.pointerId === look?.id) look = null;
  }

  function onBeamDown(e: PointerEvent) {
    e.preventDefault();
    usingPad = false;
    beamTouch = { id: e.pointerId, x: e.clientX, y: e.clientY };
    beamButton.setPointerCapture(e.pointerId);
  }
  function onBeamMove(e: PointerEvent) {
    if (e.pointerId !== beamTouch?.id) return;
    onLook(e.clientX - beamTouch.x, e.clientY - beamTouch.y);
    beamTouch = { id: beamTouch.id, x: e.clientX, y: e.clientY };
  }
  function onBeamEnd(e: PointerEvent) {
    if (e.pointerId === beamTouch?.id) beamTouch = null;
  }

  const onLockChange = () => {
    look = null;
    if (!isLocked()) beamMouse = false;
  };
  const onLockError = () => { canLock = false; };
  const noMenu = (e: Event) => e.preventDefault();

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', letGo);
  document.addEventListener('pointerlockchange', onLockChange);
  document.addEventListener('pointerlockerror', onLockError);
  area.addEventListener('pointerdown', onPointerDown);
  area.addEventListener('pointermove', onPointerMove);
  area.addEventListener('pointerup', onPointerEnd);
  area.addEventListener('pointercancel', onPointerEnd);
  area.addEventListener('contextmenu', noMenu);
  beamButton.addEventListener('pointerdown', onBeamDown);
  beamButton.addEventListener('pointermove', onBeamMove);
  beamButton.addEventListener('pointerup', onBeamEnd);
  beamButton.addEventListener('pointercancel', onBeamEnd);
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
    get beam() {
      return beamKey || beamMouse || beamTouch !== null || isBeaming(padState);
    },
    get pad() {
      return usingPad;
    },
    get locked() {
      return isLocked();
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
      for (const press of newPresses(before, padState.down)) onPress(press);
    },
    unlock() {
      if (isLocked()) document.exitPointerLock();
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', letGo);
      document.removeEventListener('pointerlockchange', onLockChange);
      document.removeEventListener('pointerlockerror', onLockError);
      if (isLocked()) document.exitPointerLock();
      // The area's and the button's own listeners go away with them.
    },
  };
}
