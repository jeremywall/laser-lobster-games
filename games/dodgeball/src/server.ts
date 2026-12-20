import type { ServerGame } from '@lobster/game-sdk';
import { Pace } from '@lobster/game-sdk/pace';
import { Bot } from './bot.ts';
import { manifest } from './manifest.ts';
import { Match } from './match.ts';
import { lineRule, SHORT_PLAY_SECONDS, TICK_MS } from './shared.ts';
import { teamSize } from './teams.ts';

/** Windows timers fire no closer than about 15.6 ms anyway. */
const CHECK_MS = 10;

const isAim = (v: unknown): v is number | null => v === null || (typeof v === 'number' && Number.isFinite(v));

export const game: ServerGame = {
  manifest,
  create(ctx) {
    const match = new Match(ctx.players, {
      teamSize: teamSize(ctx.options.teamSize),
      roundsToWin: ctx.testOptions.rounds === 'one' ? 1 : undefined,
      playSeconds: ctx.testOptions.timer === 'short' ? SHORT_PLAY_SECONDS : undefined,
      botsThrow: ctx.testOptions.bots !== 'noThrow',
      startHolding: ctx.testOptions.holding === 'yes',
      rush: ctx.testOptions.rush !== 'off',
      line: lineRule(ctx.options.line),
    });
    // Every player has a bot ready, which plays whenever nobody steers it.
    const bots = match.bodies.map((b) => new Bot(b.id));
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
        const a = action as { move?: unknown; aim?: unknown; press?: unknown; release?: unknown; dir?: unknown; duck?: unknown };
        const aim = isAim(a.aim) ? a.aim : null;
        if (Array.isArray(a.move) && a.move.length === 2 && a.move.every((v) => typeof v === 'number' && Number.isFinite(v))) {
          match.input(me.id, a.move[0] as number, a.move[1] as number, aim);
        }
        if (typeof a.release === 'number') match.throwRelease(me.id, a.release, aim);
        if (typeof a.duck === 'boolean') match.duck(me.id, a.duck);
        if (a.press === 'throw') match.throwStart(me.id);
        else if (a.press === 'catch') match.catchPress(me.id);
        else if (a.press === 'dodge') match.dodge(me.id, typeof a.dir === 'number' ? a.dir : 1);
      },
      onPlayerLeave: (playerId) => match.leave(playerId),
    };
  },
};
