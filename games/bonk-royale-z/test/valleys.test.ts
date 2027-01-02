import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildArena, canSee, dugAt, floorAt, groundAt, HALF, isFree, MAP_KINDS, nearestFree, rayHit, seeded, slopeAt, steepAt } from '../src/arena.ts';
import type { Arena, Hill } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { BUMP, Bumps } from '../src/bumps.ts';
import { shoulderOffset } from '../src/camera.ts';
import { dropChicken, moveChicken } from '../src/chickens.ts';
import { beamDown, moveAlien, UFO_HEIGHT } from '../src/invasion.ts';
import type { Ufo } from '../src/invasion.ts';
import { GAME_SECONDS, Match } from '../src/match.ts';
import { RING_STEEP, sproutRing } from '../src/mushrooms.ts';
import { EYE, findWay, HEIGHT, isGrounded, stepWalk } from '../src/physics.ts';
import type { Body } from '../src/physics.ts';
import { LEVELS } from '../src/quality.ts';
import { emerge, moveSquatch } from '../src/sasquatch.ts';
import { breakOut, moveAnimal } from '../src/zoo.ts';
import type { ValleyShape } from '../src/valleys.ts';
import { onGround, stepDrive, VEHICLES } from '../src/vehicles.ts';
import type { Drive, VehicleKind } from '../src/vehicles.ts';
import { createWorld, disposeAll } from '../src/world.ts';

