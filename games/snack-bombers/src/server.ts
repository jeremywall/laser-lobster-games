import type { ServerGame } from '@lobster/game-sdk';
import { Pace } from '@lobster/game-sdk/pace';
import { Bot, spreadSkills } from './bot.ts';
import { GUEST, makeFlocks } from './flocks.ts';
import { isHat } from './hats.ts';
import { manifest } from './manifest.ts';
import { Match } from './match.ts';
import { SHORT_ROUND_SECONDS, TICK_MS } from './tuning.ts';

/** Windows timers fire no closer than about 15.6 ms anyway. */
const CHECK_MS = 10;
/** The test option for the time of day. */
const DAYS: Readonly<Record<string, number>> = { morning: 0, midday: 0.5, sunset: 1 };

export const game: ServerGame = {
  manifest,
  create(ctx) {
    const flocks = ctx.options.flocks === 'two' ? makeFlocks(ctx.players) : null;
    const { wave, trouble, day, length } = ctx.testOptions;
    const match = new Match([...ctx.players.map((p) => p.id), ...(flocks?.guest ? [GUEST.id] : [])], ctx.options.rounds === '5' ? 5 : 3, Math.random, {
      flockOf: flocks?.flockOf, guest: flocks?.guest, waveSoon: wave === 'soon', always: trouble === 'always', day: DAYS[day ?? ''], lasts: length === 'short' ? SHORT_ROUND_SECONDS : undefined,
    });
    const robots = [...ctx.players.filter((p) => p.isBot).map((p) => p.id), ...(flocks?.guest ? [GUEST.id] : [])];
    const skills = spreadSkills(robots.length);
    const bots = robots.map((id, i) => new Bot(id, skills[i]!));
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
      onPlayerLeave(playerId) {
        // In a flock a bot takes over, so the sides stay even.
        if (!flocks) match.leave(playerId);
        else if (match.gull(playerId) && !bots.some((b) => b.id === playerId)) bots.push(new Bot(playerId, 0.5));
      },
    };
  },
};
