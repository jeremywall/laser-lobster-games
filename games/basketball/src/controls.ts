/**
 * Keyboard, touch and game controllers, joined into one set of controls.
 *
 * - Keyboard: WASD or arrows move, Shift sprints, Space or J shoots (hold) or jumps, K or E
 *   passes or steals, L spins, Q switches. The mouse's place on the game nudges the camera.
 * - Touch: a joystick appears where the left half is touched. Tap twice and hold it to sprint;
 *   a quick swipe on it spins. The Shoot and Pass buttons change to Jump and Steal on defense.
 * - Controllers: see gamepad.ts. Read once a frame, in `update`.
 *
 * Moves are on screen: x right, y up (away from the camera).
 */
import { AT_REST, BUTTON, isActive, padPresses, readPads } from './gamepad.ts';
import type { PadState } from './gamepad.ts';

export type Press = 'primaryDown' | 'primaryUp' | 'secondary' | 'spin' | 'switch';

export interface Controls {
  readonly move: [number, number];
  readonly sprint: boolean;
  /** Camera nudge, -1 to 1 each way. */
  readonly look: [number, number];
  /** Whether a controller was the last thing used. */
  readonly pad: boolean;
  /** Whether the touch controls are in use. */
  readonly touch: boolean;
  /** Reads controllers. `holding` says whether R2 should shoot (it does nothing without the ball). */
  update(dt: number, holding: boolean): void;
  destroy(): void;
}

/** A second touch this soon after letting go of the joystick sprints, while held. */
export const DOUBLE_TAP_MS = 350;
/** The joystick's reach in pixels, and a swipe: this far within SWIPE_MS. */
export const STICK_PX = 56;
export const SWIPE_PX = 60;
export const SWIPE_MS = 130;

