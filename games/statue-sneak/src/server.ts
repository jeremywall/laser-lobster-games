import type { ServerGame } from '@lobster/game-sdk';
import { Pace } from '@lobster/game-sdk/pace';
import { Bot } from './bot.ts';
import { manifest } from './manifest.ts';
import { Match } from './match.ts';
import { isLook, roleFor, TICK_MS } from './shared.ts';

/** Windows timers fire no closer than about 15.6 ms anyway. */
const CHECK_MS = 10;

export const game: ServerGame = {
  manifest,
  create(ctx) {
    const botIds = ctx.players.filter((p) => p.isBot).map((p) => p.id);
    const match = new Match(ctx.players.map((p) => p.id), Math.random, botIds, {
      role: roleFor(ctx.testOptions.role), hostId: ctx.hostId,
    });
    const bots = botIds.map((id) => new Bot(id));
    const pace = new Pace(performance.now(), TICK_MS);
    // Check often and tick when one is due, so ticks really are TICK_MS apart.
    ctx.every(CHECK_MS, () => {
      for (let n = pace.due(performance.now()); n > 0 && !match.finished; n--) {
        for (const bot of bots) bot.think(match);
        match.madeAt = pace.next();
        match.tick();
        // Send every tick, even when catching up, so browsers have each step to glide between.
        if (!match.finished) ctx.sync();
      }
      if (match.finished) ctx.finish({ winnerIds: match.winners });
    });
    return {
      view: () => match.view(),
      onAction(playerId, action) {
        const a = action as { move?: unknown; aim?: unknown; n?: unknown; press?: unknown; look?: unknown } | null;
        if (a?.press === 'grab') match.grab(playerId);
        if (a?.press === 'shove') match.shove(playerId);
        if (a?.press === 'light') match.switchLight(playerId);
        if (isLook(a?.look)) match.setLook(playerId, a.look);
        if (Array.isArray(a?.move) && a.move.length === 2 && a.move.every(Number.isFinite)) {
          const n = Number.isSafeInteger(a.n) ? (a.n as number) : 0;
          const aim = typeof a.aim === 'number' && Number.isFinite(a.aim) ? a.aim : NaN;
          match.steer(playerId, a.move[0], a.move[1], aim, n);
        }
      },
      onPlayerLeave: (playerId) => match.leave(playerId),
    };
  },
};
