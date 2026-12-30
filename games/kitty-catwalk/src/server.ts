import type { ServerGame } from '@lobster/game-sdk';
import { manifest } from './manifest.ts';
import { Match } from './match.ts';
import { isPart } from './parts.ts';

export const game: ServerGame = {
  manifest,
  create(ctx) {
    const clock = () => performance.now();
    const match = new Match(ctx.players.map((p) => p.id), clock());
    let cancel = () => {};
    // Nothing moves on the server between phases, so it sleeps until the next deadline instead of
    // running a loop. Deadlines are times, not counts, so a late timer can't add up.
    function wait() {
      cancel();
      cancel = ctx.after(Math.max(0, match.dueAt - clock()), () => {
        const changed = match.advance(clock());
        if (match.finished) return end();
        if (changed) ctx.sync();
        wait();
      });
    }
    /** Everyone who's still here finished together. The stars say how well. */
    const end = () => ctx.finish({ winnerIds: ctx.players.map((p) => p.id) });
    wait();
    return {
      view: (playerId) => match.view(playerId, clock()),
      onAction(playerId, action) {
        const a = action as { pick?: { round?: unknown; part?: unknown; item?: unknown } | null; done?: unknown } | null;
        const pick = a?.pick;
        let changed = false;
        if (pick && typeof pick.round === 'number' && isPart(pick.part) && typeof pick.item === 'string') {
          changed = match.pick(playerId, pick.round, pick.part, pick.item);
        }
        if (typeof a?.done === 'number') changed = match.finishPicking(playerId, a.done, clock()) || changed;
        if (!changed) return;
        ctx.sync();
        wait();
      },
      onPlayerLeave(playerId) {
        match.leave(playerId, clock());
        if (match.finished) return;
        ctx.sync();
        wait();
      },
    };
  },
};
