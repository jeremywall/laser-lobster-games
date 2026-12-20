import type { ServerGame } from '@lobster/game-sdk';
import { Pace } from '@lobster/game-sdk/pace';
import { Bot, levelOf } from './bot.ts';
import { manifest } from './manifest.ts';
import { Match, testPicks } from './match.ts';
import { TICK_MS } from './shared.ts';

/** Windows timers fire no closer than about 15.6 ms anyway. */
const CHECK_MS = 10;

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export const game: ServerGame = {
  manifest,
  create(ctx) {
    const match = new Match(ctx.players.map((p) => p.id), Math.random, testPicks(ctx.testOptions));
    const pace = new Pace(performance.now(), TICK_MS);
    const level = levelOf(ctx.options.bots);
    const bots = ctx.players.filter((p) => p.isBot).map((p) => new Bot(p.id, Math.random, undefined, level));
    // Check often and tick when one is due, so ticks really are TICK_MS apart.
    ctx.every(CHECK_MS, () => {
      for (let n = pace.due(performance.now()); n > 0 && !match.finished; n--) {
        for (const bot of bots) bot.think(match);
        // When this tick was due: browsers space states by it.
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
        const a = action as Record<string, unknown> | null;
        if (!a || typeof a !== 'object') return;
        const n = Number.isSafeInteger(a.n) ? (a.n as number) : 0;
        if (isNumber(a.shoot) && isNumber(a.power)) match.shoot(playerId, a.shoot, a.power, n);
        else if (isNumber(a.aim)) match.setAim(playerId, a.aim, a.charging === true, n);
      },
      onPlayerLeave: (playerId) => match.leave(playerId),
    };
  },
};
