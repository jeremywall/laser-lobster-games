/**
 * Keys and drags. Up and down walk, left and right turn. Dragging anywhere in `area` works like
 * a joystick that appears under your finger or mouse.
 */
export interface Controls {
  /** -1 turns right, 1 turns left. */
  readonly turn: number;
  /** 1 walks forward, -1 backs up. */
  readonly forward: number;
  destroy(): void;
}

const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [1, 0], KeyA: [1, 0],
  ArrowRight: [-1, 0], KeyD: [-1, 0],
  ArrowUp: [0, 1], KeyW: [0, 1],
  ArrowDown: [0, -1], KeyS: [0, -1],
};
const STICK_SIZE = 48;

export function createControls(area: HTMLElement, knob: HTMLElement, onGlow: () => void): Controls {
  const held = new Set<string>();
  let drag: { id: number; x: number; y: number } | null = null;
  let stick: [number, number] = [0, 0];

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code in KEYS) {
      held.add(e.code);
      e.preventDefault();
    } else if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      if (!e.repeat) onGlow();
    }
  }
  const onKeyUp = (e: KeyboardEvent) => held.delete(e.code);

  function endDrag() {
    drag = null;
    stick = [0, 0];
    knob.hidden = true;
  }
  /** Letting go while the window is in the background never reaches us. */
  function letGo() {
    held.clear();
    endDrag();
  }

  function onPointerDown(e: PointerEvent) {
    if (drag || e.button !== 0 || (e.target as Element).closest('button')) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    area.setPointerCapture(e.pointerId);
    const box = area.getBoundingClientRect();
    knob.style.left = `${e.clientX - box.left}px`;
    knob.style.top = `${e.clientY - box.top}px`;
    knob.style.setProperty('--x', '0px');
    knob.style.setProperty('--y', '0px');
    knob.hidden = false;
  }
  function onPointerMove(e: PointerEvent) {
    if (e.pointerId !== drag?.id) return;
    const x = (e.clientX - drag.x) / STICK_SIZE;
    const y = (e.clientY - drag.y) / STICK_SIZE;
    const length = Math.hypot(x, y);
    const shrink = Math.max(1, length);
    // Ignore tiny wobbles. Turning is gentler near the middle, so you can aim down a corridor.
    const sx = Math.abs(x / shrink) < 0.2 ? 0 : x / shrink;
    const sy = Math.abs(y / shrink) < 0.3 ? 0 : y / shrink;
    stick = [-sx * Math.abs(sx), sy === 0 ? 0 : -Math.sign(sy)];
    knob.style.setProperty('--x', `${(x / shrink) * STICK_SIZE}px`);
    knob.style.setProperty('--y', `${(y / shrink) * STICK_SIZE}px`);
  }
  const onPointerEnd = (e: PointerEvent) => { if (e.pointerId === drag?.id) endDrag(); };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', letGo);
  area.addEventListener('pointerdown', onPointerDown);
  area.addEventListener('pointermove', onPointerMove);
  area.addEventListener('pointerup', onPointerEnd);
  area.addEventListener('pointercancel', onPointerEnd);
  knob.hidden = true;

  const keys = (axis: 0 | 1) => {
    let total = 0;
    for (const code of held) total += KEYS[code]![axis];
    return Math.sign(total);
  };
  return {
    get turn() { return drag ? stick[0] : keys(0); },
    get forward() { return drag ? stick[1] : keys(1); },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', letGo);
      // The area's own listeners go away with it.
    },
  };
}
