import type { ServerGame } from '@lobster/game-sdk';
import { isCoatColor, isCoatPattern } from './coats.ts';
import { Contest } from './contest.ts';
import { manifest } from './manifest.ts';
import { Match } from './match.ts';
import { isPart } from './parts.ts';
import { earnsWin, MOST_STARS } from './shared.ts';

type Loose<K extends string> = Partial<Record<K, unknown>> | null | undefined;

export const game: ServerGame = {
  manifest,
  create(ctx) {
    const clock = () => performance.now();
    const ids = ctx.players.map((p) => p.id);
    const match = ctx.options.mode === 'style' ? new Contest(ids, clock()) : new Match(ids, clock());
    const contest = match instanceof Contest ? match : null;
    let cancel = () => {};
    // Nothing moves on the server between phases, so it sleeps until the next deadline instead of
    // running a loop. Deadlines are times, not counts, so a late timer can't add up.
    function wait() {
      cancel();
      cancel = ctx.after(Math.max(0, match.dueAt - clock()), () => {
        const changed = match.advance(clock());
        if (match.finished) return end();
        if (changed) ctx.sync();
        wait();
      });
    }
    function end() {
      if (match instanceof Contest) return ctx.finish({ winnerIds: [...match.winners], team: false });
      // In Mystery Makeover everyone who's still here got the stars together, and enough of them is a win for all.
      const playerIds = ctx.players.map((p) => p.id);
      ctx.finish({
        winnerIds: earnsWin(match.stars) ? playerIds : [], team: true, stars: { got: match.stars, outOf: MOST_STARS, playerIds },
      });
    }
    wait();
    return {
      view: (playerId) => match.view(playerId, clock()),
      onAction(playerId, action) {
        const a = action as Loose<'pick' | 'done' | 'coat' | 'vote'>;
        const pick = a?.pick as Loose<'round' | 'part' | 'item'>;
        const coat = a?.coat as Loose<'round' | 'color' | 'pattern'>;
        const vote = a?.vote as Loose<'round' | 'cat'>;
        let changed = false;
        if (typeof pick?.round === 'number' && isPart(pick.part) && typeof pick.item === 'string') {
          changed = match.pick(playerId, pick.round, pick.part, pick.item);
        }
        if (contest && typeof coat?.round === 'number' && isCoatColor(coat.color) && isCoatPattern(coat.pattern)) {
          changed = contest.dye(playerId, coat.round, { color: coat.color, pattern: coat.pattern }) || changed;
        }
        if (contest && typeof vote?.round === 'number' && typeof vote.cat === 'number') {
          changed = contest.vote(playerId, vote.round, vote.cat, clock()) || changed;
        }
        if (typeof a?.done === 'number') changed = match.finishPicking(playerId, a.done, clock()) || changed;
        if (!changed) return;
        ctx.sync();
        wait();
      },
      onPlayerLeave(playerId) {
        match.leave(playerId, clock());
        if (match.finished) return;
        ctx.sync();
        wait();
      },
    };
  },
};
