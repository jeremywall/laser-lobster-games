import { steerAlong } from './driver.ts';
import { clamp, KART_RADIUS, stepKart } from './physics.ts';
import {
  DONE_SECONDS, LAPS, LAST_CHANCE_SECONDS, MAX_RACE_SECONDS, READY_SECONDS, TICK_MS, VEHICLES,
} from './shared.ts';
import type { Item, KartView, State } from './shared.ts';
import { boxSpots, gap, gridSpot, LENGTH, locate } from './track.ts';

const DT = TICK_MS / 1000;
export const BOOST_SECONDS = 2;
export const SLIP_SECONDS = 1.4;
/** After spinning out you can't be tripped again for a moment. */
export const SAFE_SECONDS = 1.2;
export const SHIELD_SECONDS = 8;
export const BOX_REACH = 3.2;
export const BOX_RESPAWN = 5;
export const BANANA_REACH = 2.2;
export const BANANA_ARM = 0.8;
export const BANANA_LIFE = 30;
const MAX_BANANAS = 14;
/** How far behind your kart a banana lands. */
const DROP_BEHIND = 3.2;

export interface Kart {
  id: string;
  /** Looks only (an index into VEHICLES). */
  vehicle: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  steer: number;
  gas: number;
  /** The last `n` we got from their browser. */
  seen: number;
  boost: number;
  slip: number;
  safe: number;
  shield: number;
  held: Item | null;
  /** How far round the track they've got in total, in units. It starts a bit below zero, behind the line. */
  progress: number;
  /** Where on the lap they were last tick, so the next tick knows how far they went. */
  s: number;
  /** Seconds into the race when they finished, or -1. */
  finishedAt: number;
  /** Bots set this below 1, so they top out a little slower than a good human. */
  skill?: number;
}

export interface Banana {
  x: number;
  z: number;
  arm: number;
  age: number;
}

/** 0 to 1 */
type Random = () => number;

export class Match {
  phase: State['phase'] = 'ready';
  /** Seconds left in `ready` and `done`; seconds raced in `play`. */
  clock = READY_SECONDS;
  /** When the current tick was due, in ms since the round began. Set by the server's pace. */
  madeAt = 0;
  finished = false;
  karts: Kart[];
  bananas: Banana[] = [];
  /** Seconds until each item box is back, or 0 if it's there. */
  boxes: number[] = boxSpots.map(() => 0);
  /** Seconds left for the others once someone has finished, or -1. */
  lastChance = -1;
  private random: Random;

  constructor(ids: string[], random: Random = Math.random) {
    this.random = random;
    const vehicles = shuffled(VEHICLES.map((_, i) => i), random);
    this.karts = ids.map((id, slot) => {
      const g = gridSpot(slot);
      const s = locate(g.x, g.z).s;
      return {
        id, vehicle: vehicles[slot % vehicles.length]!, x: g.x, z: g.z, yaw: g.yaw, speed: 0, steer: 0, gas: 0, seen: 0,
        boost: 0, slip: 0, safe: 0, shield: 0, held: null,
        progress: gap(0, s), s, finishedAt: -1,
      };
    });
  }

  kart(id: string): Kart | undefined {
    return this.karts.find((k) => k.id === id);
  }

  steer(id: string, steer: number, gas: number, n: number): void {
    const k = this.kart(id);
    if (!k) return;
    k.steer = clamp(steer, -1, 1);
    k.gas = clamp(gas, -1, 1);
    k.seen = n;
  }

  /** Uses whatever item you're holding. */
  use(id: string): void {
    const k = this.kart(id);
    if (!k || this.phase !== 'play' || !k.held || k.finishedAt >= 0) return;
    const item = k.held;
    k.held = null;
    if (item === 'boost') {
      k.boost = Math.max(k.boost, BOOST_SECONDS);
    } else if (item === 'shield') {
      k.shield = SHIELD_SECONDS;
    } else {
      this.bananas.push({
        x: k.x - Math.sin(k.yaw) * DROP_BEHIND, z: k.z - Math.cos(k.yaw) * DROP_BEHIND, arm: BANANA_ARM, age: 0,
      });
      if (this.bananas.length > MAX_BANANAS) this.bananas.shift();
    }
  }

  leave(id: string): void {
    this.karts = this.karts.filter((k) => k.id !== id);
  }

  /** Everyone's place, 1 for the front. Finished karts are ordered by when they finished. */
  places(): Map<string, number> {
    const order = [...this.karts].sort((a, b) => {
      if (a.finishedAt >= 0 || b.finishedAt >= 0) {
        if (a.finishedAt < 0) return 1;
        if (b.finishedAt < 0) return -1;
        return a.finishedAt - b.finishedAt;
      }
      return b.progress - a.progress;
    });
    return new Map(order.map((k, i) => [k.id, i + 1]));
  }

  /** The lap someone is on, 1 to LAPS, or LAPS + 1 once they're over the line. */
  lapOf(k: Kart): number {
    return k.finishedAt >= 0 ? LAPS + 1 : clamp(Math.floor(k.progress / LENGTH) + 1, 1, LAPS);
  }

  winnerIds(): string[] {
    const first = this.karts.filter((k) => k.finishedAt >= 0).sort((a, b) => a.finishedAt - b.finishedAt)[0];
    return first ? [first.id] : [];
  }

  /** Back markers get better items. */
  private drawItem(place: number): Item {
    const back = this.karts.length > 1 ? (place - 1) / (this.karts.length - 1) : 0.5;
    const weights: [Item, number][] = [['boost', 1 + 2 * back], ['banana', 2 - 1.5 * back], ['shield', 1 + 0.5 * back]];
    let pick = this.random() * weights.reduce((sum, [, w]) => sum + w, 0);
    for (const [item, w] of weights) {
      pick -= w;
      if (pick < 0) return item;
    }
    return 'boost';
  }

