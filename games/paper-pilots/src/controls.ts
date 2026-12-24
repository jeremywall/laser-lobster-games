/**
 * Keys, touch and game controllers. WASD or the arrow keys steer and point the nose, Space throws, E turns the easy setting on or off and F
 * flips up and down. On a touch screen, dragging anywhere is a joystick that appears under your thumb. Game controllers are read
 * once a frame, in `update` (see gamepad.ts).
 */
import { CHOOSE, CHOOSE_AGAIN, readPads, shape } from './gamepad.ts';
import type { PadState } from './gamepad.ts';

/** Something that happens once when it's pressed. `choose` is which way to go along the folds, `pick` is one of them, and `dress` is which way to go along the papers. */
export type Press = { what: 'throw' } | { what: 'easy' } | { what: 'flip' } | { what: 'choose'; way: -1 | 1 } | { what: 'dress'; way: -1 | 1 } | { what: 'pick'; which: number };

export interface Controls {
  /** -1 (left) to 1 (right). */
  readonly steer: number;
  /** -1 (pushed down) to 1 (pushed up), before any flipping. */
  readonly up: number;
  /** What was used last. */
  readonly using: 'keys' | 'touch' | 'pad';
  /** Call once per frame with the seconds since the last, so steering can ease in and out. Reads controllers too. */
  update(dt: number): void;
  destroy(): void;
}

/** How fast keys move the controls toward what's pressed, per second (so all the way takes 0.17 s), and back to the middle. */
export const EASE_IN = 6;
export const EASE_OUT = 9;
/** How far the thumb joystick goes, in pixels, and the dead middle of it as a share. */
const STICK_SIZE = 52;
const STICK_DEAD = 0.14;

/** Moves `now` toward `target` by at most the rate's share of `dt`, so it's the same at any frame rate. */
export function ease(now: number, target: number, dt: number): number {
  // Going from one side to the other counts as coming back first, which feels the same as letting go.
  const rate = target === 0 || (now !== 0 && Math.sign(target) !== Math.sign(now)) ? EASE_OUT : EASE_IN;
  const move = rate * dt;
  return Math.abs(target - now) <= move ? target : now + Math.sign(target - now) * move;
}

/** The joystick for a thumb that's gone this many pixels right and down from where it started. */
export function thumbStick(right: number, down: number): { steer: number; up: number } {
  const size = Math.max(STICK_SIZE, Math.hypot(right, down));
  const { x, y } = shape(right / size, down / size, STICK_DEAD);
  return { steer: x, up: -y || 0 };
}

const LEFT = ['ArrowLeft', 'KeyA'];
const RIGHT = ['ArrowRight', 'KeyD'];
const UP = ['ArrowUp', 'KeyW'];
const DOWN = ['ArrowDown', 'KeyS'];
const HELD = [...LEFT, ...RIGHT, ...UP, ...DOWN];

export function createControls(area: HTMLElement, knob: HTMLElement, onPress: (press: Press) => void): Controls {
  const held = new Set<string>();
  const has = (codes: string[]) => codes.some((c) => held.has(c));
  let using: Controls['using'] = window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  let thumb: { id: number; x: number; y: number } | null = null;
  let stick = { steer: 0, up: 0 };
  let pad: PadState = readPads([]);
  let [steer, up] = [0, 0];
  /** Whether the stick's been back to the middle since it last chose a fold, or a paper. */
  let [armed, dressed] = [true, false];

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const digit = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
    const press: Press | null = e.code === 'Space' ? { what: 'throw' } : e.code === 'KeyE' ? { what: 'easy' } : e.code === 'KeyF' ? { what: 'flip' } : digit ? { what: 'pick', which: Number(digit[1]) - 1 }
      : LEFT.includes(e.code) ? { what: 'choose', way: -1 } : RIGHT.includes(e.code) ? { what: 'choose', way: 1 } : UP.includes(e.code) ? { what: 'dress', way: -1 } : DOWN.includes(e.code) ? { what: 'dress', way: 1 } : null;
    if (!press && !HELD.includes(e.code)) return;
    using = 'keys';
    if (press && !e.repeat) onPress(press);
    if (HELD.includes(e.code)) held.add(e.code);
    e.preventDefault();
  }
  const onKeyUp = (e: KeyboardEvent) => { held.delete(e.code); };
  function endThumb() {
    thumb = null;
    stick = { steer: 0, up: 0 };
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
    if (thumb || (e.target as Element).closest('button')) return;
    const box = area.getBoundingClientRect();
    thumb = { id: e.pointerId, x: e.clientX, y: e.clientY };
    knob.style.left = `${e.clientX - box.left}px`;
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

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', letGo);
  area.addEventListener('pointerdown', onPointerDown);
  area.addEventListener('pointermove', onPointerMove);
  area.addEventListener('pointerup', onPointerEnd);
  area.addEventListener('pointercancel', onPointerEnd);
  knob.hidden = true;

  return {
    get steer() { return steer; },
    get up() { return up; },
    get using() { return using; },
    update(dt) {
      let pads: (Gamepad | null)[] = [];
      // Browsers only offer controllers to secure (https or localhost) pages; elsewhere this is missing or throws.
      try { pads = document.hidden ? [] : [...(navigator.getGamepads?.() ?? [])]; } catch { /* No controllers here. */ }
      const before = pad;
      pad = readPads(pads);
      if (pad.active) using = 'pad';
      if (pad.throw && !before.throw) onPress({ what: 'throw' });
      if (pad.easy && !before.easy) onPress({ what: 'easy' });
      if (pad.flip && !before.flip) onPress({ what: 'flip' });
      if (Math.abs(pad.steer) < CHOOSE_AGAIN) armed = true;
      else if (armed && Math.abs(pad.steer) > CHOOSE) {
        armed = false;
        onPress({ what: 'choose', way: pad.steer < 0 ? -1 : 1 });
      }
      if (Math.abs(pad.up) < CHOOSE_AGAIN) dressed = false;
      // Not both at once, if it's pushed into a corner.
      else if (!dressed && Math.abs(pad.up) > CHOOSE && Math.abs(pad.steer) < CHOOSE) {
        dressed = true;
        onPress({ what: 'dress', way: pad.up > 0 ? -1 : 1 });
      }
      const across = (has(RIGHT) ? 1 : 0) - (has(LEFT) ? 1 : 0);
      const along = (has(UP) ? 1 : 0) - (has(DOWN) ? 1 : 0);
      steer = ease(steer, thumb ? stick.steer : across !== 0 ? across : pad.steer, dt);
      up = ease(up, thumb ? stick.up : along !== 0 ? along : pad.up, dt);
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', letGo);
      // The area's own listeners go away with it.
    },
  };
}
