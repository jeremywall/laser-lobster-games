import { clamp, fly, HANDS_OFF, newPlane } from './flight.ts';
import type { Plane, Stick } from './flight.ts';
import { stickFrom } from './shared.ts';
import type { PlaneView, State } from './shared.ts';
import { DONE_SECONDS, PLAY_SECONDS, READY_SECONDS, TICK_MS } from './tuning.ts';
import type { World } from './world.ts';

interface Flier {
  id: string;
  plane: Plane;
  steer: number;
  climb: number;
  /** Buttons down now, and any tapped since the last tick. */
  held: number;
  tapped: number;
  seen: number;
}

const SECONDS = { ready: READY_SECONDS, play: PLAY_SECONDS, done: DONE_SECONDS } as const;
const round = (n: number, by: number): number => Math.round(n * by) / by;

/** Where the nth of `count` planes starts: spread round a ring, all facing the middle. */
export function startSpot(world: World, n: number, count: number): Plane {
  const a = (n / Math.max(1, count)) * Math.PI * 2;
  const { out, high } = world.start;
  return newPlane(Math.sin(a) * out, high, Math.cos(a) * out, Math.atan2(-Math.sin(a), -Math.cos(a)));
}

/** One round, as the server has it. */
export class Match {
  phase: State['phase'] = 'ready';
  clock: number = READY_SECONDS;
  finished = false;
  /** When the tick being run was due, in ms since the start. */
  madeAt = 0;
  private fliers: Flier[];
  private world: World;

  constructor(ids: readonly string[], world: World) {
    this.world = world;
    this.fliers = ids.map((id, i) => ({ id, plane: startSpot(world, i, ids.length), steer: 0, climb: 0, held: 0, tapped: 0, seen: 0 }));
  }

  plane(id: string): Plane | undefined {
    return this.fliers.find((f) => f.id === id)?.plane;
  }

  steer(id: string, steer: number, climb: number, held: number, n: number): void {
    const f = this.fliers.find((o) => o.id === id);
    if (!f) return;
    f.steer = clamp(steer, -1, 1);
    f.climb = clamp(climb, -1, 1);
    f.held = held;
    f.tapped |= held;
    f.seen = Math.max(f.seen, n);
  }

  leave(id: string): void {
    this.fliers = this.fliers.filter((f) => f.id !== id);
  }

  tick(): void {
    if (this.finished) return;
    const dt = TICK_MS / 1000;
    for (const f of this.fliers) {
      // Before the start and after the end, planes fly themselves.
      const stick: Readonly<Stick> = this.phase === 'play' ? stickFrom(f.steer, f.climb, f.held | f.tapped) : HANDS_OFF;
      f.tapped = 0;
      fly(f.plane, stick, dt, this.world);
    }
    this.clock -= dt;
    if (this.clock > 1e-6) return;
    if (this.phase === 'done') {
      this.clock = 0;
      this.finished = true;
      return;
    }
    this.phase = this.phase === 'ready' ? 'play' : 'done';
    this.clock = SECONDS[this.phase];
  }

  view(): State {
    return { phase: this.phase, at: this.madeAt, clock: round(this.clock, 100), planes: this.fliers.map(viewOf) };
  }
}

function viewOf({ id, plane: p, seen }: Flier): PlaneView {
  return {
    id, seen, x: round(p.x, 100), y: round(p.y, 100), z: round(p.z, 100), yaw: round(p.yaw, 1000), pitch: round(p.pitch, 1000), bank: round(p.bank, 1000),
    turn: round(p.turn, 1000), speed: round(p.speed, 100), boost: round(p.boost, 10), boosting: p.boosting, trick: p.trick, age: round(p.age, 1000),
    rest: round(p.rest, 1000), touch: round(p.touch, 1000), bumps: p.bumps, hit: p.hit,
  };
}
