import { along, meet } from './guns.ts';
import type { News } from './shared.ts';
import { HIT_SIZE, SHOT, TICK_MS } from './tuning.ts';
import type { Spot } from './world.ts';

/**
 * The shots in the air, as this browser shows them. Yours fly the moment you shoot, and stop at
 * whoever they reach on your screen. The server judges them by the same picture, so the two agree.
 * Everyone else's are drawn in the past along with their planes, and the server says when they hit.
 */

export interface Tracer {
  /** Unlike any other, for giving each its own spin. */
  key: number;
  by: string;
  from: Spot;
  way: Spot;
  /** Seconds it's been flying, and can. */
  age: number;
  lasts: number;
}

/** Somebody a shot could reach, and where they were drawn in the last frame. */
export interface Seen { id: string; was: Spot; now: Spot }

export const tracerSpot = (t: Tracer): Spot => along(t.from, t.way, t.age * SHOT.speed);

export class Tracers {
  private mine: Tracer[] = [];
  /** By the number the server gave them. `born` is its time. */
  private theirs = new Map<number, Tracer & { born: number }>();
  /** Ones that hit before they were ever drawn: what happens to you shows straight away. */
  private early = new Set<number>();
  private keys = 0;

  /** You shot. */
  add(by: string, from: Spot, way: Spot, lasts: number): void {
    this.mine.push({ key: ++this.keys, by, from, way, age: 0, lasts });
  }

  /** Somebody else did, in the state made at `at`. */
  hear(news: Extract<News, { what: 'shot' }>, at: number, lasts: number): void {
    if (this.early.delete(news.n)) return;
    this.theirs.set(news.n, { key: ++this.keys, by: news.by, from: news.from, way: news.way, age: 0, lasts, born: at - TICK_MS });
  }

  /** One of theirs hit somebody. */
  drop(n: number): void {
    if (!this.theirs.delete(n)) this.early.add(n);
  }

  /** Flies yours on by `dt`. Returns who they reached. */
  step(dt: number, others: readonly Seen[]): string[] {
    const reached: string[] = [];
    this.mine = this.mine.filter((t) => {
      const from = tracerSpot(t);
      t.age += dt;
      const to = tracerSpot(t);
      const met = others.find((o) => meet(from, to, o.was, o.now, HIT_SIZE));
      if (met) reached.push(met.id);
      return !met && t.age < t.lasts;
    });
    return reached;
  }

  /** What's in the air, with everyone else's as they were at the server's time `when`. */
  all(when: number): Tracer[] {
    const out = [...this.mine];
    for (const [n, t] of this.theirs) {
      t.age = (when - t.born) / 1000;
      if (t.age >= t.lasts) this.theirs.delete(n);
      else if (t.age >= 0) out.push(t);
    }
    return out;
  }
}
