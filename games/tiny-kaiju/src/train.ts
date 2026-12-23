import type { Match, Person } from './match.ts';
import { angleTo } from './physics.ts';
import type { TrainView } from './shared.ts';
import { gapTo, onTable } from './town.ts';
import type { Spot } from './town.ts';
import { inward, partAt, TRACK_LONG } from './track.ts';
import {
  DERAIL_REACH, HEIGHT, RADIUS, SMASH_ARC, TRAIN_BACK, TRAIN_PARTS, TRAIN_REACH, TRAIN_SPEED, WRECK_HITS, WRECK_SECONDS, WRECK_SPEED, WRECK_STOP,
} from './tuning.ts';

/**
 * The model train on the server. It goes round and round and knocks over anyone in the way, until somebody smashes it off the rails:
 * then each part of it slides in toward the town and into whatever's there. It's put back on the track a while later.
 */

interface Part extends Spot {
  yaw: number;
  vx: number;
  vz: number;
  spin: number;
}

const round = (n: number) => Math.round(n * 100) / 100;

export class Train {
  /** How far round the engine is, in meters. */
  at = 0;
  /** What's sliding about after it came off: null once a part has hit something. */
  wreck: (Part | null)[] | null = null;
  /** When it's back on the track, once it's come off. */
  backAt: number | null = null;
  derails = 0;
  private wreckEnds = 0;
  private by: string | null = null;
  /** Who each part has knocked over already, so nobody's dragged along. */
  private struck = new Set<string>();

  reset(): void {
    this.at = 0;
    this.wreck = null;
    this.backAt = null;
  }

  get onTrack(): boolean {
    return this.backAt === null;
  }

  parts() {
    return Array.from({ length: TRAIN_PARTS }, (_, i) => partAt(this.at, i));
  }

  /** `looking`: it stops where it is for Dad, even halfway through falling off the track. */
  tick(match: Match, dt: number, looking: boolean): void {
    if (looking) return;
    if (this.wreck) this.slide(match, dt);
    if (this.backAt !== null) {
      if (match.now >= this.backAt) this.reset();
      return;
    }
    this.at = (this.at + TRAIN_SPEED * dt) % TRACK_LONG;
    for (const part of this.parts()) this.bump(match, part, Math.sin(part.yaw), Math.cos(part.yaw), null);
  }

  /** Knocks over whoever's in the way of one part of it. */
  private bump(match: Match, part: Spot, nx: number, nz: number, by: string | null): void {
    for (const p of match.onTop()) {
      if (p.id === by || p.y > HEIGHT * 0.7 || p.y < -0.3) continue;
      const [dx, dz] = [p.x - part.x, p.z - part.z];
      const far = Math.hypot(dx, dz);
      if (far > TRAIN_REACH) continue;
      // Out of the way, and along a bit with it.
      const [ox, oz] = [dx / (far || 1) + nx * 0.8, dz / (far || 1) + nz * 0.8];
      const long = Math.hypot(ox, oz) || 1;
      match.knock(p, by, ox / long, oz / long);
    }
  }

  /** Whether someone's smash would knock it off the rails: any part of it, in front of them. */
  inReach(p: Person): boolean {
    if (!this.onTrack || p.y > HEIGHT) return false;
    return this.parts().some((part) => {
      const [dx, dz] = [part.x - p.x, part.z - p.z];
      return Math.hypot(dx, dz) <= DERAIL_REACH && Math.abs(angleTo(p.yaw, Math.atan2(dx, dz))) <= SMASH_ARC;
    });
  }

  /** Something that knocks it off the rails is here. */
  touches(at: Spot, reach: number): boolean {
    return this.onTrack && this.parts().some((part) => Math.hypot(part.x - at.x, part.z - at.z) <= reach);
  }

  /** Off the rails, in toward the town, and still going the way it was. */
  derail(match: Match, by: string): void {
    if (!this.onTrack) return;
    this.derails++;
    const p = match.find(by);
    if (p) p.tally.derails++;
    this.by = by;
    this.struck.clear();
    this.wreck = this.parts().map((part, i) => {
      const side = inward(part);
      const [x, z] = [side.x + Math.sin(part.yaw) * 0.6, side.z + Math.cos(part.yaw) * 0.6];
      const long = Math.hypot(x, z);
      return { x: part.x, z: part.z, yaw: part.yaw, vx: (x / long) * WRECK_SPEED, vz: (z / long) * WRECK_SPEED, spin: i % 2 ? 4 : -4 };
    });
    this.wreckEnds = WRECK_SECONDS;
    this.backAt = match.now + TRAIN_BACK;
  }

  private slide(match: Match, dt: number): void {
    this.wreckEnds -= dt;
    this.wreck = this.wreck!.map((part) => {
      if (!part) return null;
      const slow = Math.exp(-WRECK_STOP * dt);
      Object.assign(part, { x: part.x + part.vx * dt, z: part.z + part.vz * dt, yaw: part.yaw + part.spin * dt, vx: part.vx * slow, vz: part.vz * slow });
      const speed = Math.hypot(part.vx, part.vz) || 1;
      for (const p of match.onTop()) {
        if (p.id === this.by || this.struck.has(p.id) || p.y > HEIGHT * 0.7 || Math.hypot(p.x - part.x, p.z - part.z) > TRAIN_REACH) continue;
        this.struck.add(p.id);
        match.knock(p, this.by, part.vx / speed, part.vz / speed);
      }
      const hit = match.town.find((b) => b.floors.length > 0 && gapTo(b.lot, part) < RADIUS * 0.6);
      if (hit) match.hurt(hit, Math.round(WRECK_HITS * match.tough), this.by, Math.atan2(part.vx, part.vz), 0, true);
      return hit || !onTable(part.x, part.z) ? null : part;
    });
    if (this.wreckEnds <= 0 || this.wreck.every((part) => part === null)) this.wreck = null;
  }

  view(running: boolean): TrainView {
    return {
      at: round(this.at),
      running: running && this.onTrack,
      wreck: this.wreck && this.wreck.map((part) => part && [round(part.x), round(part.z), round(part.yaw)]),
      away: this.backAt !== null && !this.wreck,
      derails: this.derails,
    };
  }
}
