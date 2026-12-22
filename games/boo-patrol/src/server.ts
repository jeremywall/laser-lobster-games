import type { ServerGame } from '@lobster/game-sdk';
import { Pace } from '@lobster/game-sdk/pace';
import { manifest } from './manifest.ts';
import { Match } from './match.ts';
import { TICK_MS } from './tuning.ts';

/** Windows timers fire no closer than about 15.6 ms anyway. */
const CHECK_MS = 10;

export const game: ServerGame = {
  manifest,
  create(ctx) {
    const match = new Match(ctx.players.map((p) => p.id), ctx.options.difficulty === 'easy' ? 'easy' : 'normal');
    const pace = new Pace(performance.now(), TICK_MS);
    // Check often and tick when one is due, so ticks really are TICK_MS apart.
    ctx.every(CHECK_MS, () => {
      for (let n = pace.due(performance.now()); n > 0 && !match.finished; n--) {
        match.madeAt = pace.next();
        match.tick();
        // Send every tick, even when catching up, so browsers have each step to glide between.
        if (!match.finished) ctx.sync();
      }
      if (match.finished) ctx.finish({ winnerIds: match.winners });
    });
    return {
      view: (playerId) => match.view(playerId),
      onAction(playerId, action) {
        const a = action as { move?: unknown; aim?: unknown; beam?: unknown; n?: unknown; press?: unknown } | null;
        const aim = typeof a?.aim === 'number' && Number.isFinite(a.aim) ? a.aim : NaN;
        if (a?.press === 'use') match.use(playerId, aim);
        if (Array.isArray(a?.move) && a.move.length === 2 && a.move.every(Number.isFinite)) {
          const n = Number.isSafeInteger(a.n) ? (a.n as number) : 0;
          match.steer(playerId, a.move[0], a.move[1], aim, a.beam === true, n);
        }
      },
      onPlayerLeave: (playerId) => match.leave(playerId),
    };
  },
};
