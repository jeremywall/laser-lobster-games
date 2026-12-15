import type { ServerGame } from '@lobster/game-sdk';
import { Bot } from './bot.ts';
import { manifest } from './manifest.ts';
import { Match } from './match.ts';
import { Pace } from '@lobster/game-sdk/pace';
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
      view: () => match.view(),
      onAction(playerId, action) {
        const a = action as { turn?: unknown; walk?: unknown; throw?: unknown } | null;
        if (a?.throw === true) match.throw(playerId);
        if (typeof a?.turn === 'number' && typeof a.walk === 'number' && Number.isFinite(a.turn) && Number.isFinite(a.walk)) {
          match.steer(playerId, a.turn, a.walk);
        }
      },
      onPlayerLeave: (playerId) => match.leave(playerId),
    };
  },
};
