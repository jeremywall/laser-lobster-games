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
    let bots = ctx.players.filter((p) => p.isBot).map((p) => new Bot(p.id));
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
        const a = action as { dir?: unknown; charge?: unknown; shove?: unknown } | null;
        if (a?.charge === true) match.charge(playerId);
        if (a?.shove === true) match.shove(playerId);
        if (Array.isArray(a?.dir) && a.dir.length === 2 && a.dir.every(Number.isFinite)) {
          match.steer(playerId, a.dir[0], a.dir[1]);
        }
      },
      onPlayerLeave(playerId) {
        match.leave(playerId);
        bots = bots.filter((b) => b.id !== playerId);
      },
    };
  },
};
