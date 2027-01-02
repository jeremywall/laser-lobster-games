/**
 * Keys, mouse, and touch.
 *
 * - **Mouse:** click the game to lock the pointer, then move to aim and hold the button to fire.
 *   The right button zooms: the sniper's scope, or in 3rd person, in over your shoulder. Escape lets go of the pointer.
 * - **Touch:** dragging on the left half is a joystick that appears under your thumb, and
 *   dragging anywhere else aims. Fire, Jump, and Swap are buttons on screen. Pushing the
 *   joystick right out to the edge of its circle sprints.
 * - **Sprint** (see sprint.ts): hold Left Shift, or double-tap forward (W or ↑) and keep holding it.
 * - **Slide** (see slide.ts): press C while sprinting; it runs on once you let go, and a second press cancels it. Not Ctrl:
 *   with W held, Ctrl+W would close the tab.
 * - **Use** (see use.ts): hold G, or □, next to something you can use. As a ghost they drop gifts instead.
 *   Beside a vehicle it gets you in, and in one it gets you out, or behind the wheel if the driver's gone.
 * - **Driving** (see vehicles.ts): the move keys, the left stick or the touch joystick steer and go, R2 and L2 are gas and
 *   brake, and jump honks. A passenger looks and shoots as on foot.
 * - **Game controllers:** see gamepad.ts. They're read once a frame, in `poll`.
 */
import { BUTTON, CROUCH_BUTTONS, isActive, newPresses, readPads } from './gamepad.ts';
import type { PadState } from './gamepad.ts';

/**
 * A number picks that weapon slot (or, with the dance wheel open, that dance). `reload` reloads
 * your gun, with limited ammo (and drops a gift, as a ghost). `view` switches between 1st and 3rd
 * person, and `shoulder` swaps which shoulder the 3rd-person camera looks over (X). `disguise` turns you into the disguise you carry (T, see disguise.ts). `gift` drops a ghost's gift (while you're in, holding the same key is Use). `emote` opens or closes the dance wheel (B). `up` and
 * `down` are a controller's d-pad: up opens the dance wheel, and with it open, the d-pad picks a
 * dance (see dances.ts); otherwise down is `disguise`. `sprint` is a controller's L3, which turns sprinting on (see sprint.ts). `quality` steps the Quality setting on to the next one (a controller's
 * Share button). `auto` switches it to Auto, only while "Try Auto quality" shows (Y, or a controller's Options; see tip.ts).
 */
export type Press = 'jump' | 'next' | 'prev' | 'reload' | 'view' | 'shoulder' | 'quality' | 'auto' | 'disguise' | 'gift' | 'emote' | 'up' | 'down' | 'sprint' | number;

export interface Controls {
  /** [right, forward]. Each part is -1 to 1, and the whole is never longer than 1. */
  readonly stick: [number, number];
  readonly firing: boolean;
  readonly zooming: boolean;
  /** Holding the gun up to aim, which only a controller does (L2). */
  readonly aiming: boolean;
  /** Driving a vehicle with a controller: R2 is the gas and L2 the brake. The stick or the keys do both as well (see driveFrom in vehicles.ts). */
  readonly gas: boolean;
  readonly brake: boolean;
  /** Whether the mouse pointer is locked to the game. */
  readonly locked: boolean;
  /** The controller's right stick: [right, down], each -1 to 1. */
  readonly look: [number, number];
  /** Whether a game controller was the last thing used. */
  readonly pad: boolean;
  /** Holding jump (Space or ✕), which floats a ghost up. */
  readonly rising: boolean;
  /** Holding crouch (C or Shift, or ○), which floats a ghost down. */
  readonly sinking: boolean;
  /** Holding crouch to slide (C, R3 or ○, not Shift, which sprints): a press while sprinting slides (see slide.ts). */
  readonly crouching: boolean;
  /** Holding Use (G or □), which opens a loot box or gets you in or out of a vehicle (see use.ts). */
  readonly using: boolean;
  /**
   * Asking to sprint from the keyboard or a touch screen: holding Shift, holding forward after a
   * double-tap, or the touch joystick pushed out to the edge. A controller's L3 is a press instead.
   */
  readonly sprinting: boolean;
  /** Reads game controllers. Call once a frame. */
  poll(): void;
  /** For the on-screen Fire button. */
  setTouchFire(on: boolean): void;
  destroy(): void;
}

