/**
 * Gathers every device into one Intent each frame: keyboard, mouse, touch and game controllers.
 * It also keeps what each device is doing right now, for the readout panel.
 */
import { BUTTON, isActive, pressed, readPads, stickLook } from './pad.ts';
import type { PadLike, PadState } from './pad.ts';
import { idle } from './world.ts';
import type { Intent } from './world.ts';

export type Device = 'keyboard' | 'mouse' | 'touch' | 'gamepad';

/** The move stick drawn where a left thumb lands, in CSS pixels on the canvas. */
export interface TouchStick { id: number; x0: number; y0: number; x: number; y: number }

/** How far the touch move stick goes, in CSS pixels. */
export const STICK_RADIUS = 60;
/** How far you turn per CSS pixel the mouse or a finger moves, radians. */
export const LOOK = { mouse: 0.0025, touch: 0.006 };
/** How fast keyboard steering moves toward full lock and back, per second. */
export const KEY_STEER_RATE = 6;

/** Keys the game uses, whose browser default (scrolling, mostly) is turned off. */
const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'ShiftLeft', 'ShiftRight', 'KeyQ', 'KeyE', 'KeyF', 'KeyV', 'Digit1', 'Digit2',
]);

export type ButtonName = 'fire' | 'jump' | 'scope' | 'swap' | 'car' | 'view' | 'handbrake';

export interface RawPad {
  index: number;
  id: string;
  mapping: string;
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value: number }[];
}

export interface MouseState {
  x: number; y: number; inside: boolean; buttons: number; wheel: number; wheelAt: number;
  /** Whether the pointer is locked to the game, and whether the browser gave raw (unaccelerated) movement. */
  locked: boolean; raw: boolean;
  /** Movement since the readout last looked, in pixels. */
  moved: [number, number];
}

export interface Inputs {
  /** The Intent for this frame. `zoom` is under 1 while scoped, to slow looking to match. */
  read(dt: number, inCar: boolean, zoom: number): Intent;
  last: Device | null;
  /** Keys held, as the browser names them. */
  keys: Map<string, string>;
  mouse: MouseState;
  /** The move stick, while a left thumb is down. */
  stick: TouchStick | null;
  /** Every finger on the screen, including ones on the buttons. */
  fingers: Map<number, { x: number; y: number }>;
  pads: RawPad[];
  /** Controllers need a secure (https or localhost) page; elsewhere the browser hides them. */
  padsSupported: boolean;
  /** The touch scope toggle. */
  touchScope: boolean;
  /** The on-screen buttons, by name, that are held. */
  touchHeld: Set<ButtonName>;
  padState: PadState;
  /** Clicking the left stick sprints until you stop heading forward. */
  padSprint: boolean;
  /** Asks for the mouse pointer to be locked to the game, as clicking the view does. */
  lock(): void;
  rumble(strong: number, weak: number, ms: number): void;
  destroy(): void;
}

/** Keeps a pointer's moves coming here even off the edge. Some pointers can't be captured; that's fine. */
function capture(node: Element, id: number) {
  try {
    node.setPointerCapture(id);
  } catch { /* Already gone. */ }
}

