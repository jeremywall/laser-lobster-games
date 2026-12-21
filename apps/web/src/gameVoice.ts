import type { GameControl, GameVoice } from '@lobster/game-sdk';

/**
 * Voice chat inside games (beta only): what a game gets as `ctx.voice`, and the rules for the M
 * key. Plain functions with no browser in them, so they can be tested; GameStage.tsx wires them
 * to voice.ts.
 */

/** Who's talking, leaving out anyone the host muted: what the talking icons show. */
export function talking(speaking: ReadonlySet<string>, hostMuted: readonly string[]): ReadonlySet<string> {
  return hostMuted.length ? new Set([...speaking].filter((id) => !hostMuted.includes(id))) : speaking;
}

export function sameSet(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  return a.size === b.size && [...a].every((id) => b.has(id));
}

/** Where `ctx.voice` reads who's talking from. */
export interface TalkingSource {
  get(): ReadonlySet<string>;
  /** Calls `fn` when it may have changed. Returns a stop function. */
  subscribe(fn: () => void): () => void;
}

/**
 * A game's `ctx.voice`. `onClaim` runs the first time the game calls `onSpeaking`, so the top
 * bar can hide its own talking list. `destroy` stops every listener the game left running.
 */
export function createGameVoice(source: TalkingSource, onClaim: () => void): { voice: GameVoice; destroy: () => void } {
  const stops = new Set<() => void>();
  let claimed = false;
  const voice: GameVoice = {
    speaking: () => source.get(),
    onSpeaking(fn) {
      if (!claimed) {
        claimed = true;
        onClaim();
      }
      let last = source.get();
      const unsubscribe = source.subscribe(() => {
        const now = source.get();
        if (sameSet(now, last)) return;
        last = now;
        fn(now);
      });
      const stop = () => {
        unsubscribe();
        stops.delete(stop);
      };
      stops.add(stop);
      fn(last);
      return stop;
    },
  };
  return { voice, destroy: () => [...stops].forEach((stop) => stop()) };
}

/** True if a game's controls put something on the M key, so M can't be the mic there. */
export function controlsUseM(controls: readonly GameControl[] | undefined): boolean {
  return (controls ?? []).some((c) => /(^|[^\p{L}\p{N}])M($|[^\p{L}\p{N}])/u.test(c.keys ?? ''));
}