const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, 1], KeyW: [0, 1],
  ArrowDown: [0, -1], KeyS: [0, -1],
};
/** What each key does when it goes down. The numbers pick a map in the vote, and a weapon after it. */
export const PRESSES: Record<string, Press> = {
  Space: 'jump', KeyQ: 'prev', KeyE: 'next', KeyR: 'reload', KeyV: 'view', KeyX: 'shoulder', KeyG: 'gift', KeyB: 'emote', KeyT: 'disguise', KeyY: 'auto',
  Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Digit6: 5, Digit7: 6,
};
const FIRE_KEYS = new Set(['KeyF', 'Enter', 'NumpadEnter']);
/** Crouch, which floats a ghost down. Shift also sprints, while you're still in. */
const DOWN_KEYS = new Set(['KeyC', 'ShiftLeft', 'ShiftRight']);
/** Held, it uses things. Pressed, it drops a ghost's gift. */
const USE_KEY = 'KeyG';
const SPRINT_KEYS = new Set(['ShiftLeft', 'ShiftRight']);
const FORWARD_KEYS = new Set(['KeyW', 'ArrowUp']);
/** Two presses of forward this close together, in milliseconds, sprint for as long as it's held. */
export const DOUBLE_TAP_MS = 300;
const STICK_SIZE = 48;
/** The touch joystick sprints once it's pushed this far out, as a share of its circle: right to the edge. */
export const TOUCH_SPRINT_EDGE = 0.95;