// The older surfaces are painted on canvases, which there are none of here. Nothing looks at what's on them.
const nothing: unknown = new Proxy(() => {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : nothing), apply: () => nothing, set: () => true });
const pen = new Proxy({}, {
  get: (_, key) => (key === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : nothing),
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };

const forests = Array.from({ length: 24 }, (_, i) => buildArena('forest', i * 7919 + 5));
type Valley = Hill & { valley: ValleyShape };
const valleysOf = (a: Arena) => a.hills.filter((h): h is Valley => !!h.valley);
const nameOf = (a: Arena) => `forest ${a.seed}`;
const DEGREES = 180 / Math.PI;
/** The marks along a valley where its floor is level, more or less, and not climbing out. */
const floorOf = ({ valley, h }: Valley) => valley.path.filter((m) => m.y < h * 0.8);
/** The same ground, with nothing on it. */
const bareOf = (a: Arena): Arena => ({ ...a, boxes: [], trees: [], pads: [] });

test('every Forest has 2 or 3 valleys, a main one and smaller ones, and no other map has any but Neon, which has a canyon', () => {
  const counts = new Set<number>();
  for (const a of forests) {
    const all = valleysOf(a);
    counts.add(all.length);
    assert.ok(all.length === 2 || all.length === 3, `${nameOf(a)}: ${all.length}`);
    for (const [i, v] of all.entries()) {
      const name = `${nameOf(a)}, valley ${i}`;
      const { path } = v.valley;
      let long = 0;
      for (let k = 1; k < path.length; k++) long += Math.hypot(path[k]!.x - path[k - 1]!.x, path[k]!.z - path[k - 1]!.z);
      const [deep, length] = i === 0 ? [[11, 14], [120, 180]] as const : [[7, 10], [90, 140]] as const;
      assert.ok(-v.h >= deep[0] && -v.h <= deep[1], `${name} is ${-v.h} deep`);
      assert.ok(long >= length[0] - 5 && long <= length[1] + 5, `${name} is ${long} long`);
      // It winds: it's a good bit off the straight line between its ends somewhere.
      const [from, to] = [path[0]!, path.at(-1)!];
      const far = Math.hypot(to.x - from.x, to.z - from.z);
      const off = Math.max(...path.map((m) => Math.abs((m.x - from.x) * (to.z - from.z) - (m.z - from.z) * (to.x - from.x)) / far));
      assert.ok(off > 4, `${name} is only ${off} off straight`);
      // How far it is across, at each mark along its floor.
      const across = floorOf(v).slice(1, -1).map((m) => {
        const k = path.indexOf(m);
        const [dx, dz] = [path[k + 1]!.x - path[k - 1]!.x, path[k + 1]!.z - path[k - 1]!.z];
        const size = Math.hypot(dx, dz);
        return [1, -1].map((side) => {
          let out = 0;
          while (out < 80 && dugAt(a, m.x + (dz / size) * side * out, m.z - (dx / size) * side * out) > 1) out += 0.5;
          return out;
        }) as [number, number];
      });
      const usual = across.map(([left, right]) => left + right).sort((x, y) => x - y)[across.length >> 1]!;
      assert.ok(usual >= 58 && usual <= 92, `${name} is ${usual} across`);
      // Its rims are uneven.
      const uneven = [0, 1].map((side) => Math.max(...across.map((w) => w[side]!)) - Math.min(...across.map((w) => w[side]!)));
      assert.ok(Math.min(...uneven) >= 2 && Math.max(...uneven) >= 4, `${name}: ${uneven.join(' and ')}`);
      for (const m of floorOf(v)) assert.ok(m.wide * 2 > 10, `${name}: a floor ${m.wide * 2} wide`);
    }
    assert.ok(a.deepest < 0 && all.every((v) => v.h > a.deepest));
  }
  assert.deepEqual([...counts].sort(), [2, 3], 'some have 2 and some 3');
  for (const kind of MAP_KINDS) if (kind !== 'forest' && kind !== 'neon') for (const seed of [5, 77, 1234]) {
    const a = buildArena(kind, seed);
    assert.ok(a.deepest === 0 && a.hills.every((h) => !h.valley && h.h > 0), kind);
  }
  assert.notDeepEqual(valleysOf(forests[0]!)[0]!.valley.path, valleysOf(forests[1]!)[0]!.valley.path, 'they differ from game to game');
});

test('none is steeper than a big hill, and each has steep parts, level parts and shelves', () => {
  for (const a of forests) {
    let [steepest, lowest] = [0, 0];
    for (let x = -HALF + 1; x < HALF; x += 1.5) for (let z = -HALF + 1; z < HALF; z += 1.5) {
      lowest = Math.min(lowest, groundAt(a, x, z));
      if (dugAt(a, x, z) > 0.02) steepest = Math.max(steepest, Math.hypot(...slopeAt(a, x, z, 0.5)));
    }
    assert.ok(Math.atan(steepest) * DEGREES < 34.5, `${nameOf(a)}: ${(Math.atan(steepest) * DEGREES).toFixed(1)} degrees`);
    assert.ok(Math.atan(steepest) * DEGREES > 28, `${nameOf(a)}: steep enough to stand out`);
    assert.ok(lowest >= a.deepest && lowest < -11, `${nameOf(a)}: ${lowest} deep`);
    // Partway up the main one's sides there's somewhere level to stand.
    const v = valleysOf(a)[0]!;
    let level = 0;
    for (let x = v.x - v.r; x < v.x + v.r; x++) for (let z = v.z - v.r; z < v.z + v.r; z++) {
      const y = groundAt(a, x, z);
      if (dugAt(a, x, z) > 2 && y > v.h * 0.72 && y < v.h * 0.3 && steepAt(a, x, z) < 0.2) level++;
    }
    assert.ok(level > 40, `${nameOf(a)}: ${level} of its shelves`);
  }
});

test('both ends are an easy way out, and so is a gully up each side', () => {
  for (const a of forests) for (const v of valleysOf(a)) {
    const { path } = v.valley;
    for (let k = 1; k < path.length; k++) {
      const [from, to] = [path[k - 1]!, path[k]!];
      const rise = Math.abs(groundAt(a, to.x, to.z) - groundAt(a, from.x, from.z)) / Math.hypot(to.x - from.x, to.z - from.z);
      assert.ok(Math.atan(rise) * DEGREES < 23, `${nameOf(a)}: ${Math.atan(rise) * DEGREES} degrees along its middle`);
    }
    // Everywhere you can get to from its floor without climbing more than about 22 degrees.
    const size = v.r * 2 + 1;
    const been = new Set<number>();
    const next = [path[path.length >> 1]!].map((m) => (Math.round(m.z) - v.z + v.r) * size + Math.round(m.x) - v.x + v.r);
    const outs: [number, number][] = [];
    for (let at = next.pop(); at !== undefined; at = next.pop()) {
      if (been.has(at)) continue;
      been.add(at);
      const [x, z] = [(at % size) - v.r + v.x, Math.floor(at / size) - v.r + v.z];
      if (dugAt(a, x, z) < 0.3) {
        outs.push([x, z]);
        continue;
      }
      for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [2, -2], [-2, 2], [-2, -2]] as const) {
        if (Math.abs(groundAt(a, x + dx, z + dz) - groundAt(a, x, z)) / Math.hypot(dx, dz) < 0.4 && Math.abs(x + dx - v.x) < v.r && Math.abs(z + dz - v.z) < v.r) next.push((z + dz - v.z + v.r) * size + x + dx - v.x + v.r);
      }
    }
    const [from, to] = [path[0]!, path.at(-1)!];
    const long = Math.hypot(to.x - from.x, to.z - from.z);
    const on = (x: number, z: number) => [((x - from.x) * (to.x - from.x) + (z - from.z) * (to.z - from.z)) / long, ((x - from.x) * (to.z - from.z) - (z - from.z) * (to.x - from.x)) / long] as const;
    const spots = outs.map(([x, z]) => on(x, z));
    assert.ok(spots.some(([along]) => along < 8) && spots.some(([along]) => along > long - 8), `${nameOf(a)}: out at both ends`);
    for (const side of [1, -1]) assert.ok(spots.some(([along, out]) => along > 12 && along < long - 12 && out * side > 20), `${nameOf(a)}: out at the side`);
  }
});

