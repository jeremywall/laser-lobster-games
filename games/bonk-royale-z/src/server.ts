import type { ServerGame } from '@lobster/game-sdk';
import { Pace } from '@lobster/game-sdk/pace';
import { ammoModeOf } from './ammo.ts';
import { Bot, botSkillOf } from './bot.ts';
import { manifest } from './manifest.ts';
import { Match, testPicks } from './match.ts';
import { TICK_MS } from './shared.ts';
import { teamModeOf } from './teams.ts';

/** Windows timers fire no closer than about 15.6 ms anyway. */
const CHECK_MS = 10;

const isPair = (v: unknown): v is [number, number] =>
  Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && Number.isFinite(n));

export const game: ServerGame = {
  manifest,
  create(ctx) {
    const robots = ctx.players.filter((p) => p.isBot).map((p) => p.id);
    const match = new Match(ctx.players.map((p) => p.id), Math.random, testPicks(ctx.testOptions), ammoModeOf(ctx.options), teamModeOf(ctx.options), robots);
    const pace = new Pace(performance.now(), TICK_MS);
    const skill = botSkillOf(ctx.options);
    const bots = robots.map((id) => new Bot(id, Math.random, skill));
    // Knocked-out bots don't come back as ghosts.
    for (const id of robots) match.noGhosts.add(id);
    // Check often and tick when one is due, so ticks really are TICK_MS apart.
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
      // Everyone is sent their own: only their team's told who or where someone in disguise is.
      view: (playerId) => match.view(playerId),
      onAction(playerId, action) {
        const a = action as Record<string, unknown> | null;
        if (!a || typeof a !== 'object') return;
        if (typeof a.vote === 'number') match.vote(playerId, a.vote);
        if (typeof a.weapon === 'number') match.pickWeapon(playerId, a.weapon);
        if (a.press === 'jump') match.jump(playerId, typeof a.view === 'number' ? a.view : NaN);
        if (a.gift === true) match.gift(playerId);
        if (a.reload === true) match.reload(playerId);
        if (a.disguise === true) match.hide(playerId);
        if (typeof a.dance === 'number') match.dance(playerId, a.dance);
        if (isPair(a.move) && isPair(a.aim)) {
          const n = Number.isSafeInteger(a.n) ? (a.n as number) : 0;
          const view = typeof a.view === 'number' ? a.view : NaN;
          const rise = typeof a.rise === 'number' && Number.isFinite(a.rise) ? a.rise : 0;
          match.input(playerId, a.move, a.aim, a.fire === true, n, view, a.aiming === true, rise, a.sprint === true, a.crouch === true, a.use === true,
            isPair(a.drive) ? a.drive : [0, 0]);
        }
      },
      onPlayerLeave: (playerId) => match.leave(playerId),
    };
  },
};
