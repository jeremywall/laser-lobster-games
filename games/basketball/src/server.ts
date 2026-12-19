import type { ServerGame } from '@lobster/game-sdk';
import { Pace } from '@lobster/game-sdk/pace';
import { Bot } from './bot.ts';
import { manifest } from './manifest.ts';
import { Match } from './match.ts';
import { SHORT_PLAY_SECONDS, TICK_MS } from './shared.ts';
import { teamSize } from './teams.ts';

/** Windows timers fire no closer than about 15.6 ms anyway. */
const CHECK_MS = 10;

export const game: ServerGame = {
  manifest,
  create(ctx) {
    const firstPerson = ctx.players.find((p) => !p.isBot)?.id ?? null;
    const shots = ctx.testOptions.shots;
    const match = new Match(ctx.players, {
      teamSize: teamSize(ctx.options.teamSize),
      playSeconds: ctx.testOptions.length === 'short' ? SHORT_PLAY_SECONDS : undefined,
      onFire: ctx.testOptions.fire === 'first' ? firstPerson : null,
      shots: shots === 'make' || shots === 'miss' ? shots : 'normal',
    });
    // Every lobster has a bot ready, which plays whenever nobody steers it.
    const bots = match.lobsters.map((l) => new Bot(l.id));
    const pace = new Pace(performance.now(), TICK_MS);
    // Check often and tick when one is due, so ticks really are TICK_MS apart (see Pace).
    ctx.every(CHECK_MS, () => {
      for (let n = pace.due(performance.now()); n > 0 && !match.finished; n--) {
        for (const bot of bots) bot.think(match);
        match.madeAt = pace.next();
        match.tick();
        // Send every tick, even when catching up, so browsers have each step to glide between.
        if (!match.finished) ctx.sync();
      }
      if (match.finished) ctx.finish({ winnerIds: match.winnerIds() });
    });
    return {
      view: (playerId) => match.view(playerId),
      onAction(playerId, action) {
        const me = match.controlled(playerId);
        if (!me || typeof action !== 'object' || action === null) return;
        const a = action as { move?: unknown; sprint?: unknown; press?: unknown; release?: unknown };
        if (Array.isArray(a.move) && a.move.length === 2 && a.move.every((v) => typeof v === 'number' && Number.isFinite(v))) {
          match.input(me.id, a.move[0] as number, a.move[1] as number, a.sprint === true);
        }
        if (typeof a.release === 'number') match.release(me.id, a.release);
        if (a.press === 'primary') match.primary(me.id);
        else if (a.press === 'secondary') match.secondary(me.id);
        else if (a.press === 'spin') match.spin(me.id);
        else if (a.press === 'switch') match.switchTo(playerId);
      },
      onPlayerLeave: (playerId) => match.leave(playerId),
    };
  },
};
