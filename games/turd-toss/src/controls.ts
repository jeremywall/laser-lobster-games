/**
 * Turns keys and drags into steering. Dragging anywhere in `area` works like a joystick
 * that appears under your finger or mouse: up walks, left and right turn.
 */
export interface Controls {
  /** Both are -1 to 1. Turning right and walking forward are positive. */
  readonly steer: { turn: number; walk: number };
  destroy(): void;
}

const STICK_SIZE = 44;

export function createControls(area: HTMLElement, stick: HTMLElement, onThrow: () => void): Controls {
  const held = new Set<string>();
  let drag: { id: number; x: number; y: number } | null = null;
  let dragSteer = { turn: 0, walk: 0 };

  const has = (...codes: string[]) => codes.some((c) => held.has(c));
  const KEYS = ['ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD', 'ArrowUp', 'KeyW', 'ArrowDown', 'KeyS'];

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (KEYS.includes(e.code)) {
      held.add(e.code);
      e.preventDefault();
    } else if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      if (!e.repeat) onThrow();
    }
  }
  const onKeyUp = (e: KeyboardEvent) => held.delete(e.code);

  function endDrag() {
    drag = null;
    dragSteer = { turn: 0, walk: 0 };
    stick.hidden = true;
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
    const shrink = Math.max(1, Math.hypot(x, y));
    const dead = (n: number) => (Math.abs(n) < 0.2 ? 0 : n);
    // Ignore tiny wobbles. Turning is a bit hair-trigger, so it saturates a little sooner.
    dragSteer = { turn: Math.max(-1, Math.min(1, dead(x / shrink) * 1.4)), walk: -dead(y / shrink) };
    stick.style.setProperty('--x', `${(x / shrink) * STICK_SIZE}px`);
    stick.style.setProperty('--y', `${(y / shrink) * STICK_SIZE}px`);
  }
  const onPointerEnd = (e: PointerEvent) => { if (e.pointerId === drag?.id) endDrag(); };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', letGo);
  area.addEventListener('pointerdown', onPointerDown);
  area.addEventListener('pointermove', onPointerMove);
  area.addEventListener('pointerup', onPointerEnd);
  area.addEventListener('pointercancel', onPointerEnd);
  stick.hidden = true;

  return {
    get steer() {
      if (drag) return dragSteer;
      const axis = (plus: string[], minus: string[]) => Number(has(...plus)) - Number(has(...minus));
      return {
        turn: axis(['ArrowRight', 'KeyD'], ['ArrowLeft', 'KeyA']),
        walk: axis(['ArrowUp', 'KeyW'], ['ArrowDown', 'KeyS']),
      };
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', letGo);
      // The area's own listeners go away with it.
    },
  };
}
