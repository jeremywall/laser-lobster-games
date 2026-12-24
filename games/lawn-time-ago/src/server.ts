import type { ServerGame } from '@lobster/game-sdk';
import { Pace } from '@lobster/game-sdk/pace';
import { Bot, botSkillOf, spreadSkills } from './bot.ts';
import { COURSES, pickCourses } from './courses.ts';
import { isOutfit } from './garage.ts';
import { manifest } from './manifest.ts';
import { Match } from './match.ts';
import { TICK_MS } from './tuning.ts';

/** Windows timers fire no closer than about 15.6 ms anyway. */
const CHECK_MS = 10;

export const game: ServerGame = {
  manifest,
  create(ctx) {
    const only = COURSES.find((c) => String(c.number) === ctx.testOptions.track)?.number ?? null;
    const match = new Match(ctx.players.map((p) => p.id), pickCourses(ctx.options.races === '3' ? 3 : 1, Math.random, only));
    const robots = ctx.players.filter((p) => p.isBot);
    const level = botSkillOf(ctx.options);
    const ranks = spreadSkills(robots.length);
    const bots = robots.map((p, i) => new Bot(p.id, ranks[i]!, robots.length, Math.random, level));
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
      view: (playerId) => match.view(playerId),
      onAction(playerId, action) {
        const a = action as { drive?: unknown; n?: unknown; press?: unknown; lawn?: unknown; outfit?: unknown } | null;
        if (typeof a?.lawn === 'number') match.missed(playerId, a.lawn);
        if (isOutfit(a?.outfit)) match.dress(playerId, a.outfit);
        if (a?.press === 'spray') match.spray(playerId);
        if (a?.press === 'item') match.use(playerId);
        if (Array.isArray(a?.drive) && a.drive.length === 3 && a.drive.every(Number.isFinite)) {
          const [steer, gas, drift] = a.drive as [number, number, number];
          match.steer(playerId, steer, gas, drift === 1, Number.isSafeInteger(a.n) ? (a.n as number) : 0);
        }
      },
      onPlayerLeave: (playerId) => match.leave(playerId),
    };
  },
};