export function createControls(
  area: HTMLElement,
  knob: HTMLElement,
  onPress: (press: Press) => void,
  onLook: (dx: number, dy: number) => void,
  /** Easy controls use the keyboard alone, so the mouse never locks. */
  isEasy: () => boolean,
): Controls {
  const held = new Set<string>();
  let fireKeys = 0;
  let mouseFire = false;
  let touchFire = false;
  let zoomKey = false;
  let zoomMouse = false;
  let thumb: { id: number; x: number; y: number } | null = null;
  let thumbStick: [number, number] = [0, 0];
  /** The touch joystick is out at the edge of its circle. */
  let thumbEdge = false;
  /** When forward was last pressed, and whether it's held after a double-tap. */
  let forwardAt = -Infinity;
  let tapSprint = false;
  let look: { id: number; x: number; y: number } | null = null;
  /** Some browsers refuse to lock the pointer. Then dragging aims instead. */
  let canLock = 'requestPointerLock' in area;
  let padState: PadState = readPads([]);
  let usingPad = false;
  const notPad = () => { usingPad = false; };

  const isLocked = () => document.pointerLockElement === area;

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Space and Enter on a button press that button instead.
    if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return;
    usingPad = false;
    if (e.code in KEYS) {
      held.add(e.code);
      e.preventDefault();
      if (FORWARD_KEYS.has(e.code) && !e.repeat) {
        if (e.timeStamp - forwardAt < DOUBLE_TAP_MS) tapSprint = true;
        forwardAt = e.timeStamp;
      }
    } else if (FIRE_KEYS.has(e.code)) {
      e.preventDefault();
      if (!e.repeat) held.add(e.code);
      fireKeys = [...held].filter((c) => FIRE_KEYS.has(c)).length;
    } else if (e.code === 'KeyZ') {
      zoomKey = true;
    } else if (DOWN_KEYS.has(e.code)) {
      held.add(e.code);
    } else if (e.code in PRESSES) {
      e.preventDefault();
      // Space is also held, to float a ghost up, and G to use things.
      if (e.code === 'Space' || e.code === USE_KEY) held.add(e.code);
      if (!e.repeat) onPress(PRESSES[e.code]!);
    }
  }
  function onKeyUp(e: KeyboardEvent) {
    held.delete(e.code);
    if (![...held].some((c) => FORWARD_KEYS.has(c))) tapSprint = false;
    fireKeys = [...held].filter((c) => FIRE_KEYS.has(c)).length;
    if (e.code === 'KeyZ') zoomKey = false;
  }

  function endThumb() {
    thumb = null;
    thumbStick = [0, 0];
    thumbEdge = false;
    knob.hidden = true;
  }
  /** Letting go while the window is in the background never reaches us. */
  function letGo() {
    held.clear();
    tapSprint = false;
    fireKeys = 0;
    mouseFire = touchFire = zoomKey = zoomMouse = false;
    padState = readPads([]);
    endThumb();
    look = null;
  }

  /**
   * Browsers send pointerdown and pointerup only for the first button pressed and the last one
   * let go. Pressing fire while already holding zoom arrives as a pointermove, so read which
   * buttons are held from every mouse event.
   */
  function readButtons(e: PointerEvent) {
    mouseFire = (e.buttons & 1) !== 0;
    zoomMouse = (e.buttons & 2) !== 0;
  }

  function onPointerDown(e: PointerEvent) {
    usingPad = false;
    if ((e.target as Element).closest('button')) return;
    if (e.pointerType === 'mouse') {
      if (isEasy()) return;
      if (isLocked()) {
        readButtons(e);
        return;
      }
      if (e.button !== 0) return;
      if (canLock) {
        area.requestPointerLock()?.catch?.(() => { canLock = false; });
        return;
      }
    }
    const box = area.getBoundingClientRect();
    const x = e.clientX - box.left;
    if (e.pointerType !== 'mouse' && !thumb && x < box.width / 2) {
      thumb = { id: e.pointerId, x: e.clientX, y: e.clientY };
      knob.style.left = `${x}px`;
      knob.style.top = `${e.clientY - box.top}px`;
      knob.style.setProperty('--x', '0px');
      knob.style.setProperty('--y', '0px');
      knob.hidden = false;
    } else if (!look) {
      look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    } else {
      return;
    }
    area.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: PointerEvent) {
    if (isLocked() && e.pointerType === 'mouse') {
      readButtons(e);
      onLook(e.movementX, e.movementY);
      return;
    }
    if (e.pointerId === thumb?.id) {
      const x = (e.clientX - thumb.x) / STICK_SIZE;
      const y = (e.clientY - thumb.y) / STICK_SIZE;
      const length = Math.hypot(x, y);
      const shrink = Math.max(1, length);
      thumbStick = length < 0.2 ? [0, 0] : [x / shrink, -y / shrink];
      thumbEdge = length >= TOUCH_SPRINT_EDGE;
      knob.style.setProperty('--x', `${(x / shrink) * STICK_SIZE}px`);
      knob.style.setProperty('--y', `${(y / shrink) * STICK_SIZE}px`);
    } else if (e.pointerId === look?.id) {
      onLook(e.clientX - look.x, e.clientY - look.y);
      look = { id: look.id, x: e.clientX, y: e.clientY };
    }
  }
  function onPointerEnd(e: PointerEvent) {
    if (e.pointerType === 'mouse') {
      if (isLocked()) readButtons(e);
      else mouseFire = zoomMouse = false;
    }
    if (e.pointerId === thumb?.id) endThumb();
    if (e.pointerId === look?.id) look = null;
  }
  const onLockChange = () => {
    if (!isLocked()) mouseFire = zoomMouse = false;
  };
  const onLockError = () => { canLock = false; };
  const noMenu = (e: Event) => e.preventDefault();
  function onWheel(e: WheelEvent) {
    if (!isLocked()) return;
    e.preventDefault();
    if (Math.abs(e.deltaY) > 4) onPress(e.deltaY > 0 ? 'next' : 'prev');
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', letGo);
  document.addEventListener('pointerlockchange', onLockChange);
  document.addEventListener('pointerlockerror', onLockError);
  area.addEventListener('pointerdown', onPointerDown);
  area.addEventListener('pointermove', onPointerMove);
  area.addEventListener('pointerup', onPointerEnd);
  area.addEventListener('pointercancel', onPointerEnd);
  area.addEventListener('contextmenu', noMenu);
  area.addEventListener('wheel', onWheel, { passive: false });
  area.addEventListener('mousemove', notPad);
  knob.hidden = true;

  return {
    get stick(): [number, number] {
      if (thumb) return thumbStick;
      if (padState.move[0] !== 0 || padState.move[1] !== 0) return padState.move;
      let x = 0;
      let y = 0;
      for (const code of held) {
        if (!(code in KEYS)) continue;
        x += KEYS[code]![0];
        y += KEYS[code]![1];
      }
      x = Math.sign(x);
      y = Math.sign(y);
      const length = Math.hypot(x, y) || 1;
      return [x / length, y / length];
    },
    get firing() {
      return fireKeys > 0 || mouseFire || touchFire || padState.firing;
    },
    get zooming() {
      return zoomKey || zoomMouse || padState.zooming;
    },
    get aiming() {
      return padState.aiming;
    },
    get gas() {
      return padState.firing;
    },
    get brake() {
      return padState.aiming;
    },
    get look() {
      return padState.look;
    },
    get pad() {
      return usingPad;
    },
    get rising() {
      return held.has('Space') || padState.down.has(BUTTON.cross);
    },
    get sprinting() {
      if (thumb) return thumbEdge;
      return tapSprint || [...held].some((c) => SPRINT_KEYS.has(c));
    },
    get crouching() {
      return held.has('KeyC') || CROUCH_BUTTONS.some((b) => padState.down.has(b));
    },
    get using() {
      return held.has(USE_KEY) || padState.down.has(BUTTON.square);
    },
    get sinking() {
      return [...held].some((c) => DOWN_KEYS.has(c)) || padState.down.has(BUTTON.circle);
    },
    poll() {
      let pads: (Gamepad | null)[] = [];
      // Browsers only offer controllers to secure (https or localhost) pages; elsewhere this is missing or throws.
      try { pads = navigator.getGamepads?.() ?? []; } catch { /* No controllers here. */ }
      const before = padState.down;
      padState = readPads([...pads]);
      if (isActive(padState)) usingPad = true;
      for (const press of newPresses(before, padState.down)) onPress(press);
    },
    get locked() {
      return isLocked();
    },
    setTouchFire(on) {
      touchFire = on;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', letGo);
      document.removeEventListener('pointerlockchange', onLockChange);
      document.removeEventListener('pointerlockerror', onLockError);
      if (isLocked()) document.exitPointerLock();
      // The area's own listeners go away with it.
    },
  };
}