  private trip(k: Kart): void {
    if (k.safe > 0 || k.slip > 0 || k.finishedAt >= 0) return;
    if (k.shield > 0) {
      k.shield = 0;
      k.safe = SAFE_SECONDS;
      return;
    }
    k.slip = SLIP_SECONDS;
    k.safe = SLIP_SECONDS + SAFE_SECONDS;
    k.boost = 0;
  }

  tick(): void {
    if (this.finished) return;
    if (this.phase === 'ready') {
      this.clock -= DT;
      if (this.clock <= 0) {
        this.phase = 'play';
        this.clock = 0;
      }
      return;
    }
    if (this.phase === 'done') {
      this.clock -= DT;
      if (this.clock <= 0) this.finished = true;
      return;
    }

    this.clock += DT;
    const places = this.places();
    for (const k of this.karts) {
      let { steer, gas } = k;
      const over = k.finishedAt >= 0;
      if (over) {
        // Over the line: the kart cruises round by itself and keeps out of the way.
        const spot = locate(k.x, k.z, k.s);
        steer = steerAlong(k, spot, 0);
        gas = k.speed > 14 ? 0 : 1;
      }
      k.boost = Math.max(0, k.boost - DT);
      k.slip = Math.max(0, k.slip - DT);
      k.safe = Math.max(0, k.safe - DT);
      k.shield = Math.max(0, k.shield - DT);
      const spot = stepKart(k, gas, steer, k, DT, k.s);
      k.progress += gap(k.s, spot.s);
      k.s = spot.s;
      if (!over && k.progress >= LAPS * LENGTH) k.finishedAt = this.clock;

      if (k.held === null && !over) {
        boxSpots.forEach((box, i) => {
          if (this.boxes[i]! > 0 || k.held !== null || Math.hypot(k.x - box.x, k.z - box.z) > BOX_REACH) return;
          this.boxes[i] = BOX_RESPAWN;
          k.held = this.drawItem(places.get(k.id) ?? 1);
        });
      }
    }
    this.boxes = this.boxes.map((t) => Math.max(0, t - DT));

    for (const b of this.bananas) {
      b.arm -= DT;
      b.age += DT;
    }
    this.bananas = this.bananas.filter((b) => {
      if (b.age > BANANA_LIFE) return false;
      if (b.arm > 0) return true;
      const hit = this.karts.find(
        (k) => k.finishedAt < 0 && k.slip === 0 && Math.hypot(k.x - b.x, k.z - b.z) < BANANA_REACH + KART_RADIUS * 0.5,
      );
      if (!hit) return true;
      this.trip(hit);
      return false;
    });

    this.bump();

    const racing = this.karts.filter((k) => k.finishedAt < 0);
    if (this.lastChance < 0 && this.karts.some((k) => k.finishedAt >= 0)) this.lastChance = LAST_CHANCE_SECONDS;
    else if (this.lastChance > 0) this.lastChance = Math.max(0, this.lastChance - DT);
    if (racing.length === 0 || this.lastChance === 0 || this.clock >= MAX_RACE_SECONDS) {
      this.phase = 'done';
      this.clock = DONE_SECONDS;
    }
  }

  /** Karts bounce off each other. */
  private bump(): void {
    const reach = KART_RADIUS * 2;
    for (let i = 0; i < this.karts.length; i++) {
      for (let j = i + 1; j < this.karts.length; j++) {
        const a = this.karts[i]!;
        const b = this.karts[j]!;
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let d = Math.hypot(dx, dz);
        if (d >= reach) continue;
        if (d < 0.01) {
          dx = 1;
          dz = 0;
          d = 1;
        }
        const push = (reach - d) / 2;
        a.x -= (dx / d) * push;
        a.z -= (dz / d) * push;
        b.x += (dx / d) * push;
        b.z += (dz / d) * push;
        // The one behind slows a little, the one in front gets a nudge.
        const aheadA = Math.sin(a.yaw) * dx + Math.cos(a.yaw) * dz > 0;
        const [back, front] = aheadA ? [a, b] : [b, a];
        back.speed *= 0.97;
        front.speed = Math.max(front.speed, Math.min(back.speed + 1, front.speed + 0.5));
      }
    }
  }

  view(playerId?: string): State {
    const places = this.places();
    const karts: KartView[] = this.karts.map((k) => ({
      id: k.id, vehicle: k.vehicle,
      x: round(k.x), z: round(k.z), yaw: round(k.yaw, 100), speed: round(k.speed),
      boost: round(k.boost, 10), slip: round(k.slip, 10), shield: k.shield > 0,
      lap: this.lapOf(k), place: places.get(k.id) ?? 1,
      finished: k.finishedAt >= 0 ? round(k.finishedAt, 100) : -1,
      seen: k.seen,
    }));
    return {
      phase: this.phase,
      at: this.madeAt,
      clock: round(this.clock, 100),
      lastChance: this.lastChance < 0 ? -1 : round(this.lastChance, 10),
      karts,
      taken: this.boxes.flatMap((t, i) => (t > 0 ? [i] : [])),
      bananas: this.bananas.map((b): [number, number] => [round(b.x), round(b.z)]),
      // Only your own item. Everyone else's stays secret.
      held: this.kart(playerId ?? '')?.held ?? null,
    };
  }
}

function round(n: number, by = 20): number {
  return Math.round(n * by) / by;
}

/** A shuffled copy, so nobody shares a vehicle until every one has been given out. */
function shuffled<T>(items: T[], random: Random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
