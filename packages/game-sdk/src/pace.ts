/**
 * Keeps a game's ticks on the clock. `ctx.every(50)` is setInterval, which runs late (about
 * 62 ms on Windows) and never catches up, so a game that moves 50 ms per tick runs at 80%
 * speed. Instead, check often and run a tick whenever one is due:
 *
 *   const pace = new Pace(performance.now(), TICK_MS);
 *   ctx.every(10, () => {
 *     for (let n = pace.due(performance.now()); n > 0; n--) {
 *       match.madeAt = pace.next(); // When this tick was due: send it, so browsers can space states.
 *       match.tick();
 *       ctx.sync();
 *     }
 *   });
 */

/** Further behind than this, after a long stall, and we skip ahead rather than race to catch up. */
const MAX_BEHIND = 5;

export class Pace {
  /** How many ticks have been run or skipped. Tick `n` is due at `n * every` ms. */
  ticks = 0;
  private start: number;
  private every: number;

  constructor(now: number, every: number) {
    this.start = now;
    this.every = every;
  }

  /** How many ticks to run now. */
  due(now: number): number {
    const owed = Math.floor((now - this.start) / this.every) - this.ticks;
    if (owed > MAX_BEHIND) {
      // A jump in time: everyone's browser will see it and start afresh.
      this.ticks += owed - 1;
      return 1;
    }
    return Math.max(0, owed);
  }

  /** Call once for each tick run, before running it. Returns when that tick was due, in ms since the start. */
  next(): number {
    this.ticks += 1;
    return this.ticks * this.every;
  }
}
