import { noseOf } from './flight.ts';
import type { Plane } from './flight.ts';
import { spotOf } from './guns.ts';
import { seek } from './missiles.ts';
import type { MissileView, State } from './shared.ts';
import { TICK_MS } from './tuning.ts';
import type { Spot, World } from './world.ts';

/**
 * Where this browser draws the missiles. Your own plane is drawn a little ahead of what the server's told
 * you, and everyone else a little behind, so a missile after you is flown on to where your plane is, and you
 * see it come as close as it really does. Yours leave from your plane, and slip back in time to whoever they're
 * after. Any others are drawn in the past with the planes.
 */

/** Yours take this long to slip back. */
const SLIP_MS = 1500;
/** No further ahead than this. */
const MOST_AHEAD_MS = 700;
/** How much of its past to keep. */
const KEEP = 24;

interface Track { seen: { at: number; m: MissileView }[]; over: boolean }

const mix = (a: Spot, b: Spot, t: number): Spot => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export class Tracks {
  private tracks = new Map<number, Track>();
  private world: World;

  constructor(world: World) {
    this.world = world;
  }

  hear({ missiles, at }: Pick<State, 'missiles' | 'at'>): void {
    for (const t of this.tracks.values()) t.over = true;
    for (const m of missiles) {
      const t = this.tracks.get(m.n);
      if (!t) {
        this.tracks.set(m.n, { seen: [{ at, m }], over: false });
        continue;
      }
      t.over = false;
      // The same state again changes nothing.
      if (t.seen.at(-1)!.at === at) t.seen.pop();
      t.seen.push({ at, m });
      if (t.seen.length > KEEP) t.seen.shift();
    }
  }

  /** What's in the air. `ahead` is the server's time that your own plane `mine` is drawn at, and `behind` everyone else's. */
  all(me: string, mine: Plane | null, ahead: number, behind: number): MissileView[] {
    const out: MissileView[] = [];
    for (const [n, { seen, over }] of this.tracks) {
      const { at: first, m } = seen[0]!;
      const last = seen.at(-1)!;
      let when = behind;
      if (m.on === me) when = ahead;
      else if (m.by === me) when = ahead + (behind - ahead) * Math.min(1, Math.max(0, (ahead - first + m.age * 1000) / SLIP_MS));
      // What happens to you shows straight away.
      if (over && (m.on === me || when > last.at)) {
        this.tracks.delete(n);
        continue;
      }
      // It left during the tick before it was first seen.
      if (when < first - TICK_MS) continue;
      out.push(this.at(seen, when, m.on === me ? mine : null));
    }
    return out;
  }

  private at(seen: Track['seen'], when: number, mine: Plane | null): MissileView {
    const last = seen.at(-1)!;
    if (when <= last.at) {
      const i = Math.max(0, seen.findIndex((s) => s.at >= when));
      const [a, b] = [seen[Math.max(0, i - 1)]!, seen[i]!];
      const t = a === b ? 1 : Math.max(0, (when - a.at) / (b.at - a.at));
      return { ...b.m, spot: mix(a.m.spot, b.m.spot, t), way: mix(a.m.way, b.m.way, t), age: a.m.age + (b.m.age - a.m.age) * t };
    }
    // On from what we last heard, toward you if it's after you, and straight if it isn't.
    const m = { ...last.m, left: Infinity, turned: null };
    const ahead = Math.min(MOST_AHEAD_MS, when - last.at) / 1000;
    const it = mine && { was: spotOf(mine), now: spotOf(mine), nose: noseOf(mine), speed: mine.speed };
    if (it) seek(m, it, ahead, this.world);
    else m.spot = mix(m.spot, [m.spot[0] + m.way[0], m.spot[1] + m.way[1], m.spot[2] + m.way[2]], m.speed * ahead);
    // Only the server knows whether it's been shaken off.
    return { ...m, lost: last.m.lost, age: last.m.age + ahead };
  }
}
