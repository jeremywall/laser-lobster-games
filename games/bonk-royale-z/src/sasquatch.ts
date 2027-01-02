import { floorAt, groundAt, isFree, isInside, pushOut, slopeBelow } from './arena.ts';
import type { Arena } from './arena.ts';
import { NOWHERE } from './lean.ts';
import { findWay, GRAVITY, isGrounded, JUMP, WALK_SPEED } from './physics.ts';
import type { Body } from './physics.ts';
import { TICK_MS } from './shared.ts';

/**
 * The Forest's surprise monster: in some Forest games a big hairy sasquatch walks out of the
 * trees partway through the fight, chases the nearest person and mauls them. Nothing hurts it,
 * so the only answer is to run. It ignores the aliens, and they ignore it. The server decides
 * all of it; `Match` runs it and does the damage.
 */

// Change these to tune the sasquatch. Times are in seconds into the fight.
/** How often a Forest game has one. Other maps never do. */
export const SQUATCH_CHANCE = 1 / 2;
/** It turns up at a random moment in this stretch: never in the first 30 s. */
export const SQUATCH_WINDOW: [number, number] = [30, 200];
/** It walks out at least this far from everyone, if the safe zone has room. */
export const SQUATCH_AWAY = 40;
/** How long it stands and roars before it starts hunting. */
export const SQUATCH_ROAR = 1.5;
/** From its feet to the top of its head: more than twice a person's 1.8. */
export const SQUATCH_HEIGHT = 3.9;
/** How wide it is, both for bumping into things and for shots hitting it. */
export const SQUATCH_RADIUS = 1.1;
/** As a share of a person's walking speed: a little slower, so running away works. */
export const SQUATCH_SPEED = 0.85;
/** It swipes anyone whose middle is this close to its middle. */
export const SQUATCH_REACH = 2.7;
/** Each swipe does this much. Shield and armor take it as usual. */
export const SQUATCH_DAMAGE = 45;
/** Seconds between swipes, so being caught once isn't the end. */
export const SQUATCH_SWIPE_EVERY = 1.5;
/** How fast a swipe knocks you back, and how high. */
export const SQUATCH_SHOVE = 14;
export const SQUATCH_SHOVE_UP = 5;
/** How quickly the knock back dies away: about SQUATCH_SHOVE / this units in all. */
export const SQUATCH_SHOVE_FADE = 5;
/** After chasing someone this long without landing a swipe, it gives up on them... */
export const SQUATCH_BORED_AFTER = 12;
/** ...and leaves them alone for this long. */
export const SQUATCH_BORED_FOR = 10;
/** It won't follow anyone further than this outside the safe circle, and heads back in if it's out that far. */
export const SQUATCH_ZONE_SLACK = 8;

const DT = TICK_MS / 1000;

export interface Sasquatch extends Body {
  yaw: number;
  /** 0 roaring where it came out, 1 hunting. */
  mode: 0 | 1;
  since: number;
  target: string | null;
  /** When it started chasing its target, and when it last swiped anyone. */
  chaseSince: number;
  nextSwipe: number;
  /** Who it's given up on, and until when. */
  bored: Map<string, number>;
  /** Where it's wandering while nobody's worth chasing. */
  wander: { x: number; z: number } | null;
  nextThought: number;
  heading: number | null;
  /** Where it was on recent ticks, newest last, for checking shots back in time. */
  past: [number, number, number][];
}

/** Someone it can chase. */
interface Prey { id: string; x: number; y: number; z: number; alive: boolean; gliding: boolean }

interface Circle { x: number; z: number; r: number; nx: number; nz: number; nr: number }

/** Picks a moment for the sasquatch, or Infinity if this game has none. Only the Forest ever has one. */
export function squatchMoment(kind: string, random: () => number): number {
  if (kind !== 'forest' || random() >= SQUATCH_CHANCE) return Infinity;
  return SQUATCH_WINDOW[0] + random() * (SQUATCH_WINDOW[1] - SQUATCH_WINDOW[0]);
}

/** The sasquatch, stepping out somewhere open inside the zone and as far from everyone as it can. */
export function emerge(arena: Arena, zone: Circle, prey: Prey[], now: number, random: () => number): Sasquatch {
  const people = prey.filter((p) => p.alive);
  const apart = (x: number, z: number) => Math.min(Infinity, ...people.map((p) => Math.hypot(p.x - x, p.z - z)));
  const reach = Math.max(10, Math.min(zone.r, zone.nr + 20) * 0.85);
  let spot = { x: zone.nx, z: zone.nz };
  let best = -1;
  for (let tries = 0; tries < 40; tries++) {
    const a = random() * Math.PI * 2;
    const out = Math.sqrt(random()) * reach;
    const x = zone.nx + Math.sin(a) * out;
    const z = zone.nz + Math.cos(a) * out;
    if (!isInside(arena, x, z, 4) || !isFree(arena, x, z, SQUATCH_RADIUS + 0.3)) continue;
    const far = apart(x, z);
    if (far > best) {
      spot = { x, z };
      best = far;
    }
    if (far >= SQUATCH_AWAY && tries >= 10) break;
  }
  return {
    x: spot.x, y: groundAt(arena, spot.x, spot.z), z: spot.z, vy: 0, yaw: random() * Math.PI * 2, mode: 0, since: now,
    target: null, chaseSince: now, nextSwipe: now + SQUATCH_ROAR, bored: new Map(), wander: null, nextThought: 0, heading: null,
    past: [],
  };
}

