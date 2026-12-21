/**
 * Whether this page is older than the server, and when it may reload itself. Plain functions, so
 * the tests can run them without a browser; update.ts does the checking and reloading.
 */

/** A reload that still gets the old build (a CDN or browser cache) waits at least this long before another. */
export const RELOAD_GAP = 60_000;
/** Fetching /version while the page sits open happens at most this often. */
export const CHECK_GAP = 5 * 60_000;
/** Where the time of the last reload goes, in sessionStorage. */
export const RELOAD_KEY = 'laser-lobster-reloaded-at';

const known = (build: unknown): build is string => typeof build === 'string' && build !== '' && build !== 'dev';

/**
 * The page is out of date when the server says a different build. A local build ('dev') or a
 * missing build (an older server) never counts.
 */
export function isOutOfDate(page: unknown, server: unknown): boolean {
  return known(page) && known(server) && page !== server;
}

/** The last reload's time from sessionStorage, or null if there wasn't one (or it's garbage). */
export function readReloadedAt(saved: string | null): number | null {
  const at = Number(saved);
  return saved && Number.isFinite(at) ? at : null;
}

/** A quiet reload is allowed unless one happened less than RELOAD_GAP ago. */
export function mayReload(reloadedAt: number | null, now: number): boolean {
  if (reloadedAt === null) return true;
  // A clock moved backwards counts as recent, to be safe.
  return now - reloadedAt >= RELOAD_GAP;
}

/** Whether to fetch /version again, CHECK_GAP after the last check (or the page loading). */
export function dueForCheck(lastCheck: number, now: number): boolean {
  return now - lastCheck >= CHECK_GAP || now < lastCheck;
}
