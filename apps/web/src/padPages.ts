/**
 * A game controller on the site's own pages (the home page, the About page, the lobby, the game browser and its
 * details panel, the toasts). pad.ts turns the controller into actions; padNav.ts picks where
 * focus goes; this file does them to the page.
 *
 * It polls `navigator.getGamepads()` once a frame only while the page is showing, a controller is
 * plugged in and no game is on (a game owns the controller; see `pausePad`), so a page with no
 * controller costs nothing. Browsers only offer controllers on secure pages (https or localhost):
 * on a plain-http LAN address `getGamepads` is missing or throws, and the pages carry on without.
 *
 * Once the controller is used, `<html>` gets the `using-pad` class, which shows a big focus ring
 * (style.css). The mouse, touch or keyboard takes it away again.
 */
import { mergePads, PadReader } from './pad.ts';
import type { Dir, PadAction } from './pad.ts';
import { pickNext, shelfStep } from './padNav.ts';
import type { Rect } from './padNav.ts';
import { rememberPad } from './controlsTab.ts';

const USING_PAD = 'using-pad';
const FOCUSABLE = 'button, input, select, textarea, a[href], [tabindex]';
/** Text boxes, where left and right move the caret instead of focus. */
const TEXT_TYPES = new Set(['text', 'search', 'email', 'url', 'tel', 'password', 'number', '']);

const reader = new PadReader();
let paused = 0;
let frame = 0;
let started = false;
let startHandler: ((focused: HTMLElement | null) => void) | null = null;

function readPads(): (Gamepad | null)[] {
  try {
    return typeof navigator.getGamepads === 'function' ? Array.from(navigator.getGamepads()) : [];
  } catch {
    return []; // Not a secure page, or the browser won't share controllers here.
  }
}

function schedule(): void {
  if (frame || paused > 0 || document.visibilityState !== 'visible') return;
  if (!readPads().some(Boolean)) return;
  frame = requestAnimationFrame(tick);
}

function stop(): void {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
}

function tick(now: number): void {
  frame = 0;
  if (paused > 0 || document.visibilityState !== 'visible') return;
  const pads = readPads();
  if (!pads.some(Boolean)) return; // The last one was unplugged; gamepadconnected starts us again.
  for (const action of reader.update(mergePads(pads), now)) act(action);
  frame = requestAnimationFrame(tick);
}

/** Starts listening for controllers. Call once, when the site starts. */
export function startPadPages(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  window.addEventListener('gamepadconnected', schedule);
  // So a game's details panel opens on its controller controls, now and on later visits.
  window.addEventListener('gamepadconnected', rememberPad);
  window.addEventListener('gamepaddisconnected', schedule);
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'visible' ? schedule() : stop()));
  const dropPad = () => document.documentElement.classList.remove(USING_PAD);
  window.addEventListener('pointerdown', dropPad, true);
  window.addEventListener('keydown', dropPad, true);
  window.addEventListener('wheel', dropPad, { capture: true, passive: true });
  window.addEventListener('mousemove', (e) => {
    if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) dropPad();
  }, { capture: true, passive: true });
  schedule();
}

/**
 * Stops the pages reading the controller, while a game is on. Returns the function that hands it
 * back; whatever is held then is ignored until it's let go, so it doesn't press anything.
 */
export function pausePad(): () => void {
  paused++;
  stop();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    paused--;
    if (paused === 0) {
      reader.ignoreHeld();
      schedule();
    }
  };
}

/** What Start / Options does on this page (the lobby's game browser). Returns the function that removes it. */
export function onPadStart(handler: (focused: HTMLElement | null) => void): () => void {
  startHandler = handler;
  return () => {
    if (startHandler === handler) startHandler = null;
  };
}

/** Whether the controller is the last thing used, so a new panel should focus its main action. */
export const padInUse = () => document.documentElement.classList.contains(USING_PAD);

/** The open modal dialog on top, which keeps focus inside it, or the whole page. */
function scope(): HTMLElement {
  const dialogs = document.querySelectorAll<HTMLDialogElement>('dialog[open]');
  return dialogs[dialogs.length - 1] ?? document.body;
}

function isFocusable(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement) || !el.matches(FOCUSABLE)) return false;
  if (el.tabIndex < 0 || (el as HTMLButtonElement).disabled || el.closest('[inert]')) return false;
  if (el instanceof HTMLInputElement && el.type === 'hidden') return false;
  return el.getClientRects().length > 0 && (el.checkVisibility?.({ visibilityProperty: true }) ?? true);
}

function focusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll(FOCUSABLE)).filter(isFocusable);
}

