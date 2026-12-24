import type { ServerGame } from '@lobster/game-sdk';
import { Pace } from '@lobster/game-sdk/pace';
import { Bot } from './bot.ts';
import { RunPost } from './ghosts.ts';
import { manifest } from './manifest.ts';
import { isMansionId } from './mansions.ts';
import { Match } from './match.ts';
import { roundsFor, TICK_MS } from './shared.ts';

/** Windows timers fire no closer than about 15.6 ms anyway. */
const CHECK_MS = 10;

const isPair = (a: unknown): a is [number, number] => Array.isArray(a) && a.length === 2 && a.every(Number.isFinite);

export const game: ServerGame = {
  manifest,
  create(ctx) {
    const { mansion } = ctx.testOptions;
    const match = new Match(ctx.players.map((p) => p.id), { rounds: roundsFor(ctx.options.rounds), mansion: isMansionId(mansion) ? mansion : null });
    const post = new RunPost(new Map(ctx.players.map((p) => [p.id, p.color])));
    let bots = ctx.players.filter((p) => p.isBot).map((p) => new Bot(p.id));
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
      view(playerId) {
        const paths = post.take(playerId, match.finishedRuns);
        return paths ? { ...match.view(), paths } : match.view();
      },
      onAction(playerId, action) {
        const a = action as { move?: unknown; n?: unknown; dash?: unknown; at?: unknown; use?: unknown; have?: unknown } | null;
        if (isPair(a?.dash) && typeof a.at === 'number' && Number.isFinite(a.at)) match.dash(playerId, a.dash[0], a.dash[1], a.at);
        if (isPair(a?.move)) match.steer(playerId, a.move[0], a.move[1], Number.isSafeInteger(a.n) ? (a.n as number) : 0);
        if (Number.isSafeInteger(a?.use)) match.use(playerId, a!.use as number);
        if (Number.isSafeInteger(a?.have)) post.has(playerId, a!.have as number);
      },
      onPlayerLeave(playerId) {
        bots = bots.filter((b) => b.id !== playerId);
        match.leave(playerId);
      },
    };
  },
};
