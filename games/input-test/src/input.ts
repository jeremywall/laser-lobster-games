/**
 * Gathers every device into one Intent each frame: keyboard, mouse, touch and game controllers.
 * It also keeps what each device is doing right now, for the readout panel.
 */
import { BUTTON, isActive, pressed, readPads } from './pad.ts';
import type { PadLike, PadState } from './pad.ts';
import { idle } from './world.ts';
import type { Intent } from './world.ts';

export type Device = 'keyboard' | 'mouse' | 'touch' | 'gamepad';

/** A thumb stick drawn where a finger lands: left half moves (or drives), right half aims and fires. */
export interface TouchStick {
  id: number;
  side: 'move' | 'aim';
  /** Where the finger landed and where it is now, in CSS pixels on the canvas. */
  x0: number; y0: number; x: number; y: number;
}

/** How far a touch stick goes, in CSS pixels, and how far the aim stick must be pushed to fire. */
export const STICK_RADIUS = 60;
export const FIRE_PUSH = 0.55;
/** How fast keyboard steering moves toward full lock and back, per second. */
export const KEY_STEER_RATE = 6;

/** Keys the game uses, whose browser default (scrolling, mostly) is turned off. */
const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'ShiftLeft', 'ShiftRight', 'KeyQ', 'KeyE', 'KeyF', 'Digit1', 'Digit2',
]);

export interface RawPad {
  index: number;
  id: string;
  mapping: string;
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value: number }[];
}

export interface Inputs {
  /** The Intent for this frame. `aimAt` turns a point on the canvas into a direction from the player. */
  read(dt: number, inCar: boolean, aimAt: (x: number, y: number) => [number, number]): Intent;
  last: Device | null;
  /** Keys held, as the browser names them. */
  keys: Map<string, string>;
  mouse: { x: number; y: number; inside: boolean; buttons: number; wheel: number; wheelAt: number; aiming: boolean };
  sticks: Map<number, TouchStick>;
  /** Every finger on the screen, including ones on the buttons. */
  fingers: Map<number, { x: number; y: number }>;
  pads: RawPad[];
  /** Controllers need a secure (https or localhost) page; elsewhere the browser hides them. */
  padsSupported: boolean;
  /** The touch scope toggle. */
  touchScope: boolean;
  /** The on-screen buttons, by name, that are held. */
  touchHeld: Set<string>;
  padState: PadState;
  rumble(strong: number, weak: number, ms: number): void;
  destroy(): void;
}

