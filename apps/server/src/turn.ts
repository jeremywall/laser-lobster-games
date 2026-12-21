import { cleanIceServers, VOICE_STUN_ONLY } from '@lobster/protocol';
import type { VoiceIceServer } from '@lobster/protocol';

/**
 * Voice chat's TURN relay, through Cloudflare. When two browsers can't connect directly (a
 * firewall, a school laptop, a phone carrier), audio goes through Cloudflare's relay instead.
 *
 * The server asks Cloudflare for short-lived TURN logins with its TURN key (the Railway variables
 * TURN_KEY_ID and TURN_KEY_API_TOKEN), and hands them out only over the lobby connection. The key
 * never leaves this file: not to a browser, a log or /version.
 */

/** How long a TURN login lasts: 12 hours. */
export const TURN_TTL_S = 43_200;
/** Cloudflare gets this long to answer before we fall back to STUN only. */
export const TURN_TIMEOUT_MS = 5_000;

/** Gets a fresh set of ICE servers. Never fails: without TURN it gives STUN only. */
export type IceSource = () => Promise<VoiceIceServer[]>;

type Fetch = (url: string, init: RequestInit) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>;

export interface TurnOptions {
  keyId: string | undefined;
  token: string | undefined;
  fetch?: Fetch;
  log?: (line: string) => void;
  timeoutMs?: number;
}

/** STUN only, a fresh copy. */
export const stunOnly = (): VoiceIceServer[] => VOICE_STUN_ONLY.map((s) => ({ urls: [...s.urls] }));

/** Asks Cloudflare for ICE servers. Null when the TURN key isn't set, so there's no TURN. */
export function cloudflareIce({
  keyId, token, fetch: fetchFn = fetch, log = console.warn, timeoutMs = TURN_TIMEOUT_MS,
}: TurnOptions): IceSource | null {
  keyId = keyId?.trim();
  token = token?.trim();
  if (!keyId || !token) return null;
  const url = `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`;

  return async () => {
    const abort = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    const timedOut = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        abort.abort();
        reject(new Error('timeout'));
      }, timeoutMs);
    });
    timedOut.catch(() => {});
    try {
      const reply = await Promise.race([
        fetchFn(url, {
          method: 'POST',
          headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
          body: JSON.stringify({ ttl: TURN_TTL_S }),
          signal: abort.signal,
        }),
        timedOut,
      ]);
      if (!reply.ok) {
        log(`TURN credentials failed: ${reply.status}`);
        return stunOnly();
      }
      const body: unknown = await Promise.race([reply.json(), timedOut]);
      const servers = cleanIceServers((body as { iceServers?: unknown } | null)?.iceServers);
      if (!servers.length) {
        log('TURN credentials failed: bad reply');
        return stunOnly();
      }
      return servers;
    } catch (error) {
      // Only a short reason: never the error itself, which could carry the request.
      log(`TURN credentials failed: ${(error as Error | null)?.message === 'timeout' ? 'timeout' : 'network'}`);
      return stunOnly();
    } finally {
      clearTimeout(timer);
    }
  };
}