test('they keep clear of the clearing, the edge and the big hills', () => {
  for (const a of forests) {
    for (let x = -HALF; x <= HALF; x += 2) for (let z = -HALF; z <= HALF; z += 2) {
      const dug = dugAt(a, x, z);
      if (dug === 0) continue;
      assert.ok(Math.abs(x) < HALF - 11 && Math.abs(z) < HALF - 11, `${nameOf(a)}: dug at the edge`);
      assert.ok(Math.hypot(x, z) > 18, `${nameOf(a)}: dug in the clearing`);
      if (dug < 0.1) continue;
      const big = a.hills.filter((h) => h.big).reduce((y, h) => y + groundAt({ hills: [h] }, x, z), 0);
      assert.ok(big < 1, `${nameOf(a)}: cuts into a big hill where it's ${big} high`);
    }
  }
});

test('the server and a browser whose sums come out a hair different still agree on every valley exactly', () => {
  const [sin, cos] = [Math.sin, Math.cos];
  try {
    for (const by of [Number.EPSILON, -Number.EPSILON]) {
      Math.sin = (n) => sin(n) * (1 + by);
      Math.cos = (n) => cos(n) * (1 - by);
      for (const a of forests.slice(0, 20)) assert.deepEqual(buildArena('forest', a.seed).hills, a.hills, nameOf(a));
    }
  } finally {
    [Math.sin, Math.cos] = [sin, cos];
  }
});

