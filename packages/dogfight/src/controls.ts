/**
 * Keys and touch, and game controllers, which are read once a frame in `update` (see gamepad.ts).
 * On a touch screen, dragging on the left is a joystick that appears under your thumb.
 */
import { readPads, shapeStick } from './gamepad.ts';
import { HELD } from './shared.ts';

export type Using = 'keys' | 'pad' | 'touch';
export type TouchButton = 'shoot' | 'launch' | 'boost' | 'brake' | 'roll' | 'loop';

export interface Controls {
  /** What was used last. */
  readonly using: Using;
  /** -1 (left) to 1 (right), eased. */
  readonly steer: number;
  /** -1 (dive) to 1 (climb), eased, and turned round if that's how they like it. */
  readonly climb: number;
  /** `HELD` buttons down now, added together. A trick's, and launch, stay on for a moment after they're pressed, and then not until they're pressed again. */
  readonly held: number;
  /** Whether the shoot button's down, or has been tapped since the last frame. */
  readonly shoot: boolean;
  /** Call once a frame with the time and the seconds since the last. */
  update(now: number, dt: number): void;
  destroy(): void;
}

/** How fast keys move the controls toward what's pressed, and back to the middle, per second. */
const EASE_IN = 6;
const EASE_OUT = 9;
/** A trick's button, or launch, counts for this long, so it's never missed between two messages, and a roll pressed near the end of another still happens. */
export const TRICK_MS = 250;
/** How far the thumb joystick goes, in pixels, and the dead middle of it as a share. */
const STICK_SIZE = 52;
const STICK_DEAD = 0.14;
/** Touches this far across the screen or less fly. The rest is for buttons. */
const FLY_SIDE = 0.55;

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
  const { x, y } = shapeStick(right / size, down / size, STICK_DEAD);
  return { steer: x, up: -y || 0 };
}

type Way = 'left' | 'right' | 'up' | 'down';
export const WAYS: Readonly<Record<string, Way>> = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
};
export const KEYS: Readonly<Record<string, number>> = {
  ShiftLeft: HELD.boost, ShiftRight: HELD.boost, KeyC: HELD.brake, KeyQ: HELD.left, KeyE: HELD.right, KeyR: HELD.loop, KeyF: HELD.launch, Enter: HELD.launch,
};
export const SHOOT_KEY = 'Space';
/** Turns up and down round. */
export const FLIP_KEY = 'KeyI';
const TRICKS = [HELD.left, HELD.right, HELD.loop];
/** Buttons that happen once for each press. */
const ONCE = [...TRICKS, HELD.launch];

/** Turns those buttons into short presses, however long they're held. */
export class Presses {
  private until = new Map<number, number>();
  private down = 0;

  /** `held` is what's down now. Returns what counts as held. */
  read(held: number, now: number): number {
    let out = held;
    for (const t of ONCE) if (held & ~this.down & t) this.tap(t, now);
    for (const t of ONCE) {
      out = now < (this.until.get(t) ?? 0) ? out | t : out & ~t;
    }
    this.down = held;
    return out;
  }

  /** One trick at a time: the last one asked for. */
  tap(button: number, now: number): void {
    if (button !== HELD.launch) for (const t of TRICKS) this.until.delete(t);
    this.until.set(button, now + TRICK_MS);
  }
}

const FLIP_SAVED = 'dogfight-flip';
const savedFlip = (): boolean => {
  try { return localStorage.getItem(FLIP_SAVED) === '1'; } catch { return false; }
};

