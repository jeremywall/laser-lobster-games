import type { Unit } from './army.ts';
import type { Match, Person, Target } from './match.ts';
import { TICK_MS } from './shared.ts';
import type { MonsterKind, Throwable } from './shared.ts';
import { alongFall, cellAt, cells, gapTo, isTall, strengthOf } from './town.ts';
import type { Lot, Spot } from './town.ts';
import {
  FLOOR_HEIGHT, GRAB_REACH, GUST_HITS, GUST_PUSH, GUST_REACH, GUST_SLIP, GUST_SPEED, HEIGHT, POWERS, RADIUS, ROLL_HITS, SODA_HITS, SODA_REACH, SODA_SPEED, SODA_WIDE,
  SPIN_HITS, SPIN_REACH, SPIN_RIVAL_REACH, TALL, THROW_DROP, THROW_HITS, THROW_LIFT, THROW_SPEED, TONGUE_HITS, TONGUE_REACH, TONGUE_SPEED, TONGUE_WIDE,
} from './tuning.ts';

/** What each monster's power does, a tick at a time. How long they last and wait is in tuning.ts, and what they do to walking in shared.ts. */

export interface Doing {
  kind: MonsterKind;
  startedAt: number;
  endsAt: number;
  /** The way they were facing. */
  yaw: number;
  /** Everything it's hit already: each only once. */
  hit: Set<Target | string>;
  /** How far the soda, the gust or the tongue has got. */
  far: number;
  /** The tongue has caught something, so it's on its way back in. */
  caught: boolean;
  holding: Throwable | null;
}

export interface Thrown {
  n: number;
  what: Throwable;
  by: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
}

/** How wide each of the ones that go straight ahead is, either side of its line, this far along it. */
const WIDTHS = {
  lizard: () => SODA_WIDE,
  moth: (along: number) => 0.5 + along * 0.3,
  frog: () => TONGUE_WIDE,
};
export const REACHES = { lizard: SODA_REACH, moth: GUST_REACH, frog: TONGUE_REACH };
export type Straight = keyof typeof REACHES;
export const isStraight = (kind: MonsterKind): kind is Straight => kind in REACHES;

/** How far along the line a building is, or null if it's out of the way or further than `far`. */
export function lotAlong(kind: Straight, p: Spot, yaw: number, far: number, lot: Lot): number | null {
  for (let along = 0.2; along <= far + 1e-6; along += 0.2) {
    if (gapTo(lot, { x: p.x + Math.sin(yaw) * along, z: p.z + Math.cos(yaw) * along }) <= WIDTHS[kind](along)) return along;
  }
  return null;
}

/** The same for a monster or a tank. */
export function spotAlong(kind: Straight, p: Spot, yaw: number, far: number, at: Spot): number | null {
  const { along, side } = alongFall(p, yaw, at);
  return along >= -0.2 && along <= far + RADIUS && Math.abs(side) <= WIDTHS[kind](along) + RADIUS * 0.8 ? along : null;
}

const levelOf = (y: number) => Math.max(0, Math.floor((y + 0.3) / FLOOR_HEIGHT));

/** What a crab would pick up here: a tank if there's one to hand, a tree if it's by some, and otherwise a car. There's always a car somewhere about. */
export function toHand(match: Match, p: Person): { what: Throwable; unit: Unit | null } {
  const near = (at: Spot) => Math.hypot(at.x - p.x, at.z - p.z) <= GRAB_REACH;
  const unit = match.army.units.find((u) => u.kind === 'tank' && u.landing === 0 && near(u)) ?? null;
  if (unit) return { what: 'tank', unit };
  return { what: cells(match.round, 'T').some((c) => near(cellAt(c.column, c.row))) ? 'tree' : 'car', unit: null };
}

export function startPower(match: Match, p: Person): void {
  const { kind } = p;
  let holding: Throwable | null = null;
  if (kind === 'crab') {
    const { what, unit } = toHand(match, p);
    holding = what;
    if (unit) match.army.smash(match, p.id, (u) => u === unit);
  }
  p.doing = { kind, startedAt: match.now, endsAt: match.now + POWERS[kind].lasts, yaw: p.yaw, hit: new Set(), far: 0, caught: false, holding };
  p.powerReadyAt = match.now + POWERS[kind].wait;
  p.powers++;
}

/** Once a tick while it lasts, and once more as it ends. Never while Dad's looking: that stops them all. */
export function usePower(match: Match, p: Person, doing: Doing): void {
  const ends = match.now >= doing.endsAt - 1e-6;
  const since = match.now - doing.startedAt;
  switch (doing.kind) {
    case 'lizard': soda(match, p, doing, since); break;
    case 'crab': if (ends) throwIt(match, p, doing.holding ?? 'car'); break;
    // What the ball does when it runs into a building is up to `rollInto`.
    case 'hamster': hitRivals(match, p, doing, RADIUS * 2 + 0.25); break;
    case 'moth': gust(match, p, doing, since); break;
    case 'frog': tongue(match, p, doing, since); break;
    case 'dino': spin(match, p, doing); break;
  }
  if (ends) p.doing = null;
}