test('everything in them stands on the ground, with cover and something worth having on each floor', () => {
  for (const a of forests) {
    for (const b of a.boxes) {
      if (dugAt(a, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2) === 0) continue;
      const under = [b.x0, (b.x0 + b.x1) / 2, b.x1].flatMap((x) => [b.z0, (b.z0 + b.z1) / 2, b.z1].map((z) => groundAt(a, x, z)));
      assert.ok((b.foot ?? b.y!) - Math.min(...under) < 0.6, `${nameOf(a)}: a ${b.look} floats`);
      assert.ok(b.h - Math.max(...under) > 0.2, `${nameOf(a)}: a ${b.look} is buried`);
      if (b.look === 'cabin') assert.ok(Math.max(...under) - Math.min(...under) < 1, 'on fairly level ground');
    }
    for (const t of [...a.trees, ...a.pickups, ...a.loot, ...a.pads, ...a.vehicles]) assert.equal(t.y, groundAt(a, t.x, t.z));
    for (const v of valleysOf(a)) {
      const floor = floorOf(v);
      const down = <T extends { x: number; z: number }>(list: readonly T[]) => list.filter((t) => floor.some((m) => Math.hypot(t.x - m.x, t.z - m.z) < m.wide + 6));
      const middles = a.boxes.map((b) => ({ look: b.look, x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 }));
      assert.ok(down(a.trees).length >= 4, `${nameOf(a)}: ${down(a.trees).length} trees`);
      assert.ok(down(middles.filter((b) => b.look === 'rock')).length >= 2, `${nameOf(a)}: rocks`);
      assert.ok(down(middles.filter((b) => b.look === 'log')).length >= 1, `${nameOf(a)}: logs`);
      const kinds = down(a.pickups).map((p) => p.kind);
      assert.ok(kinds.some((k) => k === 'sniper' || k === 'rpg' || k === 'shotgun') && kinds.some((k) => k === 'armor' || k === 'shield'), `${nameOf(a)}: ${kinds.join(', ')}`);
    }
  }
});

/** Walks someone toward a spot like a bot does, round whatever's in the way. True if they get within `near` of it in time. */
function walksTo(a: Arena, from: { x: number; z: number }, to: { x: number; z: number }, near: number, seconds: number): boolean {
  const b: Body = { x: from.x, z: from.z, y: groundAt(a, from.x, from.z), vy: 0 };
  let was = { x: b.x, z: b.z };
  for (let i = 0; i < seconds * 20; i++) {
    if (Math.hypot(b.x - to.x, b.z - to.z) < near) return true;
    const way = findWay(a, b, Math.atan2(to.x - b.x, to.z - b.z));
    // Not getting anywhere, going round a log: straight at it, and over.
    if (i % 20 === 19) {
      if (Math.hypot(b.x - was.x, b.z - was.z) < 2) Object.assign(way, { heading: Math.atan2(to.x - b.x, to.z - b.z), hop: true });
      was = { x: b.x, z: b.z };
    }
    if (b.vy > 0) way.heading = Math.atan2(to.x - b.x, to.z - b.z);
    if (way.hop && isGrounded(a, b)) b.vy = 8.8;
    stepWalk(a, b, Math.sin(way.heading), Math.cos(way.heading), 0.05, false);
    assert.ok(b.y >= groundAt(a, b.x, b.z) - 1e-9, 'never under the ground');
  }
  return false;
}

test('people walk out from anywhere at the bottom, by both ends and up the sides, with their feet on the ground', () => {
  const random = seeded(3);
  for (const a of forests) for (const v of valleysOf(a)) {
    const { path } = v.valley;
    for (let i = 0; i < 6; i++) {
      const m = floorOf(v)[Math.floor(random() * floorOf(v).length)]!;
      const from = nearestFree(a, m.x + (random() - 0.5) * m.wide, m.z + (random() - 0.5) * m.wide, 0.6);
      // Along the middle to one end, a few marks at a time.
      for (const way of [1, -1]) {
        let at: { x: number; z: number } = from;
        for (let k = path.indexOf(m) + way * 3; ; k += way * 3) {
          const to = path[Math.max(0, Math.min(path.length - 1, k))]!;
          assert.ok([2.5, 5, 7].some((near) => walksTo(a, at, to, near, 12)), `${nameOf(a)}: stuck going from ${at.x}, ${at.z} to ${to.x}, ${to.z}`);
          at = nearestFree(a, to.x, to.z, 0.6);
          if (to === path[0] || to === path.at(-1)) break;
        }
      }
      // And straight up the side, whichever way that is.
      const ways = Array.from({ length: 8 }, (_, k) => (k / 4) * Math.PI).filter((angle) => walksTo(a, from, { x: m.x + Math.sin(angle) * 70, z: m.z + Math.cos(angle) * 70 }, 8, 20));
      assert.ok(ways.length >= 4, `${nameOf(a)}: ${ways.length} of 8 ways out`);
    }
  }
  // On bare ground they never leave it, down one side and up the other.
  const a = bareOf(forests[0]!);
  const m = floorOf(valleysOf(a)[0]!)[4]!;
  for (let angle = 0; angle < 6; angle += 0.5) {
    const b: Body = { x: m.x - Math.sin(angle) * 55, z: m.z - Math.cos(angle) * 55, y: 0, vy: 0 };
    b.y = groundAt(a, b.x, b.z);
    for (let i = 0; i < 20 * 11; i++) {
      stepWalk(a, b, Math.sin(angle), Math.cos(angle), 0.05, false);
      assert.ok(isGrounded(a, b) && Math.abs(b.y - groundAt(a, b.x, b.z)) < 1e-9);
    }
  }
});

