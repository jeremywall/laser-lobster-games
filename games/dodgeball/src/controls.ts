/**
 * Keyboard and mouse, touch and game controllers, joined into one set of controls.
 *
 * - Keyboard: WASD or arrows move, Space throws (hold to charge), E catches, Shift dodges the way
 *   you're moving, C or Ctrl ducks while held, Q glances back while held. The mouse aims; its left
 *   button throws and its right button catches.
 * - Touch: a joystick appears where the left half is touched. A quick sideways swipe on the right
 *   half dodges. Buttons: Throw (hold to charge), Catch, Duck (hold) and Behind (hold). Throws
 *   auto-aim.
 * - Controllers: see gamepad.ts. Read once a frame, in `update`.
 *
 * Moves are on screen: x right, y up (away from the camera).
 */
import { AT_REST, BUTTON, isActive, padPresses, readPads, stickAim } from './gamepad.ts';
import type { PadState } from './gamepad.ts';

/** `dir` on a dodge: which way on screen (-1 left, 1 right, 0 for whichever). */
export type Press = { kind: 'throwDown' | 'throwUp' | 'catch' | 'quality' } | { kind: 'dodge'; dir: number };

export interface Controls {
  readonly move: [number, number];
  /** Where the mouse is over the game, in pixels from its top left, once it has moved; else null. */
  readonly mouse: [number, number] | null;
  /** The right stick's aim on screen, while it's pushed; else null. */
  readonly stick: [number, number] | null;
  readonly duck: boolean;
  /** Glancing back at your own half. */
  readonly glance: boolean;
  /** Whether a controller was the last thing used. */
  readonly pad: boolean;
  /** Whether the touch controls are in use. */
  readonly touch: boolean;
  /** Reads controllers. */
  update(): void;
  destroy(): void;
}

/** The joystick's reach in pixels, and a dodge swipe: this far sideways within SWIPE_MS. */
export const STICK_PX = 56;
export const SWIPE_PX = 50;
export const SWIPE_MS = 200;

