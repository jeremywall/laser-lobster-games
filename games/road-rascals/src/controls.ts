/**
 * Keys and touch buttons. Arrow keys (or WASD) steer and drive, and Space or Enter uses your
 * item. On a touch screen, there are left and right buttons, a brake, and an item button, and
 * the kart drives itself.
 */
export interface Controls {
  /** [steer, gas]: steer is -1 (left) to 1 (right), and gas is -1 (brake) to 1. */
  readonly drive: [number, number];
  /** Call once per frame with the seconds since the last, so steering can ease in and out. */
  update(dt: number): void;
  destroy(): void;
}

/** How fast steering moves toward what's pressed, per second (so full lock takes 0.2 s), and back to centre. */
export const STEER_IN = 5;
export const STEER_OUT = 8;

/** Moves `now` toward `target` by at most the ramp's share of `dt`, so it's the same at any frame rate. */
export function easeSteer(now: number, target: number, dt: number): number {
  // Going from one side to the other counts as coming back first, which feels the same as letting go.
  const rate = target === 0 || (now !== 0 && Math.sign(target) !== Math.sign(now)) ? STEER_OUT : STEER_IN;
  const move = rate * dt;
  return Math.abs(target - now) <= move ? target : now + Math.sign(target - now) * move;
}

const KEYS = ['ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD', 'ArrowUp', 'KeyW', 'ArrowDown', 'KeyS'];

export function createControls(
  pad: { left: HTMLElement; right: HTMLElement; brake: HTMLElement },
  onItem: () => void,
  /** Whether the on-screen buttons are what's in use, so the kart drives itself. */
  touch: () => boolean,
): Controls {
  const held = new Set<string>();
  const pressed = new Set<string>();
  const has = (...codes: string[]) => codes.some((c) => held.has(c));

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (KEYS.includes(e.code)) {
      held.add(e.code);
      e.preventDefault();
    } else if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') && !(e.target instanceof HTMLButtonElement)) {
      // Space and Enter on a button press that button instead.
      e.preventDefault();
      if (!e.repeat) onItem();
    }
  }
  const onKeyUp = (e: KeyboardEvent) => held.delete(e.code);
  /** Letting go while the window is in the background never reaches us. */
  const letGo = () => {
    held.clear();
    pressed.clear();
  };

  const cleanups: (() => void)[] = [];
  for (const [name, node] of Object.entries(pad)) {
    const down = (e: PointerEvent) => {
      pressed.add(name);
      node.setPointerCapture(e.pointerId);
      e.preventDefault();
    };
    const up = () => pressed.delete(name);
    node.addEventListener('pointerdown', down);
    node.addEventListener('pointerup', up);
    node.addEventListener('pointercancel', up);
    node.addEventListener('lostpointercapture', up);
    cleanups.push(() => {
      node.removeEventListener('pointerdown', down);
      node.removeEventListener('pointerup', up);
      node.removeEventListener('pointercancel', up);
      node.removeEventListener('lostpointercapture', up);
    });
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', letGo);

  let steer = 0;
  const wanted = () => (has('ArrowRight', 'KeyD') || pressed.has('right') ? 1 : 0) - (has('ArrowLeft', 'KeyA') || pressed.has('left') ? 1 : 0);

  return {
    get drive(): [number, number] {
      const gas = (has('ArrowUp', 'KeyW') ? 1 : 0) - (has('ArrowDown', 'KeyS') || pressed.has('brake') ? 1 : 0);
      return [steer, touch() && !has(...KEYS) ? (pressed.has('brake') ? -1 : 1) : gas];
    },
    update(dt: number) {
      steer = easeSteer(steer, wanted(), dt);
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', letGo);
      cleanups.forEach((fn) => fn());
    },
  };
}