test('every vehicle drives out from the bottom: by both ends, and up the side', () => {
  for (const a of forests.slice(0, 20)) {
    const bare = bareOf(a);
    for (const v of valleysOf(a)) for (const kind of Object.keys(VEHICLES) as VehicleKind[]) {
      const { path } = v.valley;
      const middle = path.length >> 1;
      for (const way of ['first', 'last', 'left', 'right'] as const) {
        const m = path[middle]!;
        const [dx, dz] = [path[middle + 1]!.x - m.x, path[middle + 1]!.z - m.z];
        const turn = { first: Math.PI, last: 0, left: Math.PI / 2, right: -Math.PI / 2 }[way];
        const d: Drive = { x: m.x, y: groundAt(a, m.x, m.z), z: m.z, yaw: Math.atan2(dx, dz) + turn, vx: 0, vy: 0, vz: 0 };
        const heading = d.yaw;
        let out = false;
        for (let i = 0; i < 20 * 45 && !out; i++) {
          // Along its middle, or straight up the side.
          let want = heading;
          if (way === 'first' || way === 'last') {
            const near = path.reduce((best, o, k) => (Math.hypot(o.x - d.x, o.z - d.z) < Math.hypot(path[best]!.x - d.x, path[best]!.z - d.z) ? k : best), 0);
            // And straight on past the end.
            const k = near + (way === 'last' ? 3 : -3);
            const [end, before] = way === 'last' ? [path.at(-1)!, path.at(-4)!] : [path[0]!, path[3]!];
            const to = path[k] ?? { x: end.x + (end.x - before.x) * 2, z: end.z + (end.z - before.z) * 2 };
            want = Math.atan2(to.x - d.x, to.z - d.z);
          }
          const off = d.yaw - want;
          stepDrive(bare, d, kind, Math.max(-1, Math.min(1, Math.atan2(Math.sin(off), Math.cos(off)) * 2)), 1, 0.05);
          assert.ok(d.y > groundAt(a, d.x, d.z) - 0.01, `the ${kind} goes under the ground`);
          out = dugAt(a, d.x, d.z) < 0.3 && onGround(bare, d);
        }
        assert.ok(out, `${nameOf(a)}: a ${kind} got out by the ${way}`);
      }
    }
  }
});

