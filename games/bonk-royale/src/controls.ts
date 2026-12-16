/**
 * Keys, mouse, and touch.
 *
 * - **Mouse:** click the game to lock the pointer, then move to aim and hold the button to fire.
 *   The right button zooms. Escape lets go of the pointer.
 * - **Touch:** dragging on the left half is a joystick that appears under your thumb, and
 *   dragging anywhere else aims. Fire, Jump, and Swap are buttons on screen.
 */

/** A number picks that weapon slot. `reload` does nothing but make a joke. */
export type Press = 'jump' | 'next' | 'prev' | 'reload' | number;

export interface Controls {
  /** [right, forward]. Each part is -1 to 1, and the whole is never longer than 1. */
  readonly stick: [number, number];
  readonly firing: boolean;
  readonly zooming: boolean;
  /** Whether the mouse pointer is locked to the game. */
  readonly locked: boolean;
  /** For the on-screen Fire button. */
  setTouchFire(on: boolean): void;
  destroy(): void;
}

const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, 1], KeyW: [0, 1],
  ArrowDown: [0, -1], KeyS: [0, -1],
};
const PRESSES: Record<string, Press> = {
  Space: 'jump', KeyQ: 'prev', KeyE: 'next', KeyR: 'reload',
  Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4,
};
const FIRE_KEYS = new Set(['KeyF', 'Enter', 'NumpadEnter']);
const STICK_SIZE = 48;

export function createControls(
  area: HTMLElement,
  knob: HTMLElement,
  onPress: (press: Press) => void,
  onLook: (dx: number, dy: number) => void,
  /** Easy controls use the keyboard alone, so the mouse never locks. */
  isEasy: () => boolean,
): Controls {
  const held = new Set<string>();
  let fireKeys = 0;
  let mouseFire = false;
  let touchFire = false;
  let zoomKey = false;
  let zoomMouse = false;
  let thumb: { id: number; x: number; y: number } | null = null;
  let thumbStick: [number, number] = [0, 0];
  let look: { id: number; x: number; y: number } | null = null;
  /** Some browsers refuse to lock the pointer. Then dragging aims instead. */
  let canLock = 'requestPointerLock' in area;

  const isLocked = () => document.pointerLockElement === area;

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Space and Enter on a button press that button instead.
    if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return;
    if (e.code in KEYS) {
      held.add(e.code);
      e.preventDefault();
    } else if (FIRE_KEYS.has(e.code)) {
      e.preventDefault();
      if (!e.repeat) held.add(e.code);
      fireKeys = [...held].filter((c) => FIRE_KEYS.has(c)).length;
    } else if (e.code === 'KeyZ') {
      zoomKey = true;
    } else if (e.code in PRESSES) {
      e.preventDefault();
      if (!e.repeat) onPress(PRESSES[e.code]!);
    }
  }
  function onKeyUp(e: KeyboardEvent) {
    held.delete(e.code);
    fireKeys = [...held].filter((c) => FIRE_KEYS.has(c)).length;
    if (e.code === 'KeyZ') zoomKey = false;
  }

  function endThumb() {
    thumb = null;
    thumbStick = [0, 0];
    knob.hidden = true;
  }
  /** Letting go while the window is in the background never reaches us. */
  function letGo() {
    held.clear();
    fireKeys = 0;
    mouseFire = touchFire = zoomKey = zoomMouse = false;
    endThumb();
    look = null;
  }

  /**
   * Browsers send pointerdown and pointerup only for the first button pressed and the last one
   * let go. Pressing fire while already holding zoom arrives as a pointermove, so read which
   * buttons are held from every mouse event.
   */
  function readButtons(e: PointerEvent) {
    mouseFire = (e.buttons & 1) !== 0;
    zoomMouse = (e.buttons & 2) !== 0;
  }

  function onPointerDown(e: PointerEvent) {
    if ((e.target as Element).closest('button')) return;
    if (e.pointerType === 'mouse') {
      if (isEasy()) return;
      if (isLocked()) {
        readButtons(e);
        return;
      }
      if (e.button !== 0) return;
      if (canLock) {
        area.requestPointerLock()?.catch?.(() => { canLock = false; });
        return;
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
    area.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: PointerEvent) {
    if (isLocked() && e.pointerType === 'mouse') {
      readButtons(e);
      onLook(e.movementX, e.movementY);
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
    if (e.pointerType === 'mouse') {
      if (isLocked()) readButtons(e);
      else mouseFire = zoomMouse = false;
    }
    if (e.pointerId === thumb?.id) endThumb();
    if (e.pointerId === look?.id) look = null;
  }
  const onLockChange = () => {
    if (!isLocked()) mouseFire = zoomMouse = false;
  };
  const onLockError = () => { canLock = false; };
  const noMenu = (e: Event) => e.preventDefault();
  function onWheel(e: WheelEvent) {
    if (!isLocked()) return;
    e.preventDefault();
    if (Math.abs(e.deltaY) > 4) onPress(e.deltaY > 0 ? 'next' : 'prev');
  }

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
  area.addEventListener('wheel', onWheel, { passive: false });
  knob.hidden = true;

  return {
    get stick(): [number, number] {
      if (thumb) return thumbStick;
      let x = 0;
      let y = 0;
      for (const code of held) {
        if (!(code in KEYS)) continue;
        x += KEYS[code]![0];
        y += KEYS[code]![1];
      }
      x = Math.sign(x);
      y = Math.sign(y);
      const length = Math.hypot(x, y) || 1;
      return [x / length, y / length];
    },
    get firing() {
      return fireKeys > 0 || mouseFire || touchFire;
    },
    get zooming() {
      return zoomKey || zoomMouse;
    },
    get locked() {
      return isLocked();
    },
    setTouchFire(on) {
      touchFire = on;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', letGo);
      document.removeEventListener('pointerlockchange', onLockChange);
      document.removeEventListener('pointerlockerror', onLockError);
      if (isLocked()) document.exitPointerLock();
      // The area's own listeners go away with it.
    },
  };
}