/** Rivals it can still hit, where they were on the screen of whoever's doing it. */
function rivals(match: Match, p: Person, doing: Doing): { rival: Person; at: Spot }[] {
  return match.onTop().flatMap((rival) => {
    if (rival === p || doing.hit.has(rival.id) || match.isDown(rival) || match.isSafe(rival)) return [];
    const at = rival.past[Math.min(p.behind, rival.past.length - 1)] ?? rival;
    return Math.abs(at.y - p.y) > HEIGHT ? [] : [{ rival, at }];
  });
}

function buildings(match: Match, doing: Doing): Target[] {
  return match.town.filter((b) => b.floors.length > 0 && !doing.hit.has(b));
}

const canReach = (p: Person, u: Unit) => u.y - p.y <= HEIGHT + 1;

/** Knocks over everyone this close, and finishes any of the army there. Used by the two that hit all around. */
function hitRivals(match: Match, p: Person, doing: Doing, reach: number): void {
  for (const { rival, at } of rivals(match, p, doing)) {
    const [dx, dz] = [at.x - p.x, at.z - p.z];
    const far = Math.hypot(dx, dz);
    if (far > reach) continue;
    doing.hit.add(rival.id);
    match.knock(rival, p.id, far > 0.01 ? dx / far : 1, far > 0.01 ? dz / far : 0);
  }
  match.army.smash(match, p.id, (u) => canReach(p, u) && Math.hypot(u.x - p.x, u.z - p.z) <= reach);
  if (p.y < HEIGHT && match.train.touches(p, reach)) match.train.derail(match, p.id);
}

/** The soda goes right through whatever's there, and hits it all as it gets to it. */
function soda(match: Match, p: Person, doing: Doing, since: number): void {
  doing.far = Math.min(SODA_REACH, since * SODA_SPEED);
  const { yaw, far } = doing;
  for (const b of buildings(match, doing)) {
    if (lotAlong('lizard', p, yaw, far, b.lot) === null) continue;
    doing.hit.add(b);
    match.hurt(b, SODA_HITS, p.id, yaw, levelOf(p.y));
  }
  for (const { rival, at } of rivals(match, p, doing)) {
    if (spotAlong('lizard', p, yaw, far, at) === null) continue;
    doing.hit.add(rival.id);
    match.knock(rival, p.id, Math.sin(yaw), Math.cos(yaw));
  }
  hitToys(match, p, 'lizard', yaw, far);
}

function hitToys(match: Match, p: Person, kind: Straight, yaw: number, far: number): number {
  const reaches = (at: Spot) => spotAlong(kind, p, yaw, far, at) !== null;
  if (p.y < HEIGHT && match.train.onTrack && match.train.parts().some(reaches)) match.train.derail(match, p.id);
  return match.army.smash(match, p.id, (u) => canReach(p, u) && reaches(u));
}

/** Tall ones are some of the way to toppling, and the way it blows. Stacks of three or more lose the top one, and everything else gets a knock. */
function gust(match: Match, p: Person, doing: Doing, since: number): void {
  doing.far = Math.min(GUST_REACH, since * GUST_SPEED);
  const { yaw, far } = doing;
  for (const b of buildings(match, doing)) {
    if (lotAlong('moth', p, yaw, far, b.lot) === null) continue;
    doing.hit.add(b);
    const { kind } = b.lot;
    const strength = strengthOf(kind, match.tough);
    if (isTall(kind)) match.hurt(b, Math.ceil(strength * TALL[kind].gust), p.id, yaw);
    else if (b.floors.length >= 3) match.hurt(b, strength, p.id, yaw, b.floors.length - 1);
    else match.hurt(b, GUST_HITS, p.id, yaw, levelOf(p.y));
  }
  for (const { rival, at } of rivals(match, p, doing)) {
    if (spotAlong('moth', p, yaw, far, at) === null) continue;
    doing.hit.add(rival.id);
    match.push(rival, p.id, Math.sin(yaw), Math.cos(yaw), GUST_PUSH, GUST_SLIP);
  }
  hitToys(match, p, 'moth', yaw, far);
}