test('a valley\'s sides stop shots, right where they are, and flat ground stops them as ever', () => {
  const random = seeded(8);
  let [stopped, sides] = [0, 0];
  for (const a of forests) {
    const bare = bareOf(a);
    for (const v of valleysOf(a)) for (let i = 0; i < 70; i++) {
      const m = v.valley.path[Math.floor(random() * v.valley.path.length)]!;
      const [x, z] = [m.x + (random() - 0.5) * 80, m.z + (random() - 0.5) * 80];
      const y = groundAt(a, x, z) + 0.3 + random() * 8;
      const [yaw, pitch] = [random() * Math.PI * 2, (random() - 0.6) * 0.9];
      const [dx, dy, dz] = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
      const reach = rayHit(bare, x, y, z, dx, dy, dz, 90);
      const over = (t: number) => y + dy * t - groundAt(a, x + dx * t, z + dz * t);
      for (let t = 0; t < reach; t += 0.06) assert.ok(over(t) > -0.12, `${nameOf(a)}: ${(-over(t)).toFixed(2)} under the ground`);
      if (reach === 90) continue;
      stopped++;
      if (y + dy * reach < -0.5) sides++;
      assert.ok(Math.abs(over(reach)) < 0.05, `${nameOf(a)}: stopped ${over(reach).toFixed(2)} off the ground`);
    }
    // Level shots from the bottom never leave it.
    for (const v of valleysOf(a)) for (const m of floorOf(v)) {
      for (let angle = 0; angle < 6; angle += 1) assert.ok(rayHit(bare, m.x, groundAt(a, m.x, m.z) + EYE, m.z, Math.sin(angle), 0, Math.cos(angle), 300) < 200);
    }
    assert.ok(Math.abs(rayHit(bare, HALF - 5, 2, HALF - 5, 0, -1, 0, 50) - 2) < 1e-9);
  }
  assert.ok(stopped > 1000 && sides > 300, `${stopped}, ${sides} of them below the flat ground`);
});

test('from the bottom you can\'t see over the rim, and from the rim you look down in', () => {
  let [hidden, tried, looks, rims] = [0, 0, 0, 0];
  for (const a of forests) {
    const bare = bareOf(a);
    for (const v of valleysOf(a)) {
      const floor = floorOf(v);
      for (const m of floor.slice(1, -1)) {
        const k = v.valley.path.indexOf(m);
        const [p, n] = [v.valley.path[k - 1]!, v.valley.path[k + 1]!];
        const size = Math.hypot(n.x - p.x, n.z - p.z);
        for (const side of [1, -1]) {
          const at = (out: number) => [m.x + ((n.z - p.z) / size) * side * out, m.z - ((n.x - p.x) / size) * side * out] as const;
          let rim = 0;
          while (rim < 90 && dugAt(a, ...at(rim)) > 1) rim += 0.5;
          // Someone well back from the rim, on ground no higher than it, can't be seen from the floor.
          const back = at(rim + 25);
          if (Math.abs(back[0]) > HALF - 2 || Math.abs(back[1]) > HALF - 2 || groundAt(a, ...back) > 0.5 || dugAt(a, ...back) > 0) continue;
          tried++;
          const eye = groundAt(a, m.x, m.z) + EYE;
          if (!canSee(bare, m.x, eye, m.z, back[0], groundAt(a, ...back) + HEIGHT, back[1])) hidden++;
          rims++;
          const edge = at(rim - 2);
          if (canSee(bare, edge[0], groundAt(a, ...edge) + EYE, edge[1], m.x, groundAt(a, m.x, m.z) + HEIGHT, m.z)) looks++;
        }
      }
    }
  }
  assert.ok(tried > 200 && hidden / tried > 0.97, `${hidden} of ${tried} hidden`);
  assert.ok(looks / rims > 0.85, `${looks} of ${rims} look in`);
});

test('whatever falls into one lands on its floor, or on what\'s standing there, and never on thin air', () => {
  const random = seeded(5);
  for (const a of forests.slice(0, 20)) for (const v of valleysOf(a)) {
    for (let i = 0; i < 40; i++) {
      const m = floorOf(v)[Math.floor(random() * floorOf(v).length)]!;
      const [x, z] = [m.x + (random() - 0.5) * 30, m.z + (random() - 0.5) * 30];
      const b: Body = { x, z, y: 20, vy: 0 };
      for (let k = 0; k < 20 * 8 && !(k > 2 && isGrounded(a, b)); k++) stepWalk(a, b, 0, 0, 0.05, i % 2 === 0);
      const on = b.y - groundAt(a, b.x, b.z);
      if (on < 0.05) continue;
      // Up on something: a crate, a log, a rock or a cabin is really there.
      assert.ok(a.boxes.some((s) => b.x > (s.lean ?? s.roof ?? s).x0 && b.x < (s.lean ?? s.roof ?? s).x1 && b.z > (s.lean ?? s.roof ?? s).z0 && b.z < (s.lean ?? s.roof ?? s).z1), `${nameOf(a)}: ${on} up at ${b.x}, ${b.z}`);
      assert.ok(on < 8, `${nameOf(a)}: ${on} up`);
    }
    // Right beside something that leans, where its corners reach out past it, there's only the ground.
    for (const s of a.boxes) if (s.lean && s.h < -2) for (const [x, z] of [[s.lean.x0, s.lean.z0], [s.lean.x1, s.lean.z1], [s.lean.x0, s.lean.z1], [s.lean.x1, s.lean.z0]] as const) {
      assert.ok(floorAt(a, x, z, 0) < s.lean.top + 1e-9);
    }
  }
});

