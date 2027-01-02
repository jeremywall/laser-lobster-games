import type { State } from './shared.ts';
import { DONE_SECONDS, DOUBLE_SECONDS, PLAY_SECONDS } from './tuning.ts';
import type { Level } from './tune.ts';

/** How much of a fight you're in, from what's happening round your car, and how much music that calls for. */

/** Somebody this close counts as near, and they have to get this far off to stop. */
export const NEAR = 34;
export const GONE = 45;
/**
 * How hot the fight is: each crash or hit, given or taken, adds 1, and a weapon that's after you adds this much a
 * second. It cools by `COOLS` a second. From `THICK` you're in the thick of it, until it's below 1.
 */
export const CHASED = 0.8;
export const COOLS = 0.3;
export const THICK = 2;
export const HOTTEST = 3;
/** When it calms down, the parts go out one at a time, after this many quieter bars. */
export const CALM_BARS = 2;

/** Seconds since the last 30 s began, as of this state: below 0 before that. The music's laid out round it (see tune.ts). */
export function sinceDouble({ phase, clock }: State): number {
  const left = phase === 'ready' ? PLAY_SECONDS + clock : phase === 'play' ? clock : clock - DONE_SECONDS;
  return DOUBLE_SECONDS - left;
}

export class Mood {
  /** What's called for right now. */
  wants: Level = 0;
  /** What's playing. It only changes in `bar`. */
  level: Level = 0;
  private near = false;
  private thick = false;
  private heat = 0;
  private calm = 0;
  private counts = -1;
  private at = 0;

  /** Call it with each state. */
  see(s: State, me: string): void {
    const mine = s.cars.find((c) => c.id === me);
    if (s.phase !== 'play' || !mine) {
      this.wants = 0;
      this.heat = 0;
      this.counts = -1;
      this.at = s.at;
      return;
    }
    const gaps = s.cars.filter((c) => c !== mine && c.wrecked === 0).map((c) => Math.hypot(c.x - mine.x, c.y - mine.y, c.z - mine.z));
    if (mine.wrecked === 0) this.near = Math.min(Infinity, ...gaps) < (this.near ? GONE : NEAR);
    const counts = mine.crashes + mine.shot + mine.landed;
    const since = Math.min(1, Math.max(0, s.at - this.at) / 1000);
    this.at = s.at;
    const chased = s.cars.some((c) => c.pulls === me) || s.missiles.some((m) => m[7] === me);
    const hits = this.counts < 0 ? 0 : Math.max(0, counts - this.counts);
    this.counts = counts;
    this.heat = Math.max(0, Math.min(HOTTEST, this.heat + hits + (chased ? CHASED * since : 0) - COOLS * since));
    this.thick = this.heat >= (this.thick ? 1 : THICK);
    this.wants = this.thick ? 2 : this.near ? 1 : 0;
  }

  /** Call it as each bar starts. Parts come in straight away, and go out one at a time once it's been calmer for a bit. */
  bar(): Level {
    if (this.wants >= this.level) {
      this.level = this.wants;
      this.calm = 0;
    } else if (++this.calm >= CALM_BARS) {
      this.level = (this.level - 1) as Level;
      this.calm = 0;
    }
    return this.level;
  }
}