export function createInputs(canvas: HTMLCanvasElement, buttons: Record<ButtonName, HTMLElement>): Inputs {
  const keys = new Map<string, string>();
  const mouse: MouseState = { x: 0, y: 0, inside: false, buttons: 0, wheel: 0, wheelAt: 0, locked: false, raw: false, moved: [0, 0] };
  const fingers = new Map<number, { x: number; y: number }>();
  /** Fingers dragging to look (on the right half, or on the fire button), and where each was last. */
  const lookers = new Map<number, { x: number; y: number }>();
  const touchHeld = new Set<ButtonName>();
  let padState = readPads([]);
  let livePads: (Gamepad | null)[] = [];
  let queuedWeapon: Intent['weapon'] = null;
  let queuedCar = false;
  let queuedView = false;
  let keySteer = 0;
  /** Look movement since the last frame, in pixels. */
  const mouseLook: [number, number] = [0, 0];
  const touchLook: [number, number] = [0, 0];

  const inputs: Inputs = {
    read, last: null, keys, mouse, stick: null, fingers, pads: [], padsSupported: 'getGamepads' in navigator,
    touchScope: false, touchHeld, padState, padSprint: false, lock, rumble, destroy,
  };
  const use = (d: Device) => { inputs.last = d; };
  const held = (...codes: string[]) => codes.some((c) => keys.has(c));

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Space and Enter on a button (such as End game) press that button instead.
    if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return;
    use('keyboard');
    keys.set(e.code, e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key);
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'KeyQ') queuedWeapon = 'swap';
    if (e.code === 'Digit1') queuedWeapon = 'mg';
    if (e.code === 'Digit2') queuedWeapon = 'sniper';
    if (e.code === 'KeyE' || e.code === 'KeyF') queuedCar = true;
    if (e.code === 'KeyV') queuedView = true;
  }
  const onKeyUp = (e: KeyboardEvent) => { keys.delete(e.code); };
  /** Letting go while the window is in the background never reaches us. */
  function letGo() {
    keys.clear();
    mouse.buttons = 0;
    inputs.stick = null;
    lookers.clear();
    fingers.clear();
    touchHeld.clear();
  }

  /** Locks the mouse to the game, asking for raw movement where the browser offers it. */
  function lock() {
    if (document.pointerLockElement === canvas || !canvas.requestPointerLock) return;
    const ask = canvas.requestPointerLock as (options?: { unadjustedMovement?: boolean }) => Promise<void> | void;
    const plain = () => {
      try {
        mouse.raw = false;
        const p = ask.call(canvas);
        if (p) p.catch(() => {});
      } catch { /* Not allowed here; dragging still looks. */ }
    };
    try {
      const p = ask.call(canvas, { unadjustedMovement: true });
      if (p) p.then(() => { mouse.raw = true; }, plain);
    } catch {
      plain();
    }
  }
  const onLockChange = () => {
    mouse.locked = document.pointerLockElement === canvas;
    if (!mouse.locked) mouse.raw = false;
  };

  const local = (e: PointerEvent | WheelEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const isTouch = (e: PointerEvent) => e.pointerType === 'touch' || e.pointerType === 'pen';

  function onPointerDown(e: PointerEvent) {
    e.preventDefault();
    const at = local(e);
    if (isTouch(e)) {
      use('touch');
      capture(canvas, e.pointerId);
      fingers.set(e.pointerId, at);
      // Left half: a move stick where the thumb lands. Right half: drag to look.
      if (at.x < canvas.clientWidth / 2) {
        if (!inputs.stick) inputs.stick = { id: e.pointerId, x0: at.x, y0: at.y, x: at.x, y: at.y };
      } else {
        lookers.set(e.pointerId, at);
      }
      return;
    }
    use('mouse');
    capture(canvas, e.pointerId);
    Object.assign(mouse, at, { inside: true, buttons: e.buttons });
    lock();
  }
  function onPointerMove(e: PointerEvent) {
    const at = local(e);
    if (isTouch(e)) {
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, at);
      if (inputs.stick?.id === e.pointerId) Object.assign(inputs.stick, at);
      const was = lookers.get(e.pointerId);
      if (was) {
        touchLook[0] += at.x - was.x;
        touchLook[1] += at.y - was.y;
        lookers.set(e.pointerId, at);
      }
      return;
    }
    // Locked, the mouse looks; otherwise it looks while a button is held.
    if (mouse.locked || e.buttons) {
      mouseLook[0] += e.movementX;
      mouseLook[1] += e.movementY;
      mouse.moved[0] += e.movementX;
      mouse.moved[1] += e.movementY;
      if (e.movementX || e.movementY) use('mouse');
    }
    if (!mouse.locked) Object.assign(mouse, at, { inside: true });
    mouse.buttons = e.buttons;
  }
  function onPointerUp(e: PointerEvent) {
    if (isTouch(e)) {
      fingers.delete(e.pointerId);
      lookers.delete(e.pointerId);
      if (inputs.stick?.id === e.pointerId) inputs.stick = null;
      return;
    }
    mouse.buttons = e.buttons;
  }
  const onPointerLeave = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && !mouse.buttons && !mouse.locked) mouse.inside = false;
  };
  function onWheel(e: WheelEvent) {
    e.preventDefault();
    if (e.deltaY === 0) return;
    use('mouse');
    mouse.wheel = Math.sign(e.deltaY);
    mouse.wheelAt = performance.now();
    queuedWeapon = 'swap';
  }
  const noMenu = (e: Event) => e.preventDefault();

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', noMenu);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', letGo);
  document.addEventListener('pointerlockchange', onLockChange);

  // The on-screen buttons. Fire, jump and the handbrake are held; dragging on fire also looks.
  const buttonCleanups = (Object.entries(buttons) as [ButtonName, HTMLElement][]).map(([name, node]) => {
    const down = (e: PointerEvent) => {
      e.preventDefault();
      use(e.pointerType === 'mouse' ? 'mouse' : 'touch');
      const at = local(e);
      fingers.set(e.pointerId, at);
      touchHeld.add(name);
      capture(node, e.pointerId);
      if (name === 'fire') lookers.set(e.pointerId, at);
      if (name === 'swap') queuedWeapon = 'swap';
      if (name === 'car') queuedCar = true;
      if (name === 'view') queuedView = true;
      if (name === 'scope') inputs.touchScope = !inputs.touchScope;
    };
    const move = (e: PointerEvent) => {
      if (!fingers.has(e.pointerId)) return;
      const at = local(e);
      fingers.set(e.pointerId, at);
      const was = lookers.get(e.pointerId);
      if (was) {
        touchLook[0] += at.x - was.x;
        touchLook[1] += at.y - was.y;
        lookers.set(e.pointerId, at);
      }
    };
    const up = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
      lookers.delete(e.pointerId);
      touchHeld.delete(name);
    };
    node.addEventListener('pointerdown', down);
    node.addEventListener('pointermove', move);
    node.addEventListener('pointerup', up);
    node.addEventListener('pointercancel', up);
    node.addEventListener('contextmenu', noMenu);
    return () => {
      node.removeEventListener('pointerdown', down);
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerup', up);
      node.removeEventListener('pointercancel', up);
      node.removeEventListener('contextmenu', noMenu);
    };
  });

  /** The move stick's push, -1 to 1 each way, capped to the ring. */
  function stick(): [number, number] {
    const s = inputs.stick;
    if (!s) return [0, 0];
    const dx = (s.x - s.x0) / STICK_RADIUS;
    const dy = (s.y - s.y0) / STICK_RADIUS;
    const size = Math.hypot(dx, dy);
    return size > 1 ? [dx / size, dy / size] : [dx, dy];
  }

  function readControllers() {
    try {
      livePads = [...(navigator.getGamepads?.() ?? [])];
    } catch {
      livePads = [];
    }
    inputs.pads = livePads.filter((p): p is Gamepad => !!p).map((p) => ({
      index: p.index, id: p.id, mapping: p.mapping, axes: p.axes, buttons: p.buttons,
    }));
    const before = padState.down;
    padState = readPads(livePads as (PadLike | null)[]);
    inputs.padState = padState;
    if (isActive(padState)) use('gamepad');
    if (pressed(before, padState.down, BUTTON.x)) queuedWeapon = 'swap';
    if (pressed(before, padState.down, BUTTON.y)) queuedCar = true;
    if (pressed(before, padState.down, BUTTON.back)) queuedView = true;
    if (pressed(before, padState.down, BUTTON.ls)) inputs.padSprint = !inputs.padSprint;
  }

  function read(dt: number, inCar: boolean, zoom: number): Intent {
    readControllers();
    const intent = idle();
    const right = (held('KeyD', 'ArrowRight') ? 1 : 0) - (held('KeyA', 'ArrowLeft') ? 1 : 0);
    const back = (held('KeyS', 'ArrowDown') ? 1 : 0) - (held('KeyW', 'ArrowUp') ? 1 : 0);
    const moveStick = stick();

    intent.weapon = queuedWeapon;
    intent.car = queuedCar;
    intent.view = queuedView;
    queuedWeapon = null;
    queuedCar = false;
    queuedView = false;

    // Every device adds in, so whatever you pick up works without choosing it first.
    const mx = right + moveStick[0] + padState.move[0];
    const my = back + moveStick[1] + padState.move[1];
    const size = Math.hypot(mx, my);
    intent.move = size > 1 ? [mx / size, my / size] : [mx, my];

    const pad = stickLook(padState.aim, dt, zoom);
    intent.look = [
      (mouseLook[0] * LOOK.mouse + touchLook[0] * LOOK.touch) * zoom + pad[0],
      -(mouseLook[1] * LOOK.mouse + touchLook[1] * LOOK.touch) * zoom + pad[1],
    ];
    mouseLook[0] = mouseLook[1] = touchLook[0] = touchLook[1] = 0;

    intent.fire = (mouse.buttons & 1) !== 0 || padState.rt > 0.5 || padState.down.has(BUTTON.rb) || touchHeld.has('fire');
    intent.scope = (mouse.buttons & 2) !== 0 || padState.lt > 0.5 || padState.down.has(BUTTON.lb) || inputs.touchScope;
    intent.jump = held('Space') || padState.down.has(BUTTON.a) || touchHeld.has('jump');
    if (intent.move[1] > -0.3) inputs.padSprint = false;
    intent.sprint = held('ShiftLeft', 'ShiftRight') || inputs.padSprint;

    // Driving: keyboard steering eases in, so tapping makes small turns; sticks are read as they are.
    keySteer += Math.sign(right - keySteer) * Math.min(Math.abs(right - keySteer), KEY_STEER_RATE * dt);
    intent.steer = right !== 0 || keySteer !== 0 ? keySteer : moveStick[0] + padState.move[0];
    const padGas = padState.rt - padState.lt + (padState.down.has(BUTTON.a) ? 1 : 0);
    intent.gas = Math.max(-1, Math.min(1, -back + -moveStick[1] + padGas));
    intent.handbrake = held('Space') || padState.down.has(BUTTON.b) || touchHeld.has('handbrake');
    if (inCar) {
      intent.fire = false;
      intent.scope = false;
      intent.jump = false;
      intent.sprint = false;
    }
    return intent;
  }

  /** Shakes the controller (or the phone) if it can. Nothing happens on ones that can't. */
  function rumble(strong: number, weak: number, ms: number) {
    if (inputs.last === 'gamepad') {
      for (const p of livePads) {
        const actuator = (p as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, o: object) => Promise<unknown> } }) | null)?.vibrationActuator;
        actuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch(() => {});
      }
    } else if (inputs.last === 'touch' && strong >= 0.5) {
      navigator.vibrate?.(Math.min(ms, 60));
    }
  }

  function destroy() {
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    canvas.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('contextmenu', noMenu);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', letGo);
    document.removeEventListener('pointerlockchange', onLockChange);
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    buttonCleanups.forEach((fn) => fn());
  }

  return inputs;
}