test('the camera behind you is never in a valley\'s side', () => {
  const random = seeded(4);
  for (const a of forests.slice(0, 20)) {
    const bare = bareOf(a);
    for (const v of valleysOf(a)) for (let i = 0; i < 60; i++) {
      const m = v.valley.path[Math.floor(random() * v.valley.path.length)]!;
      const [x, z] = [m.x + (random() - 0.5) * 70, m.z + (random() - 0.5) * 70];
      const y = groundAt(a, x, z) + EYE;
      const [ox, oy, oz] = shoulderOffset(random() * Math.PI * 2, (random() - 0.5) * 2);
      const long = Math.hypot(ox, oy, oz);
      const room = rayHit(bare, x, y, z, ox / long, oy / long, oz / long, long + 0.3);
      const back = Math.max(0.2, Math.min(long, room - 0.3)) / long;
      assert.ok(y + oy * back > groundAt(a, x + ox * back, z + oz * back) + 0.05, nameOf(a));
    }
  }
});

test('the sasquatch, zoo animals, chickens, aliens and the mushroom ring all work at the bottom', () => {
  const random = seeded(9);
  for (const a of forests.slice(0, 20)) {
    const v = valleysOf(a)[0]!;
    const m = floorOf(v)[floorOf(v).length >> 1]!;
    const zone = { x: m.x, z: m.z, r: 24, nx: m.x, nz: m.z, nr: 24 };
    const on = (what: string, { x, y, z }: { x: number; y: number; z: number }, slack = 1e-6) => assert.ok(y >= groundAt(a, x, z) - slack && y <= floorAt(a, x, z, 99) + slack, `${nameOf(a)}: ${what} is at ${y}, on ground at ${groundAt(a, x, z)}`);
    const squatch = emerge(a, zone, [], 0, random);
    on('the sasquatch', squatch);
    for (let i = 0; i < 200; i++) moveSquatch(a, squatch, [], zone, i * 0.05, random);
    on('the sasquatch', squatch, 3);
    for (const animal of breakOut(a, zone, [], 0, random)) {
      on(`the ${animal.kind}`, animal);
      for (let i = 0; i < 200; i++) moveAnimal(a, animal, [], zone, i * 0.05, 0, random);
      on(`the ${animal.kind}`, animal, 4);
    }
    const hen = dropChicken(a, zone, [], 1, 0, 0, random);
    for (let i = 0; i < 20 * 30; i++) moveChicken(a, hen, [], i * 0.05, random);
    assert.notEqual(hen.mode, 0, 'it came down');
    on('a chicken', hen, 1);
    const spot = nearestFree(a, m.x, m.z, 5);
    const alien = beamDown({ id: 0, y: UFO_HEIGHT, spot } as Ufo, 1, random);
    for (let i = 0; i < 20 * 6; i++) moveAlien(a, alien, [], null, i * 0.05, random);
    assert.equal(alien.mode, 1, 'it got down');
    on('an alien', alien, 1e-6);
    for (const shroom of sproutRing(a, zone, [], random)) {
      assert.equal(shroom.y, groundAt(a, shroom.x, shroom.z));
      assert.ok(isFree(a, shroom.x, shroom.z, 1));
    }
    // With the whole map to pick from, it's somewhere fairly level.
    const ring = sproutRing(a, { x: 0, z: 0, r: 190, nx: 0, nz: 0, nr: 190 }, [], random);
    assert.ok(ring.length > 6 && ring.filter((s) => steepAt(a, s.x, s.z) < RING_STEEP).length >= ring.length * 0.8, nameOf(a));
  }
});

