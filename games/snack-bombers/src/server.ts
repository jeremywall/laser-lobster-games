import type { ServerGame } from '@lobster/game-sdk';
import { Pace } from '@lobster/game-sdk/pace';
import { Bot, spreadSkills } from './bot.ts';
import { isHat } from './hats.ts';
import { manifest } from './manifest.ts';
import { Match } from './match.ts';
import { TICK_MS } from './tuning.ts';

/** Windows timers fire no closer than about 15.6 ms anyway. */
const CHECK_MS = 10;

export const game: ServerGame = {
  manifest,
  create(ctx) {
    const match = new Match(ctx.players.map((p) => p.id), ctx.options.rounds === '5' ? 5 : 3);
    const robots = ctx.players.filter((p) => p.isBot);
    const skills = spreadSkills(robots.length);
    const bots = robots.map((p, i) => new Bot(p.id, skills[i]!));
    const pace = new Pace(performance.now(), TICK_MS);
    // Check often and tick when one is due, so ticks really are TICK_MS apart (see Pace).
    ctx.every(CHECK_MS, () => {
      for (let n = pace.due(performance.now()); n > 0 && !match.finished; n--) {
        match.madeAt = pace.next();
        for (const bot of bots) bot.think(match, TICK_MS / 1000);
        match.tick();
        // Send every tick, even when catching up, so browsers have each step to glide between.
        if (!match.finished) ctx.sync();
      }
      if (match.finished) ctx.finish({ winnerIds: match.winnerIds() });
    });
    return {
      view: () => match.view(),
      onAction(playerId, action) {
        const a = action as { fly?: unknown; n?: unknown; press?: unknown; hat?: unknown } | null;
        if (isHat(a?.hat)) match.dress(playerId, a.hat);
        if (a?.press === 'drop') match.drop(playerId);
        if (Array.isArray(a?.fly) && a.fly.length === 4 && a.fly.every(Number.isFinite)) {
          const [steer, push, flap, dive] = a.fly as [number, number, number, number];
          match.steer(playerId, { steer, push, flap: flap === 1, dive: dive === 1 }, Number.isSafeInteger(a.n) ? (a.n as number) : 0);
        }
      },
      onPlayerLeave: (playerId) => match.leave(playerId),
    };
  },
};
