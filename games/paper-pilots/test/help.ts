import { aimFrom, windAt } from '../src/air.ts';
import { BALL } from '../src/folds.ts';
import { Match } from '../src/match.ts';
import type { Plane } from '../src/match.ts';
import { AREAS, officeFor } from '../src/office.ts';
import type { AreaName, Office, Order } from '../src/office.ts';
import { angleTo, clamp, STILL, stepPlane } from '../src/physics.ts';
import type { Body, Fly } from '../src/physics.ts';
import { FLOOR, TICK_MS } from '../src/tuning.ts';

export const DT = TICK_MS / 1000;

/** Repeatable random numbers. */
export function dice(seed: number): () => number {
  let n = seed;
  return () => ((n = (n * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

/** Every order the areas can come in. */
export const ORDERS: Order[] = (function all(left: number[]): number[][] {
  return left.length < 2 ? [left] : left.flatMap((n, i) => all([...left.slice(0, i), ...left.slice(i + 1)]).map((rest) => [n, ...rest]));
})(AREAS.map((_, i) => i));
/** The one most tests use. */
export const PLAIN: Order = [0, 1, 2, 3, 4];
export const HOME = officeFor(PLAIN);
/** Somewhere on an area's own plan, in an office. */
export const spotIn = (area: AreaName | 'mail', x: number, z: number, office: Office = HOME) => office.sectionOf(area).place.spot({ x, z });
export const yawIn = (area: AreaName | 'mail', yaw: number, office: Office = HOME) => office.sectionOf(area).place.yaw(yaw);
/** A match that's always in the plain office, with no surprises, and the same every time. */
export function plainMatch(ids: string[], races = 3, random: () => number = dice(1), order: Order = PLAIN): Match {
  const match = new Match(ids, races, random, { surprise: 'never' });
  (match as { orders: readonly Order[] }).orders = Array.from({ length: races }, () => order);
  match.office = officeFor(order);
  return match;
}

/** A match whose first race has just begun, with everybody the same fold if you say which. */
export function racing(ids: string[] = ['a', 'b'], { races = 3, fold }: { races?: number; fold?: number } = {}): Match {
  const match = plainMatch(ids, races);
  if (fold !== undefined) for (const id of ids) match.choose(id, fold);
  run(match, 60, () => match.phase === 'race');
  return match;
}

/** Runs until `until` says so, or `seconds` have gone. Returns how long it took. */
export function run(match: Match, seconds: number, until: () => boolean = () => false, each: () => void = () => {}): number {
  let ticks = 0;
  while (!match.finished && ticks * DT < seconds && !until()) {
    each();
    match.madeAt += TICK_MS;
    match.tick();
    ticks++;
  }
  return ticks * DT;
}

export function put(match: Match, id: string, x: number, y: number, z: number, more: Partial<Plane> = {}): Plane {
  return Object.assign(match.plane(id)!, { x, y, z, yaw: 0, pitch: 0, vy: 0, wx: 0, wy: 0, wz: 0, speed: 14, stalled: false, flung: 0, gone: 0, fly: STILL }, more);
}

/** Somebody sensible flying: toward good air, up in it, down a bit out of it, and never too slow. */
export function pilot(b: Body, easy = false, office: Office = HOME): Fly {
  const aim = aimFrom(office, b.x, b.y, b.z);
  const off = angleTo(b.yaw, Math.atan2(aim.x - b.x, aim.z - b.z));
  const want = b.speed < 10.5 ? -0.25 : b.y < 7 ? (b.speed > 12 ? 0.25 : -0.05) : b.y > 18 ? -0.3 : windAt(office, b.x, b.y, b.z).y > 3 ? 0.05 : -0.1;
  return { steer: clamp(-off * 2.5, -1, 1), nose: clamp((want - b.pitch) * 4, -1, 1), easy };
}

/**
 * Somebody small with a keyboard: changes keys about four times a second, all or nothing, and gets steering and the nose wrong
 * about one time in five.
 */
export function littleKid(random: () => number, easy: boolean, office: Office = HOME): (b: Body) => Fly {
  let [steer, nose] = [0, 0];
  return (b) => {
    if (random() < 4 * DT) {
      const right = pilot(b, false, office);
      steer = random() < 0.2 ? Math.sign(random() - 0.5) : Math.abs(right.steer) > 0.5 ? Math.sign(right.steer) : 0;
      const dice = random();
      nose = dice < 0.1 ? 1 : dice < 0.2 ? -1 : b.speed < 9 ? (easy ? 0 : -1) : b.y < 8 || b.vy < -5 ? 1 : b.y > 18 ? -1 : 0;
    }
    return { steer, nose, easy };
  };
}

/** Flies one plane until it's got this far along, or it's on the floor, or time's up. `flips` is which switches are flipped. */
export function flyTo(b: Body, along: number, seconds: number, how?: (b: Body) => Fly, flips = 0, office: Office = HOME): { seconds: number; there: boolean; crashed: boolean } {
  for (let t = 0; t < seconds; t += DT) {
    stepPlane(office, b, how ? how(b) : pilot(b, false, office), DT, flips);
    if (office.progressAt(b.x, b.y, b.z) >= along) return { seconds: t, there: true, crashed: false };
    if (b.fold !== BALL && b.y < FLOOR) return { seconds: t, there: false, crashed: true };
  }
  return { seconds, there: false, crashed: false };
}

