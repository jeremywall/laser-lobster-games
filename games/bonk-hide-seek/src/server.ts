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
    const pace = new Pace(performance.now(), TICK_MS);
    const bots = ctx.players.filter((p) => p.isBot).map((p) => new Bot(p.id));
    // Check often and tick when one is due, so ticks really are TICK_MS apart.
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
        const a = action as { move?: unknown; ride?: unknown; n?: unknown; press?: unknown } | null;
        if (a?.press === 'jump') match.jump(playerId);
        if (a?.press === 'bonk') match.bonk(playerId);
        if (a?.press === 'bike') match.useBike(playerId);
        if (Array.isArray(a?.move) && a.move.length === 2 && a.move.every(Number.isFinite)) {
          const n = Number.isSafeInteger(a.n) ? (a.n as number) : 0;
          match.steer(playerId, a.move[0], a.move[1], a.ride === true, n);
        }
      },
      onPlayerLeave: (playerId) => match.leave(playerId),
    };
  },
};
