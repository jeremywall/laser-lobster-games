/**
 * Keys, mouse, touch and game controllers. On a touch screen, dragging on the left half is a
 * joystick that appears under your thumb. A mouse click anywhere in the room shoves.
 *
 * Game controllers: see gamepad.ts. They're read once a frame, in `poll`, and their pushes add
 * to the keys and the thumb joystick.
 *
 * Copied from Shadow Tag, with grabbing, shoving and poses instead of stomping.
 */
import { cap, GRAB_BUTTONS, isActive, newPress, POSE_BUTTONS, readPads, SHOVE_BUTTONS } from './gamepad.ts';
import type { PadState } from './gamepad.ts';
import { POSES } from './signs.ts';
import type { Pose } from './signs.ts';

export interface Controls {
  /** [right, up the screen]. Each part is -1 to 1, and the whole is never longer than 1. */
  readonly stick: [number, number];
  /** Whether jump is held down, on anything. */
  readonly jump: boolean;
  /** Whether Grab is held down, on anything. Holding it is for eating. */
  readonly grab: boolean;
  /** Whether a controller was used more recently than anything else. */
  readonly pad: boolean;
  /** The Jump picture button going down or up. */
  touchJump(down: boolean): void;
  /** The Grab button going down or up. */
  touchGrab(down: boolean): void;
  /** Reads the controllers, once a frame. */
  poll(): void;
  destroy(): void;
}

export interface Presses {
  onGrab(): void;
  onShove(): void;
  onPose(pose: Pose): void;
}

const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, 1], KeyW: [0, 1],
  ArrowDown: [0, -1], KeyS: [0, -1],
};
/** 1 to 5, along the top or on the number pad, in the order of the buttons. */
const POSE_KEYS: Record<string, Pose> = Object.fromEntries(
  POSES.flatMap((pose, i) => [[`Digit${i + 1}`, pose], [`Numpad${i + 1}`, pose]]),
);
const STICK_SIZE = 48;

export function createControls(area: HTMLElement, knob: HTMLElement, { onGrab, onShove, onPose }: Presses): Controls {
  const held = new Set<string>();
  let thumb: { id: number; x: number; y: number } | null = null;
  let thumbStick: [number, number] = [0, 0];
  let buttonJump = false;
  let buttonGrab = false;
  let padState: PadState = readPads([]);
  let usingPad = false;
  /** After the window comes back, buttons already held don't count as new presses. */
  let wasAway = false;

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    usingPad = false;
    const pose = POSE_KEYS[e.code];
    if (e.code in KEYS || pose) {
      e.preventDefault();
      held.add(e.code);
      if (pose && !e.repeat) onPose(pose);
    } else if (e.code === 'KeyE' || e.code === 'KeyF') {
      e.preventDefault();
      held.add(e.code);
      if (!e.repeat) (e.code === 'KeyE' ? onGrab : onShove)();
    }
  }
  const onKeyUp = (e: KeyboardEvent) => held.delete(e.code);

  function endThumb() {
    thumb = null;
    thumbStick = [0, 0];
    knob.hidden = true;
  }
  /** Letting go while the window is in the background never reaches us. */
  function letGo() {
    held.clear();
    endThumb();
    buttonJump = buttonGrab = false;
    padState = readPads([]);
  }

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0 || (e.target as Element).closest('button')) return;
    if (e.pointerType === 'mouse') {
      onShove();
      return;
    }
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
    const x = (e.clientX - thumb.x) / STICK_SIZE;
    const y = (e.clientY - thumb.y) / STICK_SIZE;
    const length = Math.hypot(x, y);
    const shrink = Math.max(1, length);
    thumbStick = length < 0.2 ? [0, 0] : [x / shrink, -y / shrink];
    knob.style.setProperty('--x', `${(x / shrink) * STICK_SIZE}px`);
    knob.style.setProperty('--y', `${(y / shrink) * STICK_SIZE}px`);
  }
  function onPointerEnd(e: PointerEvent) {
    if (e.pointerId === thumb?.id) endThumb();
  }

  /** Any touch or click, on a button too, so the hints stop naming the controller's buttons. */
  const onAnyPointer = () => { usingPad = false; };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', letGo);
  area.addEventListener('pointerdown', onAnyPointer, true);
  area.addEventListener('pointerdown', onPointerDown);
  area.addEventListener('pointermove', onPointerMove);
  area.addEventListener('pointerup', onPointerEnd);
  area.addEventListener('pointercancel', onPointerEnd);
  knob.hidden = true;

  return {
    get stick(): [number, number] {
      const [px, py] = padState.move;
      if (thumb) return cap([thumbStick[0] + px, thumbStick[1] + py]);
      let x = 0;
      let y = 0;
      for (const code of held) {
        x += KEYS[code]?.[0] ?? 0;
        y += KEYS[code]?.[1] ?? 0;
      }
      x = Math.sign(x);
      y = Math.sign(y);
      const length = Math.hypot(x, y) || 1;
      return cap([x / length + px, y / length + py]);
    },
    get jump() {
      return buttonJump || padState.down.has(POSE_BUTTONS.jump) || [...held].some((code) => POSE_KEYS[code] === 'jump');
    },
    get grab() {
      return buttonGrab || held.has('KeyE') || GRAB_BUTTONS.some((button) => padState.down.has(button));
    },
    get pad() {
      return usingPad;
    },
    touchJump(down) {
      buttonJump = down;
    },
    touchGrab(down) {
      buttonGrab = down;
    },
    poll() {
      // In the background, the controller is someone else's business.
      if (document.hidden) {
        padState = readPads([]);
        wasAway = true;
        return;
      }
      let pads: (Gamepad | null)[] = [];
      // Browsers only offer controllers to secure (https or localhost) pages; elsewhere this is missing or throws.
      try { pads = [...(navigator.getGamepads?.() ?? [])]; } catch { /* No controllers here. */ }
      const before = padState.down;
      padState = readPads(pads);
      if (isActive(padState)) usingPad = true;
      if (wasAway) {
        wasAway = false;
        return;
      }
      for (const pose of POSES) if (newPress([POSE_BUTTONS[pose]], before, padState.down)) onPose(pose);
      if (newPress(GRAB_BUTTONS, before, padState.down)) onGrab();
      if (newPress(SHOVE_BUTTONS, before, padState.down)) onShove();
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', letGo);
      // The area's own listeners go away with it.
    },
  };
}
