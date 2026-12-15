/**
 * Keeps ticks on the clock. setInterval runs late (about 62 ms for a 50 ms interval on
 * Windows) and never catches up, which ran the whole game at 80% speed. So the server
 * checks often, and runs a tick whenever one is due.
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
