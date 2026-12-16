/**
 * Turns keys and drags into a direction and a shove button. Dragging anywhere in `area`
 * works like a joystick that appears under your finger or mouse. Holding Space or Enter, or
 * pressing and holding `button`, charges a shove; letting go shoves.
 */
export interface Controls {
  /** Each part is -1 to 1, and the whole is never longer than 1. */
  readonly dir: [number, number];
  destroy(): void;
}

const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
};
const SHOVE_KEYS = new Set(['Space', 'Enter', 'NumpadEnter']);
const STICK_SIZE = 44;

export function createControls(
  area: HTMLElement,
  stick: HTMLElement,
  button: HTMLElement,
  onCharge: () => void,
  onShove: () => void,
): Controls {
  const held = new Set<string>();
  /** What's holding the shove down: a key code or a pointer id. Shoves when the last lets go. */
  const charging = new Set<string | number>();
  let drag: { id: number; x: number; y: number } | null = null;
  let dragDir: [number, number] = [0, 0];

  function press(what: string | number) {
    if (charging.size === 0) onCharge();
    charging.add(what);
    button.classList.add('is-down');
  }
  function release(what: string | number) {
    if (!charging.delete(what) || charging.size > 0) return;
    button.classList.remove('is-down');
    onShove();
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code in KEYS) {
      held.add(e.code);
      e.preventDefault();
    } else if (SHOVE_KEYS.has(e.code)) {
      // Leave other buttons, like mute, to work with the keyboard as usual.
      if (e.target instanceof HTMLButtonElement && e.target !== button) return;
      e.preventDefault();
      if (!e.repeat) press(e.code);
    }
  }
  function onKeyUp(e: KeyboardEvent) {
    held.delete(e.code);
    if (SHOVE_KEYS.has(e.code)) release(e.code);
  }

  function endDrag() {
    drag = null;
    dragDir = [0, 0];
    stick.hidden = true;
  }
  /** Letting go while the window is in the background never reaches us. */
  function letGo() {
    held.clear();
    endDrag();
    for (const what of [...charging]) release(what);
  }

  function onPointerDown(e: PointerEvent) {
    if (drag || e.button !== 0 || (e.target as Element).closest('button')) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    area.setPointerCapture(e.pointerId);
    const box = area.getBoundingClientRect();
    stick.style.left = `${e.clientX - box.left}px`;
    stick.style.top = `${e.clientY - box.top}px`;
    stick.style.setProperty('--x', '0px');
    stick.style.setProperty('--y', '0px');
    stick.hidden = false;
  }
  function onPointerMove(e: PointerEvent) {
    if (e.pointerId !== drag?.id) return;
    const x = (e.clientX - drag.x) / STICK_SIZE;
    const y = (e.clientY - drag.y) / STICK_SIZE;
    const length = Math.hypot(x, y);
    const shrink = Math.max(1, length);
    // Ignore tiny wobbles, then go full speed, so it's easy for small hands.
    dragDir = length < 0.2 ? [0, 0] : [x / length, y / length];
    stick.style.setProperty('--x', `${(x / shrink) * STICK_SIZE}px`);
    stick.style.setProperty('--y', `${(y / shrink) * STICK_SIZE}px`);
  }
  const onPointerEnd = (e: PointerEvent) => { if (e.pointerId === drag?.id) endDrag(); };

  function onButtonDown(e: PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    press(e.pointerId);
  }
  const onButtonUp = (e: PointerEvent) => release(e.pointerId);

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', letGo);
  area.addEventListener('pointerdown', onPointerDown);
  area.addEventListener('pointermove', onPointerMove);
  area.addEventListener('pointerup', onPointerEnd);
  area.addEventListener('pointercancel', onPointerEnd);
  button.addEventListener('pointerdown', onButtonDown);
  button.addEventListener('pointerup', onButtonUp);
  button.addEventListener('pointercancel', onButtonUp);
  // A long press would otherwise open a menu on some phones.
  button.addEventListener('contextmenu', (e) => e.preventDefault());
  stick.hidden = true;

  return {
    get dir(): [number, number] {
      if (drag) return dragDir;
      let x = 0;
      let y = 0;
      for (const code of held) {
        x += KEYS[code]![0];
        y += KEYS[code]![1];
      }
      x = Math.sign(x);
      y = Math.sign(y);
      const length = Math.hypot(x, y) || 1;
      return [x / length, y / length];
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', letGo);
      // The area's and button's own listeners go away with them.
    },
  };
}
