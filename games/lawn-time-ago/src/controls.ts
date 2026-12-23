/**
 * Keys, touch and game controllers. WASD or the arrow keys steer, go and brake, and holding Space
 * drifts. F or a click sprays clippings and E uses the item. On a touch screen, dragging on the
 * left half is a joystick that appears under your thumb, going is automatic, and there's a button
 * for everything else. Game controllers are read once a frame, in `update` (see gamepad.ts).
 */
import { isActive, newPresses, readPads } from './gamepad.ts';
import type { PadState, Press } from './gamepad.ts';
import type { Drive } from './physics.ts';

export interface Controls {
  readonly drive: Drive;
  /** What was used last. */
  readonly using: 'keys' | 'touch' | 'pad';
  /** Call once per frame with the seconds since the last, so steering can ease in and out. Reads controllers too. */
  update(dt: number): void;
  destroy(): void;
}

/** How fast steering moves toward what's pressed, per second (so full lock takes 0.2 s), and back to center. */
export const STEER_IN = 5;
export const STEER_OUT = 8;
/** How far the thumb joystick goes, in pixels, and the dead middle of it as a share. */
const STICK_SIZE = 44;
const STICK_DEAD = 0.12;

/** Moves `now` toward `target` by at most the ramp's share of `dt`, so it's the same at any frame rate. */
export function easeSteer(now: number, target: number, dt: number): number {
  // Going from one side to the other counts as coming back first, which feels the same as letting go.
  const rate = target === 0 || (now !== 0 && Math.sign(target) !== Math.sign(now)) ? STEER_OUT : STEER_IN;
  const move = rate * dt;
  return Math.abs(target - now) <= move ? target : now + Math.sign(target - now) * move;
}

/** Steering for a thumb that's gone this many pixels to the right of where it started. */
export function thumbSteer(pixels: number): number {
  const push = Math.min(1, Math.abs(pixels) / STICK_SIZE);
  return push <= STICK_DEAD ? 0 : (Math.sign(pixels) * (push - STICK_DEAD)) / (1 - STICK_DEAD);
}

const PRESS_KEYS: Readonly<Record<string, Press>> = { KeyF: 'spray', KeyE: 'item' };
const KEYS = ['ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD', 'ArrowUp', 'KeyW', 'ArrowDown', 'KeyS', 'Space'];

/** `buttons` are held down, and `taps` each do something once when they're pressed. `anywhere` is a click on nothing in particular. */
export function createControls(
  area: HTMLElement, knob: HTMLElement, buttons: { drift: HTMLElement; brake: HTMLElement }, taps: Record<Press, HTMLElement>, onPress: (press: Press, anywhere?: boolean) => void,
): Controls {
  const held = new Set<string>();
  const pressed = new Set<string>();
  const has = (...codes: string[]) => codes.some((c) => held.has(c));
  let using: Controls['using'] = window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  let thumb: { id: number; x: number; y: number } | null = null;
  let thumbX = 0;
  let pad: PadState = readPads([]);
  let steer = 0;

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Space or Enter on the End game or Leave button still presses it.
    if (e.code === 'Space' && e.target instanceof HTMLButtonElement && !area.contains(e.target)) return;
    const press = PRESS_KEYS[e.code];
    if (press) {
      using = 'keys';
      if (!e.repeat) onPress(press);
      e.preventDefault();
      return;
    }
    if (!KEYS.includes(e.code)) return;
    using = 'keys';
    held.add(e.code);
    e.preventDefault();
  }
  const onKeyUp = (e: KeyboardEvent) => held.delete(e.code);
  function endThumb() {
    thumb = null;
    thumbX = 0;
    knob.hidden = true;
  }
  /** Letting go while the window is in the background never reaches us. */
  function letGo() {
    held.clear();
    pressed.clear();
    endThumb();
    pad = readPads([]);
  }

  function onPointerDown(e: PointerEvent) {
    if (e.pointerType === 'mouse') {
      if (e.button === 0 && !(e.target as Element).closest('button')) onPress('spray', true);
      return;
    }
    using = 'touch';
    if ((e.target as Element).closest('button')) return;
    const box = area.getBoundingClientRect();
    const x = e.clientX - box.left;
    if (thumb || x >= box.width / 2) return;
    thumb = { id: e.pointerId, x: e.clientX, y: e.clientY };
    knob.style.left = `${x}px`;
    knob.style.top = `${e.clientY - box.top}px`;
    knob.style.setProperty('--x', '0px');
    knob.hidden = false;
    area.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: PointerEvent) {
    if (e.pointerId !== thumb?.id) return;
    const x = e.clientX - thumb.x;
    thumbX = thumbSteer(x);
    knob.style.setProperty('--x', `${Math.max(-STICK_SIZE, Math.min(STICK_SIZE, x))}px`);
  }
  function onPointerEnd(e: PointerEvent) {
    if (e.pointerId === thumb?.id) endThumb();
  }

  for (const [name, node] of Object.entries(buttons)) {
    node.addEventListener('pointerdown', (e) => {
      pressed.add(name);
      node.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) node.addEventListener(end, () => pressed.delete(name));
  }
  for (const [press, node] of Object.entries(taps)) {
    node.addEventListener('pointerdown', (e) => {
      if (e.button === 0) onPress(press as Press);
      e.preventDefault();
    });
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
    get drive(): Drive {
      const drift = held.has('Space') || pressed.has('drift') || pad.drift;
      const keys = (has('ArrowUp', 'KeyW') ? 1 : 0) - (has('ArrowDown', 'KeyS') || pressed.has('brake') ? 1 : 0);
      if (using === 'touch') return { steer, gas: pressed.has('brake') ? -1 : 1, drift };
      return { steer, gas: keys !== 0 ? keys : pad.gas, drift };
    },
    get using() {
      return using;
    },
    update(dt) {
      let pads: (Gamepad | null)[] = [];
      // Browsers only offer controllers to secure (https or localhost) pages; elsewhere this is missing or throws.
      try { pads = document.hidden ? [] : [...(navigator.getGamepads?.() ?? [])]; } catch { /* No controllers here. */ }
      const before = pad;
      pad = readPads(pads);
      for (const press of newPresses(before, pad)) onPress(press);
      if (isActive(pad)) using = 'pad';
      const keys = (has('ArrowRight', 'KeyD') ? 1 : 0) - (has('ArrowLeft', 'KeyA') ? 1 : 0);
      steer = easeSteer(steer, thumb ? thumbX : keys !== 0 ? keys : pad.steer, dt);
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', letGo);
      // The area's and the buttons' own listeners go away with them.
    },
  };
}
