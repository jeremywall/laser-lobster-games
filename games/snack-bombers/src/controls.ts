/**
 * Keys, touch and game controllers. WASD or the arrow keys turn, speed up and slow down, Space flaps, Shift or E dives and F
 * drops your snack. On a touch screen, dragging on the left half is a joystick that appears under your thumb, with buttons for the
 * rest. Game controllers are read once a frame, in `update` (see gamepad.ts).
 */
import { readPads, shape } from './gamepad.ts';
import type { PadState } from './gamepad.ts';
import type { Fly } from './physics.ts';

export interface Controls {
  readonly fly: Fly;
  /** What was used last. */
  readonly using: 'keys' | 'touch' | 'pad';
  /** Call once per frame with the seconds since the last, so steering can ease in and out. Reads controllers too. */
  update(dt: number): void;
  destroy(): void;
}

/** How fast steering moves toward what's pressed, per second (so a full turn takes 0.17 s), and back to the middle. */
export const STEER_IN = 6;
export const STEER_OUT = 9;
/** How far the thumb joystick goes, in pixels, and the dead middle of it as a share. */
const STICK_SIZE = 48;
const STICK_DEAD = 0.14;
/** Even the quickest tap of flap or dive counts for this long, so it always does something. */
const TAP_MS = 130;

/** Moves `now` toward `target` by at most the rate's share of `dt`, so it's the same at any frame rate. */
export function ease(now: number, target: number, dt: number): number {
  // Going from one side to the other counts as coming back first, which feels the same as letting go.
  const rate = target === 0 || (now !== 0 && Math.sign(target) !== Math.sign(now)) ? STEER_OUT : STEER_IN;
  const move = rate * dt;
  return Math.abs(target - now) <= move ? target : now + Math.sign(target - now) * move;
}

/** The joystick for a thumb that's gone this many pixels right and down from where it started. */
export function thumbStick(right: number, down: number): { steer: number; push: number } {
  const far = Math.hypot(right, down);
  const size = Math.max(STICK_SIZE, far);
  const { x, y } = shape(right / size, down / size, STICK_DEAD);
  return { steer: x, push: -y || 0 };
}

const KEYS = ['ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD', 'ArrowUp', 'KeyW', 'ArrowDown', 'KeyS', 'Space', 'ShiftLeft', 'ShiftRight', 'KeyE'];

/** `buttons.drop` does its thing once when it's pressed, and the others are held. */
export function createControls(area: HTMLElement, knob: HTMLElement, buttons: Record<'flap' | 'dive' | 'drop', HTMLElement>, onDrop: () => void): Controls {
  const held = new Set<string>();
  const has = (...codes: string[]) => codes.some((c) => held.has(c));
  let using: Controls['using'] = window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  let thumb: { id: number; x: number; y: number } | null = null;
  let stick = { steer: 0, push: 0 };
  let pad: PadState = readPads([]);
  let steer = 0;
  const tapped = { flap: -Infinity, dive: -Infinity };

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Space or Enter on the End game or Leave button still presses it.
    if (e.code === 'Space' && e.target instanceof HTMLButtonElement && !area.contains(e.target)) return;
    if (e.code === 'KeyF') {
      using = 'keys';
      if (!e.repeat) onDrop();
      e.preventDefault();
      return;
    }
    if (!KEYS.includes(e.code)) return;
    using = 'keys';
    if (!e.repeat && e.code === 'Space') tapped.flap = performance.now();
    if (!e.repeat && (e.code.startsWith('Shift') || e.code === 'KeyE')) tapped.dive = performance.now();
    held.add(e.code);
    e.preventDefault();
  }
  function onKeyUp(e: KeyboardEvent) {
    held.delete(e.code);
    // With both Shifts down, browsers only say when the last one's let go.
    if (e.code.startsWith('Shift')) for (const code of ['ShiftLeft', 'ShiftRight']) held.delete(code);
  }
  function endThumb() {
    thumb = null;
    stick = { steer: 0, push: 0 };
    knob.hidden = true;
  }
  /** Letting go while the window is in the background never reaches us. */
  function letGo() {
    held.clear();
    endThumb();
    pad = readPads([]);
  }

  function onPointerDown(e: PointerEvent) {
    if (e.pointerType === 'mouse') return;
    using = 'touch';
    if ((e.target as Element).closest('button')) return;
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
    const [x, y] = [e.clientX - thumb.x, e.clientY - thumb.y];
    stick = thumbStick(x, y);
    const scale = Math.min(1, STICK_SIZE / Math.max(1, Math.hypot(x, y)));
    knob.style.setProperty('--x', `${x * scale}px`);
    knob.style.setProperty('--y', `${y * scale}px`);
  }
  function onPointerEnd(e: PointerEvent) {
    if (e.pointerId === thumb?.id) endThumb();
  }

  for (const name of ['flap', 'dive'] as const) {
    const node = buttons[name];
    node.addEventListener('pointerdown', (e) => {
      held.add(name);
      tapped[name] = performance.now();
      node.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) node.addEventListener(end, () => held.delete(name));
  }
  buttons.drop.addEventListener('pointerdown', (e) => {
    if (e.button === 0) onDrop();
    e.preventDefault();
  });
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', letGo);
  area.addEventListener('pointerdown', onPointerDown);
  area.addEventListener('pointermove', onPointerMove);
  area.addEventListener('pointerup', onPointerEnd);
  area.addEventListener('pointercancel', onPointerEnd);
  knob.hidden = true;

  return {
    get fly(): Fly {
      const now = performance.now();
      const keys = (has('ArrowUp', 'KeyW') ? 1 : 0) - (has('ArrowDown', 'KeyS') ? 1 : 0);
      return {
        steer,
        push: thumb ? stick.push : keys !== 0 ? keys : pad.push,
        flap: has('Space', 'flap') || pad.flap || now - tapped.flap < TAP_MS,
        dive: has('ShiftLeft', 'ShiftRight', 'KeyE', 'dive') || pad.dive || now - tapped.dive < TAP_MS,
      };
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
      const now = performance.now();
      if (pad.flap && !before.flap) tapped.flap = now;
      if (pad.dive && !before.dive) tapped.dive = now;
      if (pad.active) using = 'pad';
      if (pad.drop && !before.drop) onDrop();
      const keys = (has('ArrowRight', 'KeyD') ? 1 : 0) - (has('ArrowLeft', 'KeyA') ? 1 : 0);
      steer = ease(steer, thumb ? stick.steer : keys !== 0 ? keys : pad.steer, dt);
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', letGo);
      // The area's and the buttons' own listeners go away with them.
    },
  };
}
