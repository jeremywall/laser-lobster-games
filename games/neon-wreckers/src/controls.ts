/**
 * Keys and touch buttons, and game controllers, which are read once a frame in `update` (see
 * gamepad.ts). On a touch screen the car drives itself, so there's no gas button.
 */
import { readPads } from './gamepad.ts';
import { HELD } from './shared.ts';

export type Using = 'keys' | 'pad' | 'touch';

export interface Controls {
  /** What was used last. */
  readonly using: Using;
  /** -1 (left) to 1 (right), eased. */
  readonly steer: number;
  /** -1 (brake, then reverse) to 1. */
  readonly gas: number;
  /** `HELD` buttons down now, added together. */
  readonly held: number;
  /** The same, with any pressed and let go since the last call, so a quick tap isn't missed. */
  take(): number;
  /** Call once a frame with the seconds since the last. */
  update(dt: number): void;
  destroy(): void;
}

export type TouchButton = 'left' | 'right' | 'brake' | 'turbo' | 'drift' | 'fire';

/** How fast steering moves toward what's pressed, and back to the middle, per second. */
export const STEER_IN = 6;
export const STEER_OUT = 9;

/** Moves `now` toward `target` by at most the ramp's share of `dt`, so it's the same at any frame rate. */
export function easeSteer(now: number, target: number, dt: number): number {
  // Going from one side to the other counts as coming back first, which feels the same as letting go.
  const rate = target === 0 || (now !== 0 && Math.sign(target) !== Math.sign(now)) ? STEER_OUT : STEER_IN;
  const move = rate * dt;
  return Math.abs(target - now) <= move ? target : now + Math.sign(target - now) * move;
}

type Does = TouchButton | 'gas';

export const KEYS: Readonly<Record<string, Does>> = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake',
  ShiftLeft: 'turbo', ShiftRight: 'turbo', Space: 'drift', KeyF: 'fire', Enter: 'fire', NumpadEnter: 'fire',
};

/** Changes the music's volume: N for notes. */
export const MUSIC_KEY = 'KeyN';

/** What's asked for by everything that's down. On touch the car drives itself unless you brake. */
export function readHeld(down: ReadonlySet<Does>, touch: boolean): { steer: number; gas: number; held: number } {
  const on = (d: Does) => (down.has(d) ? 1 : 0);
  return {
    steer: on('right') - on('left'),
    gas: touch ? (on('brake') ? -1 : 1) : on('gas') - on('brake'),
    held: on('turbo') * HELD.turbo + on('drift') * HELD.drift + on('fire') * HELD.fire,
  };
}

export function createControls(wrap: HTMLElement, buttons: Record<TouchButton, HTMLElement>, onUsing: (using: Using) => void, onMusic: () => void, onQuality: () => void): Controls {
  const keys = new Map<string, Does>();
  const fingers = new Map<number, TouchButton>();
  let using: Using = window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  let pad = readPads([]);
  let steer = 0;
  let tapped = 0;

  const use = (next: Using) => {
    if (next === using) return;
    using = next;
    onUsing(next);
  };
  const now = () => readHeld(new Set([...keys.values(), ...fingers.values()]), using === 'touch');
  const held = () => now().held | pad.held;

  function onKeyDown(e: KeyboardEvent) {
    const does = KEYS[e.code];
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === MUSIC_KEY && !e.repeat) onMusic();
    if (!does) return;
    // Enter on a button somebody tabbed to presses that button instead.
    if (e.target instanceof HTMLButtonElement && !wrap.contains(e.target) && (e.code === 'Enter' || e.code === 'Space')) return;
    e.preventDefault();
    use('keys');
    keys.set(e.code, does);
    tapped |= now().held;
  }
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
  /** Letting go while the window is in the background never reaches us. */
  const letGo = () => {
    keys.clear();
    fingers.clear();
    tapped = 0;
    pad = readPads([]);
  };

  const undo: (() => void)[] = [];
  const listen = (node: HTMLElement, type: string, fn: (e: PointerEvent) => void) => {
    node.addEventListener(type, fn as EventListener);
    undo.push(() => node.removeEventListener(type, fn as EventListener));
  };
  listen(wrap, 'pointerdown', (e) => { if (e.pointerType === 'touch') use('touch'); });
  for (const [name, node] of Object.entries(buttons) as [TouchButton, HTMLElement][]) {
    const up = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
      node.classList.remove('is-down');
    };
    listen(node, 'pointerdown', (e) => {
      e.preventDefault();
      fingers.set(e.pointerId, name);
      node.classList.add('is-down');
      tapped |= now().held;
      try { node.setPointerCapture(e.pointerId); } catch { /* It's already gone. */ }
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(node, type, up);
    listen(node, 'contextmenu', (e) => e.preventDefault());
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', letGo);
  onUsing(using);

  return {
    get using() { return using; },
    get steer() { return steer; },
    get gas() { return using === 'pad' ? pad.gas : now().gas; },
    get held() { return held(); },
    take() {
      const all = held() | tapped;
      tapped = 0;
      return all;
    },
    update(dt) {
      let pads: readonly (Gamepad | null)[] = [];
      // Browsers only offer controllers to secure (https or localhost) pages; elsewhere this is missing or throws.
      try { pads = navigator.getGamepads?.() ?? []; } catch { /* No controllers here. */ }
      const before = pad;
      pad = readPads(pads);
      if (pad.music && !before.music) onMusic();
      if (pad.quality && !before.quality) onQuality();
      if (pad.active) use('pad');
      tapped |= pad.held;
      steer = easeSteer(steer, now().steer || pad.steer, dt);
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', letGo);
      undo.forEach((fn) => fn());
    },
  };
}
