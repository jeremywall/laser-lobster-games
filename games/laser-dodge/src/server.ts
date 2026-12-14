import type { ServerGame } from '@lobster/game-sdk';
import { Bot } from './bot.ts';
import { manifest } from './manifest.ts';
import { Match } from './match.ts';
import { TICK_MS } from './shared.ts';

export const game: ServerGame = {
  manifest,
  create(ctx) {
    const match = new Match(ctx.players.map((p) => p.id));
    const bots = ctx.players.filter((p) => p.isBot).map((p) => new Bot(p.id));
    ctx.every(TICK_MS, () => {
      for (const bot of bots) bot.think(match);
      match.tick();
      if (match.finished) ctx.finish({ winnerIds: match.winnerIds() });
      else ctx.sync();
    });
    return {
      view: () => match.view(),
      onAction(playerId, action) {
        const a = action as { dir?: unknown; fire?: unknown } | null;
        if (a?.fire === true) match.fire(playerId);
        if (Array.isArray(a?.dir) && a.dir.length === 2 && a.dir.every(Number.isFinite)) {
          match.steer(playerId, a.dir[0], a.dir[1]);
        }
      },
      onPlayerLeave: (playerId) => match.leave(playerId),
    };
  },
};
