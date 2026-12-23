import type { ServerGame } from '@lobster/game-sdk';
import { Pace } from '@lobster/game-sdk/pace';
import { Bot } from './bot.ts';
import { manifest } from './manifest.ts';
import { Match } from './match.ts';
import { isFood } from './shared.ts';
import { ROUND_CHOICES, TICK_MS } from './tuning.ts';

/** Windows timers fire no closer than about 15.6 ms anyway. */
const CHECK_MS = 10;

export const game: ServerGame = {
  manifest,
  create(ctx) {
    const rounds = ROUND_CHOICES.find((n) => String(n) === ctx.options.rounds);
    const match = new Match(ctx.players.map((p) => p.id), { rounds });
    let bots = ctx.players.filter((p) => p.isBot).map((p) => new Bot(p.id));
    const pace = new Pace(performance.now(), TICK_MS);
    // Check often and tick when one is due, so ticks really are TICK_MS apart (see Pace).
    ctx.every(CHECK_MS, () => {
      for (let n = pace.due(performance.now()); n > 0 && !match.finished; n--) {
        match.madeAt = pace.next();
        for (const bot of bots) bot.think(match);
        match.tick();
        // Send every tick, even when catching up, so browsers have each step to glide between.
        if (!match.finished) ctx.sync();
      }
      if (match.finished) ctx.finish({ winnerIds: match.winnerIds() });
    });
    return {
      view: () => match.view(),
      onAction(playerId, action) {
        const a = action as { steer?: unknown; grab?: unknown; n?: unknown; hop?: unknown; nudge?: unknown; trick?: unknown; food?: unknown; ready?: unknown } | null;
        if (Array.isArray(a?.steer) && a.steer.length === 2 && a.steer.every(Number.isFinite)) {
          match.steer(playerId, a.steer[0], a.steer[1], a.grab === true, Number.isSafeInteger(a.n) ? (a.n as number) : 0);
        }
        if (a?.hop === true) match.hop(playerId);
        if (a?.nudge === true) match.nudge(playerId);
        if (a?.trick === true) match.trick(playerId);
        if (isFood(a?.food)) match.pick(playerId, a.food);
        if (a?.ready === true) match.setReady(playerId);
      },
      onPlayerLeave(playerId) {
        bots = bots.filter((b) => b.id !== playerId);
        match.leave(playerId);
      },
    };
  },
};