export function createControls(wrap: HTMLElement, knob: HTMLElement, buttons: Record<TouchButton, HTMLElement>, flipButton: HTMLElement, onUsing: (using: Using) => void): Controls {
  const keys = new Set<string>();
  const fingers = new Map<number, TouchButton>();
  const presses = new Presses();
  let using: Using = window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  let pad = readPads([]);
  let thumb: { id: number; x: number; y: number } | null = null;
  let stick = { steer: 0, up: 0 };
  let [steer, up, held] = [0, 0, 0];
  let flipped = savedFlip();
  /** Tricks, and launch, tapped and let go since the last frame. */
  let tapped = 0;
  /** The shoot button: down now, or tapped since the last frame. */
  let [shoot, shot] = [false, false];

  const use = (next: Using) => {
    if (next === using) return;
    using = next;
    onUsing(next);
  };
  function showFlip() {
    flipButton.textContent = flipped ? '↕ Up dives' : '↕ Up climbs';
  }
  function flip() {
    flipped = !flipped;
    try { localStorage.setItem(FLIP_SAVED, flipped ? '1' : '0'); } catch { /* It just won't be remembered. */ }
    showFlip();
  }
  showFlip();
  knob.hidden = true;

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === FLIP_KEY && !e.repeat) flip();
    if (!(e.code in KEYS) && !(e.code in WAYS) && e.code !== SHOOT_KEY) return;
    e.preventDefault();
    use('keys');
    keys.add(e.code);
    if (e.code === SHOOT_KEY) shot = true;
    if (!e.repeat) tapped |= (KEYS[e.code] ?? 0) & (HELD.left | HELD.right | HELD.loop | HELD.launch);
  }
  const onKeyUp = (e: KeyboardEvent) => {
    // Space would also press whichever button was clicked last.
    if (e.code === SHOOT_KEY && keys.has(e.code)) e.preventDefault();
    keys.delete(e.code);
  };
  function endThumb() {
    thumb = null;
    stick = { steer: 0, up: 0 };
    knob.hidden = true;
  }
  /** Letting go while the window is in the background never reaches us. */
  function letGo() {
    keys.clear();
    fingers.clear();
    endThumb();
    for (const b of Object.values(buttons)) b.classList.remove('is-down');
    pad = readPads([]);
    tapped = 0;
    shoot = shot = false;
  }

  const undo: (() => void)[] = [];
  const listen = (node: HTMLElement, type: string, fn: (e: PointerEvent) => void) => {
    node.addEventListener(type, fn as EventListener);
    undo.push(() => node.removeEventListener(type, fn as EventListener));
  };
  listen(wrap, 'pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    use('touch');
    const box = wrap.getBoundingClientRect();
    if (thumb || (e.target as Element).closest('button') || e.clientX - box.left > box.width * FLY_SIDE) return;
    thumb = { id: e.pointerId, x: e.clientX, y: e.clientY };
    knob.style.left = `${e.clientX - box.left}px`;
    knob.style.top = `${e.clientY - box.top}px`;
    knob.style.setProperty('--x', '0px');
    knob.style.setProperty('--y', '0px');
    knob.hidden = false;
    try { wrap.setPointerCapture(e.pointerId); } catch { /* It's already gone. */ }
  });
  listen(wrap, 'pointermove', (e) => {
    if (e.pointerId !== thumb?.id) return;
    const [x, y] = [e.clientX - thumb.x, e.clientY - thumb.y];
    stick = thumbStick(x, y);
    const scale = Math.min(1, STICK_SIZE / Math.max(1, Math.hypot(x, y)));
    knob.style.setProperty('--x', `${x * scale}px`);
    knob.style.setProperty('--y', `${y * scale}px`);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(wrap, type, (e) => { if (e.pointerId === thumb?.id) endThumb(); });
  listen(wrap, 'contextmenu', (e) => e.preventDefault());
  for (const [name, node] of Object.entries(buttons) as [TouchButton, HTMLElement][]) {
    const release = (e: PointerEvent) => {
      if (fingers.delete(e.pointerId) && ![...fingers.values()].includes(name)) node.classList.remove('is-down');
    };
    listen(node, 'pointerdown', (e) => {
      e.preventDefault();
      fingers.set(e.pointerId, name);
      node.classList.add('is-down');
      if (name === 'shoot') shot = true;
      if (name === 'loop') tapped |= HELD.loop;
      if (name === 'launch') tapped |= HELD.launch;
      // One button for both ways: the way you're steering.
      if (name === 'roll') tapped |= steer < 0 ? HELD.left : HELD.right;
      try { node.setPointerCapture(e.pointerId); } catch { /* It's already gone. */ }
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(node, type, release);
  }
  flipButton.addEventListener('click', flip);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', letGo);
  onUsing(using);

  return {
    get using() { return using; },
    get steer() { return steer; },
    get climb() { return flipped ? -up || 0 : up; },
    get held() { return held; },
    get shoot() { return shoot; },
    update(now, dt) {
      let pads: readonly (Gamepad | null)[] = [];
      // Browsers only offer controllers to secure (https or localhost) pages; elsewhere this is missing or throws.
      try { pads = document.hidden ? [] : navigator.getGamepads?.() ?? []; } catch { /* No controllers here. */ }
      const before = pad.flip;
      pad = readPads(pads);
      if (pad.flip && !before) flip();
      if (pad.active) use('pad');
      const on = (way: Way) => ([...keys].some((k) => WAYS[k] === way) ? 1 : 0);
      const [across, along] = [on('right') - on('left'), on('up') - on('down')];
      steer = ease(steer, thumb ? stick.steer : across || pad.steer, dt);
      up = ease(up, thumb ? stick.up : along || pad.up, dt);
      let down = pad.held;
      for (const k of keys) down |= KEYS[k] ?? 0;
      for (const f of fingers.values()) down |= f === 'boost' ? HELD.boost : f === 'brake' ? HELD.brake : 0;
      for (const t of ONCE) if (tapped & t) presses.tap(t, now);
      tapped = 0;
      held = presses.read(down, now);
      shoot = shot || pad.shoot || keys.has(SHOOT_KEY) || [...fingers.values()].includes('shoot');
      shot = false;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', letGo);
      flipButton.removeEventListener('click', flip);
      undo.forEach((fn) => fn());
    },
  };
}
