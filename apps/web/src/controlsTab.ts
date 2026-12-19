/**
 * Which input a game's details panel lists the controls for first: a controller if one has been
 * used, touch on a touch-first device, else the keyboard.
 *
 * Browsers hide a controller from a page until one of its buttons is pressed or a stick moved
 * while the page is open, so "has a controller" means "a controller has been used on this page".
 * This device remembers (in localStorage) that it has used one, so the panel opens on 🎮 next time
 * too. Browsers only offer controllers on https pages or localhost; elsewhere there's never one.
 *
 * `startingTab` and `controlsFor` work on plain values, so the tests can run them without a browser.
 */
import type { GameControl } from '@lobster/game-sdk';

export type ControlsTab = 'pad' | 'keys' | 'touch';

/** The tabs, in the order the panel shows them. */
export const CONTROLS_TABS: { tab: ControlsTab; label: string; none: string }[] = [
  { tab: 'pad', label: '🎮 Controller', none: 'No controller support yet.' },
  { tab: 'keys', label: '⌨️ Keyboard', none: 'No keyboard controls yet.' },
  { tab: 'touch', label: '👆 Touch', none: 'No touch controls yet.' },
];

const PAD_KEY = 'laser-lobster-used-pad';

/** The tab to start on: a controller first, then a touch screen, else the keyboard. */
export function startingTab(device: { hasPad: boolean; coarse: boolean }): ControlsTab {
  if (device.hasPad) return 'pad';
  if (device.coarse) return 'touch';
  return 'keys';
}

/** A game's controls for one input, as [action, what does it] rows. Actions it can't do are left out. */
export function controlsFor(controls: readonly GameControl[], tab: ControlsTab): [string, string][] {
  return controls.flatMap((c) => (c[tab] ? [[c.action, c[tab]] as [string, string]] : []));
}

/** Whether a controller is showing on this page now. */
export function padConnected(): boolean {
  try {
    return typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function'
      && Array.from(navigator.getGamepads()).some(Boolean);
  } catch {
    return false; // Not a secure page, or the browser won't share controllers here.
  }
}

/** Remembers that this device has used a controller. */
export function rememberPad(): void {
  try {
    localStorage.setItem(PAD_KEY, '1');
  } catch { /* Storage is off; the panel just won't remember. */ }
}

/** Whether this device has used a controller here before. */
export function usedPadBefore(): boolean {
  try {
    return localStorage.getItem(PAD_KEY) === '1';
  } catch {
    return false;
  }
}

/** Whether the main pointer is a finger. */
export const coarsePointer = () =>
  typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** The tab this device should start on. `padNow` is whether the controller is the last thing used on the site. */
export const deviceTab = (padNow = false) =>
  startingTab({ hasPad: padNow || padConnected() || usedPadBefore(), coarse: coarsePointer() });