test('nothing is drawn over a valley, its rough ground stays near the real one, and it ends at the rim', () => {
  const a = forests[0]!;
  const bumps = new Bumps(a);
  const world = createWorld(a, LEVELS.low);
  world.group.updateMatrixWorld(true);
  const flat: THREE.Object3D[] = [];
  // The ground, and whatever's as big as it is.
  world.group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh) return;
    o.geometry.computeBoundingBox();
    const box = o.geometry.boundingBox!;
    if (box.max.x - box.min.x > 200 && box.max.y < 30) flat.push(o);
  });
  assert.ok(flat.length >= 2);
  let rough = 0;
  for (const v of valleysOf(a)) for (const m of v.valley.path) for (const [dx, dz] of [[0, 0], [7, 3], [-9, 12], [18, -10]] as const) {
    const [x, z] = [m.x + dx, m.z + dz];
    const hit = new THREE.Raycaster(new THREE.Vector3(x, 60, z), new THREE.Vector3(0, -1, 0)).intersectObjects(flat, false)[0]!;
    assert.ok(Math.abs(60 - hit.distance - groundAt(a, x, z)) < 0.2, `drawn at ${60 - hit.distance}, and it's at ${groundAt(a, x, z)}`);
    assert.ok(Math.abs(bumps.at(x, z)) <= BUMP);
    if (bumps.most(x, z) > 0.1) rough++;
  }
  assert.ok(rough > 60, `${rough} rough spots`);
  // Right up to the map's edge there's ground, and past it.
  for (const at of [HALF - 2, HALF - 0.5, HALF + 40]) for (const [x, z] of [[at, 10.3], [-at, 10.3], [10.3, at], [10.3, -at]] as const) {
    assert.ok(new THREE.Raycaster(new THREE.Vector3(x, 60, z), new THREE.Vector3(0, -1, 0)).intersectObjects(flat, false)[0], `a hole at ${x}, ${z}`);
  }
  disposeAll(world.group);
});

test('bots finish whole games with everything happening, and go down into valleys and come out again', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  let [ins, outs, inside, all] = [0, 0, 0, 0];
  for (const [n, a] of [forests[0]!, forests[6]!, forests[17]!].entries()) {
    const random = seeded(n + 21);
    const match = new Match(ids, random);
    match.useMap('forest', a.seed);
    for (const [i, at] of (['mushroomAt', 'ufoAt', 'squatchAt', 'chickenAt', 'lowGravityAt', 'nightAt', 'pigeonAt'] as const).entries()) match[at] = 25 + i * 12;
    const bots = ids.map((id) => new Bot(id, random));
    const was = new Map<string, boolean>();
    for (let i = 0; i < 20 * (GAME_SECONDS + 30) && !match.finished; i++) {
      for (const bot of bots) bot.think(match);
      match.tick();
      if (match.phase !== 'play') continue;
      for (const p of match.players) {
        if (!p.alive) continue;
        assert.ok(Number.isFinite(p.y) && p.y >= groundAt(match.arena!, p.x, p.z) - 0.1, `${p.id} is ${groundAt(match.arena!, p.x, p.z) - p.y} under the ground`);
        if (p.gliding || p.riding) continue;
        const down = dugAt(match.arena!, p.x, p.z) > 4;
        all++;
        if (down) inside++;
        if (was.has(p.id) && was.get(p.id) !== down) down ? ins++ : outs++;
        was.set(p.id, down);
      }
    }
    assert.ok(match.finished, nameOf(a));
  }
  assert.ok(ins >= 5 && outs >= 3, `${ins} in, ${outs} out`);
  // Valleys are about a seventh of the map.
  assert.ok(inside / all < 0.45, `${((100 * inside) / all).toFixed(0)}% of the time down there`);
});