const MOVE_KEYS: Record<string, [number, number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createControls(
  surface: HTMLElement,
  ui: { stick: HTMLElement; knob: HTMLElement; primary: HTMLElement; secondary: HTMLElement },
  onPress: (p: Press) => void,
  onTouchChange: (touch: boolean) => void,
): Controls {
  const held = new Set<string>();
  let padState: PadState = AT_REST;
  let usingPad = false;
  let touch = window.matchMedia('(pointer: coarse)').matches;
  let l3Sprint = false;
  let primaryKey = false;
  let look: [number, number] = [0, 0];
  const setTouch = (on: boolean) => {
    if (touch === on) return;
    touch = on;
    onTouchChange(on);
  };

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    usingPad = false;
    setTouch(false);
    if (e.code in MOVE_KEYS || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      held.add(e.code);
      e.preventDefault();
      return;
    }
    if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return;
    if (e.repeat) {
      if (['Space', 'KeyJ', 'KeyK', 'KeyE', 'KeyL', 'KeyQ'].includes(e.code)) e.preventDefault();
      return;
    }
    if (e.code === 'Space' || e.code === 'KeyJ') {
      e.preventDefault();
      if (!primaryKey) onPress('primaryDown');
      primaryKey = true;
    } else if (e.code === 'KeyK' || e.code === 'KeyE') {
      onPress('secondary');
    } else if (e.code === 'KeyL') {
      onPress('spin');
    } else if (e.code === 'KeyQ') {
      onPress('switch');
    }
  }
  function onKeyUp(e: KeyboardEvent) {
    held.delete(e.code);
    if ((e.code === 'Space' || e.code === 'KeyJ') && primaryKey) {
      primaryKey = false;
      onPress('primaryUp');
    }
  }
  /** Letting go while the window is in the background never reaches us. */
  function letGo() {
    held.clear();
    padState = AT_REST;
    if (primaryKey || primaryTouch) onPress('primaryUp');
    primaryKey = false;
    primaryTouch = false;
    stickId = null;
  }

  // --- The mouse nudges the camera ---
  function onMouse(e: PointerEvent) {
    if (e.pointerType !== 'mouse') return;
    usingPad = false;
    const r = surface.getBoundingClientRect();
    look = [((e.clientX - r.left) / r.width - 0.5) * 2, -((e.clientY - r.top) / r.height - 0.5) * 2];
  }

  // --- Touch joystick ---
  let stickId: number | null = null;
  let stickAt: [number, number] = [0, 0];
  let stickMove: [number, number] = [0, 0];
  let stickSprint = false;
  let lastStickUp = -Infinity;
  let trail: { x: number; y: number; t: number }[] = [];
  let spunAt = -Infinity;
  function onDown(e: PointerEvent) {
    if (e.pointerType !== 'touch') return;
    setTouch(true);
    usingPad = false;
    const r = surface.getBoundingClientRect();
    if (stickId !== null || e.clientX - r.left > r.width / 2) return;
    if (e.target instanceof HTMLButtonElement) return;
    stickId = e.pointerId;
    stickAt = [e.clientX, e.clientY];
    stickMove = [0, 0];
    stickSprint = e.timeStamp - lastStickUp < DOUBLE_TAP_MS;
    trail = [{ x: e.clientX, y: e.clientY, t: e.timeStamp }];
    ui.stick.hidden = false;
    ui.stick.style.left = `${e.clientX - r.left}px`;
    ui.stick.style.top = `${e.clientY - r.top}px`;
    ui.knob.style.transform = 'translate(-50%, -50%)';
    e.preventDefault();
  }
  function onMove(e: PointerEvent) {
    if (e.pointerId !== stickId) return;
    let dx = e.clientX - stickAt[0];
    let dy = e.clientY - stickAt[1];
    const d = Math.hypot(dx, dy);
    if (d > STICK_PX) {
      dx *= STICK_PX / d;
      dy *= STICK_PX / d;
    }
    stickMove = [dx / STICK_PX, -dy / STICK_PX];
    if (Math.hypot(...stickMove) < 0.15) stickMove = [0, 0];
    ui.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    // A quick flick spins.
    trail.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    while (trail.length > 1 && e.timeStamp - trail[0]!.t > SWIPE_MS) trail.shift();
    const first = trail[0]!;
    if (Math.hypot(e.clientX - first.x, e.clientY - first.y) > SWIPE_PX && e.timeStamp - spunAt > 500) {
      spunAt = e.timeStamp;
      onPress('spin');
    }
  }
  function onUp(e: PointerEvent) {
    if (e.pointerId !== stickId) return;
    stickId = null;
    stickMove = [0, 0];
    stickSprint = false;
    lastStickUp = e.timeStamp;
    ui.stick.hidden = true;
  }

  // --- Touch buttons ---
  let primaryTouch = false;
  const primaryDown = (e: PointerEvent) => {
    e.preventDefault();
    setTouch(e.pointerType === 'touch' || touch);
    primaryTouch = true;
    ui.primary.setPointerCapture?.(e.pointerId);
    onPress('primaryDown');
  };
  const primaryUp = () => {
    if (!primaryTouch) return;
    primaryTouch = false;
    onPress('primaryUp');
  };
  const secondaryDown = (e: PointerEvent) => {
    e.preventDefault();
    onPress('secondary');
  };
  ui.primary.addEventListener('pointerdown', primaryDown);
  ui.primary.addEventListener('pointerup', primaryUp);
  ui.primary.addEventListener('pointercancel', primaryUp);
  ui.primary.addEventListener('lostpointercapture', primaryUp);
  ui.secondary.addEventListener('pointerdown', secondaryDown);

  surface.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  surface.addEventListener('pointermove', onMouse);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', letGo);

  const keyMove = (): [number, number] => {
    let x = 0;
    let y = 0;
    for (const code of held) {
      const m = MOVE_KEYS[code];
      if (m) {
        x += m[0];
        y += m[1];
      }
    }
    const size = Math.hypot(x, y);
    return size > 0 ? [x / size, y / size] : [0, 0];
  };

  return {
    get move(): [number, number] {
      const k = keyMove();
      if (k[0] !== 0 || k[1] !== 0) return k;
      if (stickId !== null) return stickMove;
      return padState.move;
    },
    get sprint() {
      return held.has('ShiftLeft') || held.has('ShiftRight') || stickSprint || padState.down.has(BUTTON.l2) || l3Sprint;
    },
    get look(): [number, number] {
      return usingPad ? padState.look : touch ? [0, 0] : look;
    },
    get pad() {
      return usingPad;
    },
    get touch() {
      return touch;
    },
    update(_dt: number, holding: boolean) {
      let pads: (Gamepad | null)[] = [];
      // Browsers only offer controllers to secure (https or localhost) pages; elsewhere this is missing or throws.
      try { pads = navigator.getGamepads?.() ?? []; } catch { /* No controllers here. */ }
      const before = padState.down;
      padState = readPads([...pads]);
      if (isActive(padState)) {
        usingPad = true;
        setTouch(false);
      }
      for (const p of padPresses(before, padState.down)) {
        if (p === 'sprintClick') l3Sprint = true;
        else if (p === 'shootDown') {
          if (holding) onPress('primaryDown');
        } else if (p === 'shootUp') onPress('primaryUp');
        else onPress(p);
      }
      if (Math.hypot(...padState.move) < 0.2) l3Sprint = false;
    },
    destroy() {
      ui.primary.removeEventListener('pointerdown', primaryDown);
      ui.primary.removeEventListener('pointerup', primaryUp);
      ui.primary.removeEventListener('pointercancel', primaryUp);
      ui.primary.removeEventListener('lostpointercapture', primaryUp);
      ui.secondary.removeEventListener('pointerdown', secondaryDown);
      surface.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      surface.removeEventListener('pointermove', onMouse);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', letGo);
    },
  };
}