/** It sticks to the first thing it gets to: a rival comes flying back, and a building loses a floor. */
function tongue(match: Match, p: Person, doing: Doing, since: number): void {
  if (doing.caught) {
    doing.far = Math.max(0, doing.far - (TONGUE_SPEED * TICK_MS) / 1000);
    return;
  }
  doing.far = Math.min(TONGUE_REACH, since * TONGUE_SPEED);
  const { yaw, far } = doing;
  const people = rivals(match, p, doing).map(({ rival, at }) => ({ rival, along: spotAlong('frog', p, yaw, far, at) }))
    .filter((one) => one.along !== null).sort((a, b) => a.along! - b.along!);
  const walls = buildings(match, doing).map((b) => ({ b, along: lotAlong('frog', p, yaw, far, b.lot) }))
    .filter((one) => one.along !== null).sort((a, b) => a.along! - b.along!);
  const [rival, wall] = [people[0], walls[0]];
  if (rival && (!wall || rival.along! <= wall.along!)) {
    doing.caught = true;
    // Just hard enough to land at the frog's feet.
    match.knock(rival.rival, p.id, -Math.sin(yaw), -Math.cos(yaw), Math.min(13, Math.max(3, (rival.along! - 1.1) * 2.8)));
  } else if (wall) {
    doing.caught = true;
    const { kind } = wall.b.lot;
    // It comes the frog's way, so look out for the tall ones.
    match.hurt(wall.b, isTall(kind) ? TONGUE_HITS : strengthOf(kind, match.tough), p.id, yaw + Math.PI, levelOf(p.y));
  } else if (hitToys(match, p, 'frog', yaw, far) > 0) {
    doing.caught = true;
  }
}

function spin(match: Match, p: Person, doing: Doing): void {
  for (const b of buildings(match, doing)) {
    if (gapTo(b.lot, p) > SPIN_REACH) continue;
    doing.hit.add(b);
    match.hurt(b, SPIN_HITS, p.id, Math.atan2(b.lot.x - p.x, b.lot.z - p.z), levelOf(p.y));
  }
  hitRivals(match, p, doing, SPIN_RIVAL_REACH);
}

/** Houses, and shops that are down to their last floor. The ball goes straight through them. */
export const isSmall = (b: Target) => b.lot.kind === 'house' || (b.lot.kind === 'shop' && b.floors.length === 1);

/** The ball has run into something. */
export function rollInto(match: Match, p: Person, b: Target): void {
  if (!p.doing || p.doing.hit.has(b)) return;
  p.doing.hit.add(b);
  match.hurt(b, isSmall(b) ? Infinity : ROLL_HITS, p.id, p.yaw, levelOf(p.y), true);
}

function throwIt(match: Match, p: Person, what: Throwable): void {
  const [nx, nz] = [Math.sin(p.yaw), Math.cos(p.yaw)];
  match.thrown.push({
    n: ++match.throws, what, by: p.id, x: p.x + nx * 0.3, y: p.y + 0.9, z: p.z + nz * 0.3, vx: nx * THROW_SPEED, vy: THROW_LIFT, vz: nz * THROW_SPEED, yaw: p.yaw,
  });
}

/** Things crabs have thrown. While Dad's looking they still land, but don't hurt anybody. */
export function flyThrown(match: Match, dt: number, looking: boolean): void {
  match.thrown = match.thrown.filter((t) => {
    // In small steps, so it doesn't jump over anything.
    for (let left = 2; left > 0; left--) {
      t.vy -= (THROW_DROP * dt) / 2;
      t.x += (t.vx * dt) / 2;
      t.y += (t.vy * dt) / 2;
      t.z += (t.vz * dt) / 2;
      const [nx, nz] = [t.vx / THROW_SPEED, t.vz / THROW_SPEED];
      const wall = match.town.find((b) => b.floors.length > 0 && gapTo(b.lot, t) < 0.25 && t.y < heightFor(b) + 0.45);
      if (wall) {
        match.hurt(wall, THROW_HITS, t.by, Math.atan2(nx, nz), Math.max(0, Math.floor(t.y / FLOOR_HEIGHT)), true);
        return false;
      }
      if (!looking) {
        const rival = match.onTop().find((p) => p.id !== t.by && !match.isDown(p) && !match.isSafe(p) && Math.hypot(p.x - t.x, p.z - t.z) < RADIUS + 0.4 && t.y > p.y - 0.2 && t.y < p.y + HEIGHT + 0.2);
        if (rival) {
          match.knock(rival, t.by, nx, nz);
          return false;
        }
        if (match.train.touches(t, 0.8) && t.y < 1.4) {
          match.train.derail(match, t.by);
          return false;
        }
      }
      if (match.army.smash(match, t.by, (u) => Math.hypot(u.x - t.x, u.z - t.z) < 0.75 && Math.abs(u.y + 0.3 - t.y) < 1.1) > 0) return false;
    }
    return t.y > 0;
  });
}

const heightFor = (b: Target) => (isTall(b.lot.kind) ? 9 : b.floors.length * FLOOR_HEIGHT);
