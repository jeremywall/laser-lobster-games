const SITE = 'laserlobster.com';
const BETA = `beta.${SITE}`;
const ANSWER_WITHIN_MS = 10_000;

const REFUSED = 'That\'s the real site, where people are playing. Use https://beta.laserlobster.com or your own computer.';

/** Reads the address to sit in front of. Throws, in plain words, for prod or something that isn't an address. */
export function readTarget(text: string): URL {
  const url = URL.canParse(text) ? new URL(text) : null;
  if (!url || !/^https?:$/.test(url.protocol)) {
    throw new Error(`--to takes a whole address, such as https://${BETA} or http://localhost:5173.`);
  }
  const host = url.hostname.replace(/\.+$/, '');
  if ((host === SITE || host.endsWith(`.${SITE}`)) && host !== BETA) throw new Error(REFUSED);
  // Over http it only redirects to https, which would take the browser past us without any lag.
  if (host === BETA) return new URL(`https://${BETA}`);
  return new URL(url.origin);
}

/** Checks something answers there, and that it doesn't say it's prod under some other address. */
export async function checkTarget(target: URL): Promise<void> {
  let said: string;
  try {
    const answer = await fetch(new URL('/version', target), { signal: AbortSignal.timeout(ANSWER_WITHIN_MS) });
    said = await answer.text();
  } catch {
    throw new Error(`Nothing answers at ${target.origin}. To play on this computer, run pnpm dev first and leave it running.`);
  }
  let environment: unknown;
  try {
    environment = (JSON.parse(said) as { environment?: unknown } | null)?.environment;
  } catch { /* Not our server's /version, or it's still starting. Not prod, then. */ }
  if (typeof environment === 'string' && /^prod/i.test(environment)) throw new Error(REFUSED);
}
