import { areMates } from './teams.ts';
import type { State } from './shared.ts';
import { WEAPONS } from './shared.ts';

// Change these to tune the markers that show which way gunfire is coming from.
/** Shots fired further away than this don't show. Shots that hit you always do. */
export const INCOMING_RANGE = 60;
/** Seconds a marker takes to fade out. */
export const INCOMING_FADE = 1.2;
/** Seconds a marker stays at full strength before it starts fading. */
export const INCOMING_HOLD = 0.25;
/** The most markers on screen at once. The oldest goes first. */
export const INCOMING_MOST = 6;
/** Red for shots that hit you, and a soft amber for ones that are just nearby. */
export const INCOMING_COLORS = { hit: '#ff2b2b', near: '#ffcf70' } as const;

/** Where some gunfire came from, on the ground. */
export interface Incoming {
  /** One marker per shooter, so a stream of SMG fire is one marker. */
  key: string;
  x: number;
  z: number;
  /** It hit you, rather than just being nearby. */
  hit: boolean;
  /** When it last fired, in seconds. */
  at: number;
}

/**
 * Keeps track of the gunfire around you, from one state to the next, and which markers
 * should be showing. It's fed every state, and the browser draws `live(now)` each frame.
 */
export class IncomingFire {
  private markers = new Map<string, Incoming>();
  /** Where each alien laser came from, and whose it was, by laser id. */
  private lasers = new Map<number, { x: number; z: number; key: string }>();

  /** Notes the gunfire between two states, as seen by `me`, at `now` seconds. */
  note(before: State, after: State, me: string, now: number): void {
    // Remember where every new laser came from, even when it won't show, so a hit can point back.
    const fresh: number[] = [];
    for (const [id, x, , z] of after.lasers) {
      if (this.lasers.has(id)) continue;
      let key = `laser:${id}`;
      let best = 3;
      for (const [alien, ax, , az] of after.aliens) {
        const far = Math.hypot(ax - x, az - z);
        if (far < best) {
          best = far;
          key = `alien:${alien}`;
        }
      }
      this.lasers.set(id, { x, z, key });
      fresh.push(id);
    }

    const mine = after.players.find((p) => p.id === me);
    if (mine && mine.alive && after.phase === 'play') {
      const near = (x: number, z: number) => Math.hypot(x - mine.x, z - mine.z) < INCOMING_RANGE;
      // You, or a teammate: nothing they do can hurt you.
      const friendly = (by: string) => by === me || after.players.some((p) => p.id === by && areMates(p, mine));
      // Near misses first, so a hit from the same shooter on the same tick wins.
      for (const [by, , x, , z] of after.shots) {
        if (!friendly(by) && near(x, z)) this.add({ key: by, x, z, hit: false, at: now });
      }
      // The flamethrower doesn't send shots, only that it's going.
      for (const p of after.players) {
        if (!friendly(p.id) && p.alive && p.firing && WEAPONS[p.weapon] === 'flame' && near(p.x, p.z)) {
          this.add({ key: p.id, x: p.x, z: p.z, hit: false, at: now });
        }
      }
      for (const id of fresh) {
        const from = this.lasers.get(id)!;
        if (near(from.x, from.z)) this.add({ ...from, hit: false, at: now });
      }
      for (const [x, , z, by] of after.booms) {
        if (!friendly(by) && near(x, z)) this.add({ key: `boom:${by}`, x, z, hit: false, at: now });
      }
      for (const [by, on] of after.hits) {
        if (on !== me || by === me || by === 'zone' || by === 'sasquatch' || by === 'pirates' || by === 'kraken' || by === 'chicken') continue;
        const from = by === 'alien' ? this.laserThatHit(before, after, mine) : this.shooter(after, by);
        if (from) this.add({ ...from, hit: true, at: now });
      }
    }

    // Lasers that are gone are forgotten, once they've had their chance to hit.
    const flying = new Set(after.lasers.map(([id]) => id));
    for (const id of this.lasers.keys()) if (!flying.has(id)) this.lasers.delete(id);
    this.trim(now);
  }

  /** The markers still showing at `now` seconds, with how strong each is, from 1 down to 0. */
  live(now: number): (Incoming & { strength: number })[] {
    this.trim(now);
    return [...this.markers.values()].map((m) => ({ ...m, strength: strength(now - m.at) }));
  }

  clear(): void {
    this.markers.clear();
    this.lasers.clear();
  }

  private add(marker: Incoming): void {
    const old = this.markers.get(marker.key);
    // A near miss doesn't turn a fresh hit back to a near miss; it just follows the shooter.
    if (old && old.hit && !marker.hit && marker.at - old.at < INCOMING_FADE / 2) {
      old.x = marker.x;
      old.z = marker.z;
      return;
    }
    this.markers.delete(marker.key);
    this.markers.set(marker.key, marker);
  }

  private trim(now: number): void {
    for (const [key, m] of this.markers) if (now - m.at >= INCOMING_FADE) this.markers.delete(key);
    // Oldest first, since a Map keeps the order things were set in.
    while (this.markers.size > INCOMING_MOST) this.markers.delete(this.markers.keys().next().value!);
  }

  /** Where a shooter fired from this tick, or where they are. */
  private shooter(after: State, by: string): { key: string; x: number; z: number } | null {
    const shot = after.shots.find((s) => s[0] === by);
    if (shot) return { key: by, x: shot[2], z: shot[4] };
    const p = after.players.find((q) => q.id === by);
    return p ? { key: by, x: p.x, z: p.z } : null;
  }

  /** The laser that hit you is the one that vanished nearest to you. */
  private laserThatHit(before: State, after: State, mine: { x: number; z: number }): { key: string; x: number; z: number } | null {
    const flying = new Set(after.lasers.map(([id]) => id));
    let best: { key: string; x: number; z: number } | null = null;
    let closest = Infinity;
    for (const [id, x, , z] of before.lasers) {
      const from = this.lasers.get(id);
      const far = Math.hypot(x - mine.x, z - mine.z);
      if (flying.has(id) || !from || far >= closest) continue;
      closest = far;
      best = from;
    }
    if (best) return best;
    // Fired and landed between two states: point at the nearest alien.
    for (const [id, x, , z] of after.aliens) {
      const far = Math.hypot(x - mine.x, z - mine.z);
      if (far < closest) {
        closest = far;
        best = { key: `alien:${id}`, x, z };
      }
    }
    return best;
  }
}

/** Full for INCOMING_HOLD, then fading to nothing at INCOMING_FADE. */
export function strength(age: number): number {
  if (age <= INCOMING_HOLD) return 1;
  return Math.max(0, 1 - (age - INCOMING_HOLD) / (INCOMING_FADE - INCOMING_HOLD));
}

/**
 * Which way to point a marker on screen, in radians clockwise from straight up, for something
 * at (x, z) seen from (fromX, fromZ) facing `yaw`. Straight up is ahead and straight down is behind.
 */
export function markerAngle(fromX: number, fromZ: number, yaw: number, x: number, z: number): number {
  const toward = Math.atan2(x - fromX, z - fromZ);
  const turn = toward - yaw;
  // A yaw of 0 faces +z, and turning right makes yaw smaller, so clockwise on screen is minus.
  return -Math.atan2(Math.sin(turn), Math.cos(turn));
}
