import type { ServerGame } from '@lobster/game-sdk';
import { Pace } from '@lobster/game-sdk/pace';
import { Bot } from './bot.ts';
import { manifest } from './manifest.ts';
import { Match } from './match.ts';
import { TICK_MS } from './shared.ts';

/** Windows timers fire no closer than about 15.6 ms anyway. */
const CHECK_MS = 10;

export const game: ServerGame = {
  manifest,
  create(ctx) {
    const match = new Match(ctx.players.map((p) => p.id));
    const bots = ctx.players.filter((p) => p.isBot).map((p) => new Bot(p.id));
    const pace = new Pace(performance.now(), TICK_MS);
    // Check often and tick when one is due, so ticks really are TICK_MS apart (see Pace).
    ctx.every(CHECK_MS, () => {
      for (let n = pace.due(performance.now()); n > 0 && !match.finished; n--) {
        for (const bot of bots) bot.think(match);
        match.madeAt = pace.next();
        match.tick();
        // Send every tick, even when catching up, so browsers have each step to glide between.
        if (!match.finished) ctx.sync();
      }
      if (match.finished) ctx.finish({ winnerIds: match.winnerIds() });
    });
    return {
      view: (playerId) => match.view(playerId),
      onAction(playerId, action) {
        const a = action as { drive?: unknown; n?: unknown; press?: unknown } | null;
        if (a?.press === 'item') match.use(playerId);
        if (Array.isArray(a?.drive) && a.drive.length === 2 && a.drive.every(Number.isFinite)) {
          const n = Number.isSafeInteger(a.n) ? (a.n as number) : 0;
          match.steer(playerId, a.drive[0] as number, a.drive[1] as number, n);
        }
      },
      onPlayerLeave: (playerId) => match.leave(playerId),
    };
  },
};