export function createInputs(canvas: HTMLCanvasElement, buttons: Record<'swap' | 'scope' | 'car' | 'handbrake', HTMLElement>): Inputs {
  const keys = new Map<string, string>();
  const mouse = { x: 0, y: 0, inside: false, buttons: 0, wheel: 0, wheelAt: 0, aiming: false };
  const sticks = new Map<number, TouchStick>();
  const fingers = new Map<number, { x: number; y: number }>();
  const touchHeld = new Set<string>();
  let padState = readPads([]);
  let livePads: (Gamepad | null)[] = [];
  let queuedWeapon: Intent['weapon'] = null;
  let queuedCar = false;
  let keySteer = 0;

  const inputs: Inputs = {
    read, last: null, keys, mouse, sticks, fingers, pads: [], padsSupported: 'getGamepads' in navigator,
    touchScope: false, touchHeld, padState, rumble, destroy,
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
  }
  const onKeyUp = (e: KeyboardEvent) => { keys.delete(e.code); };
  /** Letting go while the window is in the background never reaches us. */
  function letGo() {
    keys.clear();
    mouse.buttons = 0;
    sticks.clear();
    fingers.clear();
    touchHeld.clear();
  }

  const local = (e: PointerEvent | WheelEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  function onPointerDown(e: PointerEvent) {
    e.preventDefault();
    const at = local(e);
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      use('touch');
      canvas.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, at);
      const side = at.x < canvas.clientWidth / 2 ? 'move' : 'aim';
      // One stick per side; a second finger on the same side just shows up in the readout.
      if (![...sticks.values()].some((s) => s.side === side)) {
        sticks.set(e.pointerId, { id: e.pointerId, side, x0: at.x, y0: at.y, x: at.x, y: at.y });
      }
      return;
    }
    use('mouse');
    canvas.setPointerCapture(e.pointerId);
    Object.assign(mouse, at, { inside: true, buttons: e.buttons, aiming: true });
  }
  function onPointerMove(e: PointerEvent) {
    const at = local(e);
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, at);
      const s = sticks.get(e.pointerId);
      if (s) Object.assign(s, at);
      return;
    }
    // A mouse that moves takes over aiming from the sticks.
    if (Math.hypot(at.x - mouse.x, at.y - mouse.y) > 2) {
      use('mouse');
      mouse.aiming = true;
    }
    Object.assign(mouse, at, { inside: true, buttons: e.buttons });
  }
  function onPointerUp(e: PointerEvent) {
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      fingers.delete(e.pointerId);
      sticks.delete(e.pointerId);
      return;
    }
    mouse.buttons = e.buttons;
  }
  const onPointerLeave = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && !mouse.buttons) mouse.inside = false;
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

  // The on-screen buttons: swap, car and the scope toggle act once; the handbrake is held.
  const buttonCleanups = Object.entries(buttons).map(([name, node]) => {
    const down = (e: PointerEvent) => {
      e.preventDefault();
      use(e.pointerType === 'mouse' ? 'mouse' : 'touch');
      fingers.set(e.pointerId, local(e));
      touchHeld.add(name);
      node.setPointerCapture(e.pointerId);
      if (name === 'swap') queuedWeapon = 'swap';
      if (name === 'car') queuedCar = true;
      if (name === 'scope') inputs.touchScope = !inputs.touchScope;
    };
    const up = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
      touchHeld.delete(name);
    };
    node.addEventListener('pointerdown', down);
    node.addEventListener('pointerup', up);
    node.addEventListener('pointercancel', up);
    node.addEventListener('contextmenu', noMenu);
    return () => {
      node.removeEventListener('pointerdown', down);
      node.removeEventListener('pointerup', up);
      node.removeEventListener('pointercancel', up);
      node.removeEventListener('contextmenu', noMenu);
    };
  });

  /** A touch stick's push, -1 to 1 each way, capped to the ring. */
  function stick(side: TouchStick['side']): [number, number] {
    const s = [...sticks.values()].find((t) => t.side === side);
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
    if (isActive(padState)) {
      use('gamepad');
      mouse.aiming = false;
    }
    if (pressed(before, padState.down, BUTTON.x)) queuedWeapon = 'swap';
    if (pressed(before, padState.down, BUTTON.y)) queuedCar = true;
  }

  function read(dt: number, inCar: boolean, aimAt: (x: number, y: number) => [number, number]): Intent {
    readControllers();
    const intent = idle();
    const right = (held('KeyD', 'ArrowRight') ? 1 : 0) - (held('KeyA', 'ArrowLeft') ? 1 : 0);
    const down = (held('KeyS', 'ArrowDown') ? 1 : 0) - (held('KeyW', 'ArrowUp') ? 1 : 0);
    const moveStick = stick('move');
    const aimStick = stick('aim');
    const aimPush = Math.hypot(...aimStick);

    intent.weapon = queuedWeapon;
    intent.car = queuedCar;
    queuedWeapon = null;
    queuedCar = false;

    // Every device adds in, so whatever you pick up works without choosing it first.
    const mx = right + moveStick[0] + padState.move[0];
    const my = down + moveStick[1] + padState.move[1];
    const size = Math.hypot(mx, my);
    intent.move = size > 1 ? [mx / size, my / size] : [mx, my];

    if (padState.aim[0] || padState.aim[1]) intent.aim = padState.aim;
    else if (aimPush > 0.15) intent.aim = aimStick;
    else if (mouse.aiming && mouse.inside) intent.aim = aimAt(mouse.x, mouse.y);

    intent.fire = (mouse.buttons & 1) !== 0 || held('Space') || padState.rt > 0.5 || padState.down.has(BUTTON.rb) || aimPush >= FIRE_PUSH;
    intent.scope = (mouse.buttons & 2) !== 0 || held('ShiftLeft', 'ShiftRight') || padState.lt > 0.5 || padState.down.has(BUTTON.lb) || inputs.touchScope;

    // Driving: keyboard steering eases in, so tapping makes small turns; sticks are read as they are.
    keySteer += Math.sign(right - keySteer) * Math.min(Math.abs(right - keySteer), KEY_STEER_RATE * dt);
    intent.steer = right !== 0 || keySteer !== 0 ? keySteer : moveStick[0] + padState.move[0];
    const padGas = padState.rt - padState.lt + (padState.down.has(BUTTON.a) ? 1 : 0);
    intent.gas = Math.max(-1, Math.min(1, -down + -moveStick[1] + padGas));
    intent.handbrake = held('Space') || padState.down.has(BUTTON.b) || touchHeld.has('handbrake');
    if (inCar) {
      intent.fire = false;
      intent.scope = false;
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
    buttonCleanups.forEach((fn) => fn());
  }

  return inputs;
}