const MOVE_KEYS: Record<string, [number, number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
const DUCK_KEYS = new Set(['KeyC', 'ControlLeft', 'ControlRight']);

export interface TouchButtons {
  stick: HTMLElement;
  knob: HTMLElement;
  throwButton: HTMLElement;
  catchButton: HTMLElement;
  duckButton: HTMLElement;
  behindButton: HTMLElement;
}

export function createControls(
  surface: HTMLElement, ui: TouchButtons, onPress: (p: Press) => void, onTouchChange: (touch: boolean) => void,
): Controls {
  const held = new Set<string>();
  let padState: PadState = AT_REST;
  let usingPad = false;
  let touch = window.matchMedia('(pointer: coarse)').matches;
  let throwKey = false;
  let throwMouse = false;
  let mouse: [number, number] | null = null;
  const setTouch = (on: boolean) => {
    if (touch === on) return;
    touch = on;
    onTouchChange(on);
  };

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

  function onKeyDown(e: KeyboardEvent) {
    // Ctrl is a key of its own here (duck), so only skip shortcuts with the others.
    if (e.metaKey || e.altKey) return;
    if (e.ctrlKey && !DUCK_KEYS.has(e.code)) return;
    usingPad = false;
    setTouch(false);
    if (e.code in MOVE_KEYS || DUCK_KEYS.has(e.code) || e.code === 'KeyQ') {
      held.add(e.code);
      e.preventDefault();
      return;
    }
    if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return;
    if (e.repeat) {
      if (['Space', 'KeyE', 'ShiftLeft', 'ShiftRight'].includes(e.code)) e.preventDefault();
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      if (!throwKey) onPress({ kind: 'throwDown' });
      throwKey = true;
    } else if (e.code === 'KeyE') {
      onPress({ kind: 'catch' });
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      e.preventDefault();
      onPress({ kind: 'dodge', dir: Math.sign(keyMove()[0]) });
    }
  }
  function onKeyUp(e: KeyboardEvent) {
    held.delete(e.code);
    if (e.code === 'Space' && throwKey) {
      throwKey = false;
      onPress({ kind: 'throwUp' });
    }
  }
  /** Letting go while the window is in the background never reaches us. */
  function letGo() {
    held.clear();
    padState = AT_REST;
    if (throwKey || throwMouse || throwTouch) onPress({ kind: 'throwUp' });
    throwKey = throwMouse = throwTouch = false;
    stickId = null;
    duckTouch = behindTouch = false;
  }

  // --- The mouse aims, throws (left) and catches (right) ---
  function onMouseMove(e: PointerEvent) {
    if (e.pointerType !== 'mouse') return;
    usingPad = false;
    const r = surface.getBoundingClientRect();
    mouse = [e.clientX - r.left, e.clientY - r.top];
  }
  function onMouseDown(e: PointerEvent) {
    if (e.pointerType !== 'mouse' || e.target instanceof HTMLButtonElement) return;
    usingPad = false;
    setTouch(false);
    onMouseMove(e);
    if (e.button === 0) {
      if (!throwMouse) onPress({ kind: 'throwDown' });
      throwMouse = true;
      surface.setPointerCapture?.(e.pointerId);
    } else if (e.button === 2) {
      onPress({ kind: 'catch' });
    }
    e.preventDefault();
  }
  function onMouseUp(e: PointerEvent) {
    if (e.pointerType !== 'mouse' || e.button !== 0 || !throwMouse) return;
    throwMouse = false;
    onPress({ kind: 'throwUp' });
  }
  const noMenu = (e: Event) => e.preventDefault();

  // --- Touch: the joystick on the left, swipes on the right ---
  let stickId: number | null = null;
  let stickAt: [number, number] = [0, 0];
  let stickMove: [number, number] = [0, 0];
  const swipes = new Map<number, { x: number; y: number; t: number; done: boolean }>();
  function onTouchDown(e: PointerEvent) {
    if (e.pointerType !== 'touch') return;
    setTouch(true);
    usingPad = false;
    if (e.target instanceof HTMLButtonElement) return;
    const r = surface.getBoundingClientRect();
    if (e.clientX - r.left > r.width / 2) {
      swipes.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp, done: false });
      e.preventDefault();
      return;
    }
    if (stickId !== null) return;
    stickId = e.pointerId;
    stickAt = [e.clientX, e.clientY];
    stickMove = [0, 0];
    ui.stick.hidden = false;
    ui.stick.style.left = `${e.clientX - r.left}px`;
    ui.stick.style.top = `${e.clientY - r.top}px`;
    ui.knob.style.transform = 'translate(-50%, -50%)';
    e.preventDefault();
  }
  function onTouchMove(e: PointerEvent) {
    const swipe = swipes.get(e.pointerId);
    if (swipe) {
      const dx = e.clientX - swipe.x;
      if (!swipe.done && Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(e.clientY - swipe.y) && e.timeStamp - swipe.t < SWIPE_MS) {
        swipe.done = true;
        onPress({ kind: 'dodge', dir: Math.sign(dx) });
      }
      return;
    }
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
  }
  function onTouchUp(e: PointerEvent) {
    swipes.delete(e.pointerId);
    if (e.pointerId !== stickId) return;
    stickId = null;
    stickMove = [0, 0];
    ui.stick.hidden = true;
  }

  // --- Touch buttons ---
  let throwTouch = false;
  let duckTouch = false;
  let behindTouch = false;
  const hold = (button: HTMLElement, down: () => void, up: () => void) => {
    const onDown = (e: PointerEvent) => {
      e.preventDefault();
      setTouch(e.pointerType === 'touch' || touch);
      button.setPointerCapture?.(e.pointerId);
      down();
    };
    button.addEventListener('pointerdown', onDown);
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) button.addEventListener(name, up);
    return () => {
      button.removeEventListener('pointerdown', onDown);
      for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) button.removeEventListener(name, up);
    };
  };
  const unhook = [
    hold(ui.throwButton, () => {
      throwTouch = true;
      onPress({ kind: 'throwDown' });
    }, () => {
      if (!throwTouch) return;
      throwTouch = false;
      onPress({ kind: 'throwUp' });
    }),
    hold(ui.catchButton, () => onPress({ kind: 'catch' }), () => {}),
    hold(ui.duckButton, () => { duckTouch = true; }, () => { duckTouch = false; }),
    hold(ui.behindButton, () => { behindTouch = true; }, () => { behindTouch = false; }),
  ];

  const onPointerDown = (e: PointerEvent) => (e.pointerType === 'mouse' ? onMouseDown(e) : onTouchDown(e));
  const onPointerMove = (e: PointerEvent) => (e.pointerType === 'mouse' ? onMouseMove(e) : onTouchMove(e));
  const onPointerUp = (e: PointerEvent) => (e.pointerType === 'mouse' ? onMouseUp(e) : onTouchUp(e));
  surface.addEventListener('pointerdown', onPointerDown);
  surface.addEventListener('contextmenu', noMenu);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', letGo);

  return {
    get move(): [number, number] {
      const k = keyMove();
      if (k[0] !== 0 || k[1] !== 0) return k;
      if (stickId !== null) return stickMove;
      return padState.move;
    },
    get mouse() {
      return usingPad || touch ? null : mouse;
    },
    get stick() {
      return usingPad ? stickAim(padState) : null;
    },
    get duck() {
      return [...DUCK_KEYS].some((k) => held.has(k)) || duckTouch || padState.down.has(BUTTON.cross);
    },
    get glance() {
      return held.has('KeyQ') || behindTouch || padState.down.has(BUTTON.r3);
    },
    get pad() {
      return usingPad;
    },
    get touch() {
      return touch;
    },
    update() {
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
        if (p === 'dodge') onPress({ kind: 'dodge', dir: Math.sign(padState.move[0]) });
        else onPress({ kind: p });
      }
    },
    destroy() {
      for (const u of unhook) u();
      surface.removeEventListener('pointerdown', onPointerDown);
      surface.removeEventListener('contextmenu', noMenu);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', letGo);
    },
  };
}
