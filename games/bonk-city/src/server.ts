import type { ServerGame } from '@lobster/game-sdk';
import { Bot } from './bot.ts';
import { manifest } from './manifest.ts';
import { Match } from './match.ts';
import { TICK_MS } from './shared.ts';

export const game: ServerGame = {
  manifest,
  create(ctx) {
    const match = new Match(ctx.players.map((p) => p.id));
    const start = performance.now();
    const bots = ctx.players.filter((p) => p.isBot).map((p) => new Bot(p.id));
    ctx.every(TICK_MS, () => {
      for (const bot of bots) bot.think(match);
      match.madeAt = performance.now() - start;
      match.tick();
      if (match.finished) ctx.finish({ winnerIds: match.winnerIds() });
      else ctx.sync();
    });
    return {
      view: () => match.view(),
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