/**
 * One tick of the sasquatch: roaring, or chasing the nearest person it hasn't given up on.
 * Returns who it swipes this tick, if anyone.
 */
export function moveSquatch<P extends Prey>(
  arena: Arena, s: Sasquatch, prey: P[], zone: Circle, now: number, random: () => number,
): P | null {
  if (s.mode === 0) {
    step(arena, s, 0, 0);
    if (now - s.since >= SQUATCH_ROAR) s.mode = 1;
    return null;
  }

  const fromZone = (p: { x: number; z: number }) => Math.hypot(p.x - zone.x, p.z - zone.z) - zone.r;
  if (now >= s.nextThought) {
    s.nextThought = now + 0.25;
    // The nearest person still in, who has landed, isn't too far outside the zone, and it hasn't given up on.
    let best: P | null = null;
    for (const p of prey) {
      if (!p.alive || p.gliding || (s.bored.get(p.id) ?? 0) > now || fromZone(p) > SQUATCH_ZONE_SLACK) continue;
      if (!best || Math.hypot(p.x - s.x, p.z - s.z) < Math.hypot(best.x - s.x, best.z - s.z)) best = p;
    }
    if ((best?.id ?? null) !== s.target) {
      s.target = best?.id ?? null;
      s.chaseSince = now;
    }
    // Chasing someone it can't catch for too long: it loses interest and goes after someone else.
    if (best && now - s.chaseSince > SQUATCH_BORED_AFTER) {
      s.bored.set(best.id, now + SQUATCH_BORED_FOR);
      s.target = null;
      best = null;
      s.wander = null;
    }
    let goal: { x: number; z: number } | null = best;
    if (fromZone(s) > SQUATCH_ZONE_SLACK) {
      goal = { x: zone.nx, z: zone.nz };
    } else if (!goal) {
      // Nobody to chase: amble somewhere else inside the zone.
      if (!s.wander || Math.hypot(s.wander.x - s.x, s.wander.z - s.z) < 4 || fromZone(s.wander) > 0) {
        // With the storm off the zone goes past the edge of the map: then it tries again, or it would walk into the edge for good.
        let tries = 0;
        do {
          const a = random() * Math.PI * 2;
          const out = random() * Math.max(5, Math.min(zone.r, zone.nr) * 0.7);
          s.wander = { x: zone.nx + Math.sin(a) * out, z: zone.nz + Math.cos(a) * out };
        } while (!isInside(arena, s.wander.x, s.wander.z, 4) && ++tries < 20);
      }
      goal = s.wander;
    }
    s.heading = Math.hypot(goal.x - s.x, goal.z - s.z) < 1 ? null : Math.atan2(goal.x - s.x, goal.z - s.z);
  }

  let dx = 0;
  let dz = 0;
  if (s.heading !== null) {
    const way = findWay(arena, s, s.heading);
    dx = Math.sin(way.heading) * SQUATCH_SPEED;
    dz = Math.cos(way.heading) * SQUATCH_SPEED;
    if (way.hop && isGrounded(arena, s)) s.vy = JUMP;
    s.yaw = way.heading;
  }
  step(arena, s, dx, dz);

  if (now < s.nextSwipe) return null;
  const victim = prey.find((p) => p.alive && !p.gliding && Math.hypot(p.x - s.x, p.z - s.z) < SQUATCH_REACH
    && p.y < s.y + SQUATCH_HEIGHT && p.y + 1.8 > s.y);
  if (!victim) return null;
  s.nextSwipe = now + SQUATCH_SWIPE_EVERY;
  s.yaw = Math.atan2(victim.x - s.x, victim.z - s.z);
  // A swipe that lands is real progress, so it keeps at it.
  if (victim.id === s.target) s.chaseSince = now;
  return victim;
}

/** Walks like a person, but wider. */
function step(arena: Arena, s: Sasquatch, dx: number, dz: number): void {
  const standing = s.vy <= 0 && s.y - floorAt(arena, s.x, s.z, s.y) < 0.05;
  s.x += dx * WALK_SPEED * DT;
  s.z += dz * WALK_SPEED * DT;
  pushOut(arena, s, SQUATCH_RADIUS);
  // Downhill, it follows the slope.
  const down = standing ? slopeBelow(arena, s.x, s.z, s.y) : NOWHERE;
  if (down > NOWHERE) s.y = down;
  const floor = floorAt(arena, s.x, s.z, s.y);
  s.vy -= GRAVITY * DT;
  s.y += s.vy * DT;
  if (s.y <= floor) {
    s.y = floor;
    s.vy = 0;
  }
}
