import type { ServerGame } from '@lobster/game-sdk';
import { Pace } from '@lobster/game-sdk/pace';
import { Bot, botSkillOf, spreadSkills } from './bot.ts';
import { isFold } from './folds.ts';
import { manifest } from './manifest.ts';
import { Match, testPicks } from './match.ts';
import { isPaper } from './papers.ts';
import { TICK_MS } from './tuning.ts';

/** Windows timers fire no closer than about 15.6 ms anyway. */
const CHECK_MS = 10;

export const game: ServerGame = {
  manifest,
  create(ctx) {
    const match = new Match(ctx.players.map((p) => p.id), ctx.options.races === '5' ? 5 : 3, Math.random, testPicks(ctx.testOptions));
    const robots = ctx.players.filter((p) => p.isBot);
    const skills = spreadSkills(robots.length);
    const level = botSkillOf(ctx.options);
    const bots = robots.map((p, i) => new Bot(p.id, skills[i], Math.random, level));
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
        const a = action as { fly?: unknown; n?: unknown; fold?: unknown; paper?: unknown; throw?: unknown } | null;
        if (isFold(a?.fold)) match.choose(playerId, a.fold);
        if (isPaper(a?.paper)) match.dress(playerId, a.paper);
        if (a?.throw === true) match.throw(playerId);
        if (Array.isArray(a?.fly) && a.fly.length === 3 && a.fly.every(Number.isFinite)) {
          const [steer, nose, easy] = a.fly as [number, number, number];
          match.steer(playerId, { steer, nose, easy: easy === 1 }, Number.isSafeInteger(a.n) ? (a.n as number) : 0);
        }
      },
      onPlayerLeave: (playerId) => match.leave(playerId),
    };
  },
};
