import { useSyncExternalStore } from 'react';
import { dueForCheck, isOutOfDate, mayReload, readReloadedAt, RELOAD_KEY } from './fresh.ts';
import { stamp } from './version.tsx';

/**
 * Notices when the site has been deployed since this page loaded, so an old page doesn't keep
 * talking to a new server. The server's build comes with every welcome (connecting or
 * reconnecting to a lobby) and from /version when the page comes back to the front. App.tsx
 * decides what to do about it: reload quietly, or show the banner.
 */

let outOfDate = false;
const listeners = new Set<() => void>();

/** Compares the server's build with this page's. Called with every welcome and /version answer. */
export function noticeServerBuild(build: unknown): void {
  if (outOfDate || !isOutOfDate(stamp.build, build)) return;
  outOfDate = true;
  listeners.forEach((fn) => fn());
}

export function useOutOfDate(): boolean {
  return useSyncExternalStore(
    (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    () => outOfDate,
  );
}

function reloadedAt(): number | null {
  try {
    return readReloadedAt(sessionStorage.getItem(RELOAD_KEY));
  } catch {
    return null;
  }
}

/** Reloads the page, noting when, so a reload that gets the old page again doesn't repeat. */
export function reloadNow(): void {
  try {
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch { /* Storage is blocked; the banner tap still works. */ }
  location.reload();
}

/**
 * Reloads without asking, unless the page reloaded less than a minute ago (and still got the
 * old build). Returns whether it did.
 */
export function reloadQuietly(): boolean {
  if (!mayReload(reloadedAt(), Date.now())) return false;
  reloadNow();
  return true;
}

let lastCheck = Date.now();

async function check(): Promise<void> {
  if (outOfDate || document.visibilityState !== 'visible' || !dueForCheck(lastCheck, Date.now())) return;
  lastCheck = Date.now();
  try {
    const res = await fetch('/version', { cache: 'no-store' });
    if (res.ok) noticeServerBuild(((await res.json()) as { build?: unknown }).build);
  } catch { /* Offline; the next welcome or check will tell. */ }
}

/** Checks /version when the page comes back to the front, and while it's open, at most every 5 minutes. */
export function startUpdateChecks(): void {
  if (stamp.build === 'dev') return; // A local build never reloads itself.
  document.addEventListener('visibilitychange', () => void check());
  setInterval(() => void check(), 60_000);
}
