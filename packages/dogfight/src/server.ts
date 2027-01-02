import type { GameManifest, ServerGame } from '@lobster/game-sdk';
import { Pace } from '@lobster/game-sdk/pace';
import { Bot, spreadSkills } from './bot.ts';
import { Match } from './match.ts';
import { ALL_HELD } from './shared.ts';
import type { SentShot } from './shared.ts';
import { SPARE, TICK_MS } from './tuning.ts';
import type { World } from './world.ts';

/** Check this often and tick when one is due, so ticks really are TICK_MS apart (see Pace). */
const CHECK_MS = 10;

/** The server half of a game: its manifest and its world are all it brings. */
export function createServer(manifest: GameManifest, world: World): ServerGame {
  return {
    manifest,
    create(ctx) {
      const match = new Match(ctx.players.map((p) => p.id), world);
      const robots = ctx.players.filter((p) => p.isBot);
      const skills = spreadSkills(robots.length);
      const bots = robots.map((p, i) => new Bot(p.id, skills[i]!, world));
      const pace = new Pace(performance.now(), TICK_MS);
      ctx.every(CHECK_MS, () => {
        for (let n = pace.due(performance.now()); n > 0 && !match.finished; n--) {
          if (bots.length > 0) {
            const now = match.view();
            for (const bot of bots) bot.think(now, match);
          }
          match.madeAt = pace.next();
          match.tick();
          // Send every tick, even when catching up, so browsers have each step to glide between.
          if (!match.finished) ctx.sync();
          match.sent();
        }
        if (match.finished) ctx.finish({ winnerIds: match.winners });
      });
      return {
        view: () => match.view(),
        onAction(playerId, action) {
          const a = action as { fly?: unknown; n?: unknown; shots?: unknown } | null | undefined;
          if (!Array.isArray(a?.fly) || a.fly.length !== 3 || !a.fly.every(Number.isFinite)) return;
          const [steer, climb, held] = a.fly as [number, number, number];
          if (!Number.isInteger(held) || held < 0 || held > ALL_HELD) return;
          match.steer(playerId, steer, climb, held, Number.isSafeInteger(a.n) ? (a.n as number) : 0);
          if (!Array.isArray(a.shots)) return;
          for (const s of a.shots.slice(0, SPARE.shots) as unknown[]) {
            if (Array.isArray(s) && s.length === 7 && s.every(Number.isFinite)) match.shoot(playerId, s as SentShot);
          }
        },
        onPlayerLeave: (playerId) => match.leave(playerId),
      };
    },
  };
}