/** Where a thing is on screen. A colour swatch is its round label; its radio has no size. */
function rectOf(el: HTMLElement): Rect {
  const box = el instanceof HTMLInputElement && el.type === 'radio' ? el.closest('label') ?? el : el;
  return box.getBoundingClientRect();
}

function focusOn(el: HTMLElement): void {
  el.focus({ preventScroll: true });
  const box = el instanceof HTMLInputElement && el.type === 'radio' ? el.closest('label') ?? el : el;
  box.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/** Focuses the main action in `root`: the first `data-pad-default` that can take it, else the first game tile or thing. */
export function padFocusDefault(root: HTMLElement = scope()): void {
  const choice = Array.from(root.querySelectorAll('[data-pad-default]')).find(isFocusable)
    ?? Array.from(root.querySelectorAll('.tile')).find(isFocusable)
    ?? focusables(root)[0];
  if (choice) focusOn(choice);
}

const isTextBox = (el: Element): el is HTMLInputElement =>
  el instanceof HTMLInputElement && TEXT_TYPES.has(el.type);

function moveCaret(input: HTMLInputElement, way: number): void {
  try {
    const at = Math.max(0, Math.min(input.value.length, (way < 0 ? input.selectionStart : input.selectionEnd) ?? 0) + way);
    input.setSelectionRange(at, at);
  } catch { /* This kind of box has no caret to move. */ }
}

/** Steps a pick list to its next or previous option, as if picked from its list. */
function stepSelect(select: HTMLSelectElement, way: number): void {
  const next = select.selectedIndex + way;
  if (next < 0 || next >= select.options.length) return;
  select.selectedIndex = next;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

function move(focused: HTMLElement, dir: Dir, root: HTMLElement): void {
  const sideways = dir === 'left' || dir === 'right';
  const way = dir === 'left' ? -1 : 1;
  if (sideways && isTextBox(focused)) return moveCaret(focused, way);
  if (sideways && focused instanceof HTMLSelectElement) return stepSelect(focused, way);
  const targets = focusables(root).filter((el) => el !== focused);
  const pick = pickNext(rectOf(focused), dir, targets.map(rectOf));
  if (pick >= 0) focusOn(targets[pick]!);
}

function press(focused: HTMLElement): void {
  if (isTextBox(focused) || focused instanceof HTMLTextAreaElement) {
    // Focus it again, so a device with an on-screen keyboard shows it. Typing stays keyboard or touch.
    focused.blur();
    focused.focus();
    return;
  }
  if (focused instanceof HTMLSelectElement) return;
  focused.click();
}

function back(root: HTMLElement): void {
  if (root instanceof HTMLDialogElement) {
    const button = root.querySelector('[data-pad-back]');
    if (button instanceof HTMLElement) button.click();
    else root.close();
    return;
  }
  const toast = document.querySelector<HTMLElement>('.toast-close');
  if (toast) return toast.click();
  // A page with its own way back, such as the About page's "← Back".
  Array.from(root.querySelectorAll<HTMLElement>('main [data-pad-back]')).find((el) => !el.closest('dialog'))?.click();
}

/** Jumps to the next or previous shelf row of the game browser. */
function shelf(focused: HTMLElement | null, step: 1 | -1): void {
  const rows = Array.from(document.querySelectorAll<HTMLElement>('.browser-list .shelf'))
    .filter((row) => focusables(row).some((el) => el.classList.contains('tile')));
  const current = focused ? rows.findIndex((row) => row.contains(focused)) : -1;
  const row = rows[shelfStep(current, rows.length, step)];
  if (!row) return;
  const tiles = focusables(row).filter((el) => el.classList.contains('tile'));
  // The first tile showing in a shelf that's scrolled sideways, else its first.
  const track = row.querySelector('.shelf-track')?.getBoundingClientRect();
  const showing = track && tiles.find((t) => t.getBoundingClientRect().left >= track.left - 2);
  focusOn(showing || tiles[0]!);
}

function act(action: PadAction): void {
  document.documentElement.classList.add(USING_PAD);
  const root = scope();
  const active = document.activeElement;
  const focused = active instanceof HTMLElement && active !== document.body && root.contains(active) && isFocusable(active)
    ? active : null;

  if (action.type === 'back') return back(root);
  if (action.type === 'start') return startHandler?.(focused);
  if (action.type === 'prevShelf' || action.type === 'nextShelf') {
    if (root === document.body) shelf(focused, action.type === 'nextShelf' ? 1 : -1);
    return;
  }
  // Nothing focused yet: the first push only finds the main action.
  if (!focused) return padFocusDefault(root);
  if (action.type === 'move') move(focused, action.dir, root);
  else press(focused);
}
