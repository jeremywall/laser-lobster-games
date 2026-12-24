import type { ServerGame } from '@lobster/game-sdk';
import { Pace } from '@lobster/game-sdk/pace';
import { Bot } from './bot.ts';
import { manifest } from './manifest.ts';
import { Match } from './match.ts';
import { placeFor, TICK_MS, timeOfDayFor } from './shared.ts';

/** Windows timers fire no closer than about 15.6 ms anyway. */
const CHECK_MS = 10;

export const game: ServerGame = {
  manifest,
  create(ctx) {
    const match = new Match(ctx.players.map((p) => p.id), {
      time: timeOfDayFor(ctx.testOptions.time),
      place: placeFor(ctx.testOptions.place),
    });
    let bots = ctx.players.filter((p) => p.isBot).map((p) => new Bot(p.id));
    const pace = new Pace(performance.now(), TICK_MS);
    // Check often and tick when one is due, so ticks really are TICK_MS apart.
    ctx.every(CHECK_MS, () => {
      for (let n = pace.due(performance.now()); n > 0 && !match.finished; n--) {
        match.madeAt = pace.next();
        for (const bot of bots) bot.think(match);
        match.tick();
        // Send every tick, even when catching up, so browsers have each step to glide between.
        if (!match.finished) ctx.sync();
      }
      if (match.finished) ctx.finish({ winnerIds: match.winners });
    });
    return {
      view: () => match.view(),
      onAction(playerId, action) {
        const a = action as { move?: unknown; n?: unknown; stomp?: unknown } | null;
        if (typeof a?.stomp === 'number' && Number.isFinite(a.stomp)) match.stomp(playerId, a.stomp);
        if (Array.isArray(a?.move) && a.move.length === 2 && a.move.every(Number.isFinite)) {
          match.steer(playerId, a.move[0], a.move[1], Number.isSafeInteger(a.n) ? (a.n as number) : 0);
        }
      },
      onPlayerLeave(playerId) {
        bots = bots.filter((b) => b.id !== playerId);
        match.leave(playerId);
      },
    };
  },
};
