import type { ServerGame } from '@lobster/game-sdk';
import { Pace } from '@lobster/game-sdk/pace';
import { Bot, BOT_SKILLS, botSkillOf } from './bot.ts';
import { manifest } from './manifest.ts';
import { Match } from './match.ts';
import { daysFor, roomFor, TICK_MS } from './shared.ts';
import { isPose } from './signs.ts';

/** Windows timers fire no closer than about 15.6 ms anyway. */
const CHECK_MS = 10;

export const game: ServerGame = {
  manifest,
  create(ctx) {
    const match = new Match(ctx.players.map((p) => p.id), {
      days: daysFor(ctx.options.days), allTrouble: ctx.testOptions.trouble === 'all', strangest: ctx.testOptions.signs === 'strange',
      room: roomFor(ctx.testOptions.room),
    });
    const skill = BOT_SKILLS[botSkillOf(ctx.options)];
    let bots = ctx.players.filter((p) => p.isBot).map((p) => new Bot(p.id, Math.random, skill));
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
        const a = action as { move?: unknown; n?: unknown; pose?: unknown; grab?: unknown; hold?: unknown; shove?: unknown } | null;
        if (!a || typeof a !== 'object') return;
        if (a.pose === null || isPose(a.pose)) match.pose(playerId, a.pose);
        if (a.grab === true) match.grab(playerId);
        if (typeof a.hold === 'boolean') match.hold(playerId, a.hold);
        if (a.shove === true) match.shove(playerId);
        if (Array.isArray(a.move) && a.move.length === 2 && a.move.every(Number.isFinite)) {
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
