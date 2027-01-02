import type { ServerGame } from '@lobster/game-sdk';
import { Pace } from '@lobster/game-sdk/pace';
import { Bot, levelOf, Pack } from './bot.ts';
import { manifest } from './manifest.ts';
import { Match } from './match.ts';
import { TICK_MS } from './tuning.ts';

/** Check this often and tick when one is due, so ticks really are TICK_MS apart (see Pace). */
const CHECK_MS = 10;

export const game: ServerGame = {
  manifest,
  create(ctx) {
    const match = new Match(ctx.players.map((p) => p.id));
    const drivers = ctx.players.filter((p) => p.isBot).map((p) => p.id);
    const pack = new Pack(drivers);
    const bots = drivers.map((id) => new Bot(id, Math.random, levelOf(ctx.options.bots), pack));
    const pace = new Pace(performance.now(), TICK_MS);
    ctx.every(CHECK_MS, () => {
      for (let n = pace.due(performance.now()); n > 0 && !match.finished; n--) {
        match.madeAt = pace.next();
        if (bots.length > 0) {
          const seen = match.view();
          for (const bot of bots) match.drive(bot.id, ...bot.think(seen), 0);
        }
        match.tick();
        // Send every tick, even when catching up, so browsers have each step to glide between.
        if (!match.finished) ctx.sync();
      }
      if (match.finished) ctx.finish({ winnerIds: match.leaders() });
    });
    return {
      view: () => match.view(),
      onAction(playerId, action) {
        const a = action as { drive?: unknown; n?: unknown } | null | undefined;
        if (!Array.isArray(a?.drive) || a.drive.length !== 3 || !a.drive.every(Number.isFinite)) return;
        const [steer, gas, held] = a.drive as [number, number, number];
        if (!Number.isInteger(held) || held < 0 || held > 7) return;
        match.drive(playerId, steer, gas, held, Number.isSafeInteger(a.n) ? (a.n as number) : 0);
      },
      onPlayerLeave: (playerId) => match.leave(playerId),
    };
  },
};
