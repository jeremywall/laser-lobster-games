import { PadMenu, readPads } from './gamepad.ts';
import type { Direction } from './gamepad.ts';

/** Keys and game controllers. Touch and the mouse press the buttons on screen themselves. */

export interface Handlers {
  step(direction: Direction): void;
  press(): void;
  turn(by: -1 | 1): void;
}

const STEPS: Record<string, Direction> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
};
const TURNS: Record<string, -1 | 1> = { KeyQ: -1, KeyE: 1 };
const PRESSES = ['Enter', 'NumpadEnter', 'Space'];

export function createControls({ step, press, turn }: Handlers) {
  const menu = new PadMenu();

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const direction = STEPS[e.code];
    const by = TURNS[e.code];
    if (direction) {
      e.preventDefault();
      step(direction);
    } else if (by) {
      if (!e.repeat) turn(by);
    } else if (PRESSES.includes(e.code) && !(e.target instanceof HTMLButtonElement)) {
      // A button that has the browser's own focus, such as Mute, gets the key instead.
      e.preventDefault();
      if (!e.repeat) press();
    }
  }
  window.addEventListener('keydown', onKeyDown);

  return {
    /** Reads the game controllers. Call once a frame. */
    poll(now: number) {
      if (document.hidden) return;
      let pads: readonly (Gamepad | null)[] = [];
      // Browsers only offer controllers to secure (https or localhost) pages; elsewhere this is missing or throws.
      try { pads = navigator.getGamepads?.() ?? []; } catch { /* No controllers here. */ }
      const did = menu.read(readPads(pads), now);
      if (did.turn) turn(did.turn);
      if (did.step) step(did.step);
      if (did.press) press();
    },
    destroy() { window.removeEventListener('keydown', onKeyDown); },
  };
}
