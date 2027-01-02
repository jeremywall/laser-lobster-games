import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  asideOf, buildArena, canSee, floorAt, groundAt, HALF, isInside, lowestOf, MAP_KINDS, rayHit, slopeAt, VALLEY_LANE, VALLEY_STEEPEST, VALLEYS,
} from '../src/arena.ts';
import type { Arena, Valley } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { arrive, beamDown, moveAlien } from '../src/invasion.ts';
import { Match } from '../src/match.ts';
import { RING_RADIUS, sproutRing } from '../src/mushrooms.ts';
import { angleTo, EYE, findWay, isGrounded, JUMP, stepWalk } from '../src/physics.ts';
import type { Body } from '../src/physics.ts';
import { emerge, moveSquatch } from '../src/sasquatch.ts';
import { isAboard, onGround, stepDrive, VEHICLES } from '../src/vehicles.ts';
import type { VehicleKind } from '../src/vehicles.ts';
import { DT, seeded, still } from './drive.ts';

const SEEDS = Array.from({ length: 24 }, (_, i) => i * 7919 + 3);
const forests = SEEDS.map((seed) => buildArena('forest', seed));
const each = (run: (a: Arena, v: Valley, what: string) => void) => {
  for (const a of forests) a.valleys.forEach((v, i) => run(a, v, `forest ${a.seed}, valley ${i}`));
};
/** Where the line down the middle of a valley is, `along` from its middle, and `aside` from there. */
function middleOf(v: Valley, along: number, aside = 0): { x: number; z: number } {
  let [low, high] = [-60, 60];
  const at = (across: number) => ({ x: v.x + v.ux * along - v.uz * across, z: v.z + v.uz * along + v.ux * across });
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    const { x, z } = at(mid);
    if (asideOf(v, x, z) < aside) low = mid;
    else high = mid;
  }
  return at(low);
}
const isIn = (v: Valley, x: number, z: number) => Math.abs(asideOf(v, x, z)) < v.wide;
/** The same Forest with nothing standing in it. */
const bare = (a: Arena): Arena => ({ ...a, boxes: [], trees: [], pads: [], loot: [], pickups: [] });

test('every Forest has 2 or 3 valleys, the size they should be, the same every time, and no other map has any', () => {
  const counts = new Set<number>();
  const shapes = new Set<string>();
  for (const a of forests) {
    counts.add(a.valleys.length);
    assert.ok(a.valleys.length >= VALLEYS.count[0] && a.valleys.length <= VALLEYS.count[1], `${a.seed}: ${a.valleys.length}`);
    const again = buildArena('forest', a.seed);
    assert.deepEqual(again.valleys, a.valleys, 'built the same from the seed');
    assert.deepEqual(again, a, 'and so is everything on it');
    shapes.add(JSON.stringify(a.valleys));
  }
  assert.deepEqual([...counts].sort(), [2, 3]);
  assert.equal(shapes.size, SEEDS.length, 'they differ from game to game');
  each((a, v, what) => {
    assert.ok(v.long * 2 >= 90 && v.long * 2 <= 150, `${what}: ${v.long * 2} long`);
    assert.ok(v.wide * 2 >= 50 && v.wide * 2 <= 70, `${what}: ${v.wide * 2} across`);
    assert.ok(v.floor * 2 >= 10, `${what}: ${v.floor * 2} of floor`);
    const bottom = groundAt(a, v.x, v.z);
    const { x, z } = middleOf(v, 0);
    assert.ok(groundAt(a, x, z) <= -4.7 && groundAt(a, x, z) >= -8, `${what}: ${groundAt(a, x, z)} (${bottom})`);
  });
  for (const kind of MAP_KINDS.filter((k) => k !== 'forest')) {
    for (const seed of SEEDS.slice(0, 4)) {
      const a = buildArena(kind, seed);
      assert.deepEqual(a.valleys, []);
      assert.equal(lowestOf(a), 0);
    }
  }
});

test('the ground is worked out with nothing but sums and square roots, which every browser does alike', () => {
  const sins = { ...Object.fromEntries(['sin', 'cos', 'tan', 'hypot', 'pow', 'exp', 'atan2'].map((k) => [k, Math[k as 'sin']])) };
  const a = forests[0]!;
  const spots = Array.from({ length: 2000 }, (_, i) => [((i * 37) % 400) - 200, ((i * 91) % 400) - 200] as const);
  const want = spots.map(([x, z]) => groundAt(a, x, z));
  try {
    for (const k of Object.keys(sins)) (Math as unknown as Record<string, unknown>)[k] = () => assert.fail(`used Math.${k}`);
    assert.deepEqual(spots.map(([x, z]) => groundAt(a, x, z)), want);
  } finally {
    Object.assign(Math, sins);
  }
  // A browser builds it from only the kind and the seed it's sent.
  const match = new Match(['a'], seeded(3));
  match.useMap('forest', 31);
  const sent = JSON.parse(JSON.stringify(match.view().map)) as { kind: 'forest'; seed: number };
  assert.deepEqual(buildArena(sent.kind, sent.seed).valleys, match.arena!.valleys);
  assert.deepEqual(buildArena(sent.kind, sent.seed).hills, match.arena!.hills);
});

test('the sides are never steeper than about 24 degrees, and smooth from rim to floor', () => {
  each((a, v, what) => {
    const reach = v.long + v.wide;
    for (let x = v.x - reach; x < v.x + reach; x += 1.7) {
      for (let z = v.z - reach; z < v.z + reach; z += 1.7) {
        if (!isIn(v, x, z)) continue;
        const steep = Math.hypot(...slopeAt(a, x, z));
        assert.ok(steep <= VALLEY_STEEPEST, `${what}: ${(Math.atan(steep) * 180) / Math.PI} degrees at ${x}, ${z}`);
        // No kink: a step further on, it's hardly any steeper.
        const [sx, sz] = slopeAt(a, x, z);
        const [nx, nz] = slopeAt(a, x + 0.2, z + 0.2);
        assert.ok(Math.hypot(nx - sx, nz - sz) < 0.06, `${what}: a kink at ${x}, ${z}`);
      }
    }
  });
  assert.ok((Math.atan(VALLEY_STEEPEST) * 180) / Math.PI < 24.01);
});

test('they keep clear of the middle and the edge of the map, of each other, and never cut into a hill', () => {
  for (const a of forests) {
    for (let x = -20; x <= 20; x += 2) for (let z = -20; z <= 20; z += 2) if (Math.hypot(x, z) <= 20) assert.ok(groundAt(a, x, z) >= 0, `${a.seed}: the clearing in the middle`);
    for (let at = -HALF; at <= HALF; at += 2) for (const e of [-HALF + 11, HALF - 11]) for (const y of [groundAt(a, at, e), groundAt(a, e, at)]) assert.equal(y, 0);
    for (let x = -HALF; x <= HALF; x += 3) for (let z = -HALF; z <= HALF; z += 3) assert.ok(a.valleys.filter((v) => isIn(v, x, z)).length <= 1, `${a.seed}: two at ${x}, ${z}`);
    assert.equal(a.hills.length, 16, `${a.seed}: as many hills as ever`);
  }
  each((a, v, what) => {
    for (const h of a.hills) assert.ok(!isIn(v, h.x, h.z), `${what}: the top of a hill is in it`);
    for (let along = -v.long * 0.95; along < v.long * 0.95; along += 3) {
      const { x, z } = middleOf(v, along);
      assert.ok(groundAt({ hills: a.hills }, x, z) < 1, `${what}: a hill on its floor`);
    }
  });
});

test('everything in them stands on the ground, with cover, a clear way along, and a loot box on each floor', () => {
  let [down, cabins] = [0, 0];
  for (const a of forests) {
    for (const b of a.boxes) {
      const under: number[] = [];
      for (let i = 0; i <= 4; i++) for (let k = 0; k <= 4; k++) under.push(groundAt(a, b.x0 + ((b.x1 - b.x0) * i) / 4, b.z0 + ((b.z1 - b.z0) * k) / 4));
      assert.ok(b.y! <= Math.min(...under) + 1e-9, `${a.seed}: a ${b.look} floats`);
      assert.ok(Math.max(...under) - b.y! <= 0.8 + 1e-9, `${a.seed}: a ${b.look} isn't on fairly level ground`);
      assert.ok(b.h > Math.max(...under) + 0.25, `${a.seed}: a ${b.look} is buried`);
      if (b.y! < -2) down++;
      if (b.y! < -2 && b.look === 'cabin') cabins++;
    }
    for (const list of [a.trees, a.pickups, a.loot, a.pads, a.vehicles]) for (const o of list) assert.equal(o.y, groundAt(a, o.x, o.z));
    assert.equal(a.loot.length, 12);
    assert.ok(a.pads.length >= 8, `${a.seed}: ${a.pads.length} pads`);
    assert.equal(a.vehicles.length, 16);
    assert.ok(a.boxes.filter((b) => b.look === 'cabin').length >= 10, `${a.seed}: still plenty of cabins`);
  }
  assert.ok(down > 300, `${down} things to hide behind down in them, ${cabins} of them cabins`);
  each((a, v, what) => {
    const floor = v.floor + 10;
    const low = (x: number, z: number) => Math.abs(asideOf(v, x, z)) < floor;
    const boxes = a.boxes.filter((b) => low((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2));
    assert.ok(boxes.length >= 5, `${what}: ${boxes.length} rocks and logs`);
    assert.ok(a.trees.filter((t) => low(t.x, t.z)).length >= 8, `${what}: some trees`);
    assert.ok(a.loot.some((l) => Math.abs(asideOf(v, l.x, l.z)) <= v.floor && l.y < -3), `${what}: a loot box on the floor`);
    for (let along = -v.long * 0.94; along < v.long * 0.94; along += 1) {
      const { x, z } = middleOf(v, along);
      const body = { x, y: groundAt(a, x, z), z };
      for (const b of a.boxes) assert.ok(x < b.x0 - 1.5 || x > b.x1 + 1.5 || z < b.z0 - 1.5 || z > b.z1 + 1.5, `${what}: a ${b.look} on the way along`);
      for (const t of a.trees) assert.ok(Math.hypot(t.x - x, t.z - z) > VALLEY_LANE - 0.3, `${what}: a tree on the way along`);
      assert.ok(isInside(a, body.x, body.z, 10));
    }
  });
});

test('from the floor you can\'t see over the rim, from the rim you look down in, and the sides stop shots', () => {
  let hidden = 0;
  each((full, v, what) => {
    const a = bare(full);
    const bottom = middleOf(v, 0);
    const eye = groundAt(a, bottom.x, bottom.z) + EYE;
    for (const side of [-1, 1]) {
      const out = middleOf(v, 0, side * (v.wide + 16));
      const rim = middleOf(v, 0, side * v.wide * 0.72);
      const beyond = groundAt(a, out.x, out.z) + EYE;
      // Unless a hill goes up right behind it, someone standing back from the rim is out of sight.
      if (beyond < EYE + 0.1) {
        hidden++;
        assert.ok(!canSee(a, bottom.x, eye, bottom.z, out.x, beyond, out.z), `${what}: seen over the rim`);
      }
      assert.ok(canSee(a, rim.x, groundAt(a, rim.x, rim.z) + EYE, rim.z, bottom.x, eye - 0.5, bottom.z), `${what}: from the rim you see the bottom`);
      // A level shot from the floor stops where it meets the side.
      const [dx, dz] = [out.x - bottom.x, out.z - bottom.z];
      const far = Math.hypot(dx, dz);
      const reach = rayHit(a, bottom.x, eye, bottom.z, dx / far, 0, dz / far, far);
      assert.ok(reach > v.floor && reach < v.wide, `${what}: ${reach}`);
      assert.ok(Math.abs(groundAt(a, bottom.x + (dx / far) * reach, bottom.z + (dz / far) * reach) - eye) < 0.05, 'right on the slope');
    }
    // A shot across, from rim to rim, goes over the top; and one from high up stops on the floor, below 0.
    const [p, q] = [middleOf(v, 0, -v.wide), middleOf(v, 0, v.wide)];
    const level = Math.max(groundAt(a, p.x, p.z), groundAt(a, q.x, q.z)) + 1.5;
    assert.ok(canSee(a, p.x, level, p.z, q.x, level, q.z), `${what}: across the top`);
    assert.ok(Math.abs(rayHit(a, bottom.x, 50, bottom.z, 0, -1, 0, 100) - (50 - eye + EYE)) < 0.01, `${what}: straight down`);
    assert.ok(Math.abs(rayHit(a, bottom.x, eye, bottom.z, 0, -1, 0, 100) - EYE) < 0.01);
  });
  assert.ok(hidden > 40, `${hidden} rims`);
});

test('a rocket fired along the floor bursts on the side of the valley, not at 0', () => {
  const match = new Match(['a', 'b'], seeded(5));
  match.useMap('forest', SEEDS[1]!);
  Object.assign(match.arena!, { boxes: [], trees: [], pads: [] });
  while (match.phase !== 'play') match.tick();
  const a = match.arena!;
  const v = a.valleys[0]!;
  const { x, z } = middleOf(v, 0);
  const [dx, dz] = [-v.uz, v.ux];
  match.rockets.push({ id: 900, owner: 'a', x, y: groundAt(a, x, z) + 1, z, vx: dx * 60, vy: 0, vz: dz * 60, until: match.now + 5 } as never);
  let boom: readonly unknown[] | undefined;
  for (let i = 0; i < 60 && !boom; i++) {
    match.tick();
    boom = match.view().booms[0];
  }
  assert.ok(boom, 'it burst');
  const [bx, by, bz] = boom as [number, number, number];
  assert.ok(by < -2 && Math.abs(groundAt(a, bx, bz) - by) < 0.3, `at ${by}, and the ground is at ${groundAt(a, bx, bz)}`);
  assert.ok(isIn(v, bx, bz));
});

test('people walk down and up anywhere with their feet on the ground, and jump and land down there', () => {
  each((full, v, what) => {
    const a = bare(full);
    for (const along of [-0.5, 0, 0.5]) {
      for (const side of [-1, 1]) {
        const from = middleOf(v, along * v.long, -side * (v.wide + 2));
        const b: Body = { ...from, y: groundAt(a, from.x, from.z), vy: 0 };
        const [dx, dz] = [-v.uz * side, v.ux * side];
        let low = 0;
        for (let i = 0; i < (v.wide * 2.6) / 9 / DT; i++) {
          stepWalk(a, b, dx, dz, DT, false);
          assert.ok(isGrounded(a, b) && Math.abs(b.y - groundAt(a, b.x, b.z)) < 1e-9, `${what}: off the ground at ${b.x}, ${b.z}`);
          low = Math.min(low, b.y);
        }
        assert.ok(low < -2.5, `${what}: went down to ${low}`);
        assert.ok(!isIn(v, b.x, b.z), `${what}: and up the other side`);
      }
    }
    const { x, z } = middleOf(v, 0);
    const b: Body = { x, y: groundAt(a, x, z), z, vy: JUMP };
    let ticks = 0;
    while (!stepWalk(a, b, 0, 0, DT, false) && ticks < 60) ticks++;
    assert.ok(ticks > 5 && ticks < 30);
    assert.equal(b.y, groundAt(a, b.x, b.z));
    // And down under a parachute.
    Object.assign(b, { y: 30, vy: 0 });
    while (!stepWalk(a, b, 0, 0, DT, true)) assert.ok(b.y > groundAt(a, b.x, b.z));
    assert.equal(b.y, groundAt(a, b.x, b.z));
  });
});

test('anyone at the bottom finds the way out between the trees, over the sides and by both ends', () => {
  each((a, v, what) => {
    const start = middleOf(v, 0);
    for (const [ux, uz] of [[v.ux, v.uz], [-v.ux, -v.uz], [-v.uz, v.ux], [v.uz, -v.ux]] as const) {
      const b: Body = { ...start, y: floorAt(a, start.x, start.z, 0), vy: 0 };
      b.y = groundAt(a, b.x, b.z);
      const heading = Math.atan2(ux, uz);
      let t = 0;
      // Held up behind something, they step round it for a moment, as a bot does.
      let [aside, asideUntil, was, checked] = [0, 0, { ...start }, 0];
      for (; t < 40 && isIn(v, b.x, b.z); t += DT) {
        if (t - checked > 1) {
          if (t > asideUntil && Math.hypot(b.x - was.x, b.z - was.z) < 3) [aside, asideUntil] = [aside > 0 ? -1.4 : 1.4, t + 1.5];
          [was, checked] = [{ x: b.x, z: b.z }, t];
        }
        const way = findWay(a, b, heading + (t < asideUntil ? aside : 0));
        if (way.hop && isGrounded(a, b)) b.vy = JUMP;
        stepWalk(a, b, Math.sin(way.heading), Math.cos(way.heading), DT, false);
      }
      assert.ok(t < 40, `${what}: still in it after 40 s, at ${b.x}, ${b.z}`);
    }
  });
});

test('every vehicle drives out from a standstill at the bottom: along to both ends, and straight up both sides', () => {
  for (const kind of Object.keys(VEHICLES) as VehicleKind[]) {
    let slowest = 0;
    each((full, v, what) => {
      // Along the floor and out of the end, with everything standing where it does.
      for (const way of [-1, 1]) {
        const start = middleOf(v, 0);
        const d = still(start.x, start.z, Math.atan2(v.ux * way, v.uz * way), groundAt(full, start.x, start.z));
        const a = { ...full, pads: [] };
        let t = 0;
        for (; t < 30; t += DT) {
          const along = (d.x - v.x) * v.ux + (d.z - v.z) * v.uz;
          if (along * way > v.long - 1) break;
          const on = middleOf(v, Math.max(-0.999 * v.long, Math.min(0.999 * v.long, along + way * 7)));
          stepDrive(a, d, kind, Math.max(-1, Math.min(1, -2.5 * angleTo(d.yaw, Math.atan2(on.x - d.x, on.z - d.z)))), 0.8, DT);
          assert.ok(d.y >= groundAt(a, d.x, d.z) - 1e-6, `${what}: the ${kind} is under the ground`);
        }
        assert.ok(t < 30, `${what}: the ${kind} never got out of the end`);
        slowest = Math.max(slowest, t);
      }
      const a = bare(full);
      for (const side of [-1, 1]) {
        const start = middleOf(v, 0);
        const d = still(start.x, start.z, Math.atan2(-v.uz * side, v.ux * side), groundAt(a, start.x, start.z));
        let t = 0;
        for (; t < 15 && isIn(v, d.x, d.z); t += DT) {
          stepDrive(a, d, kind, 0, 1, DT);
          assert.ok(onGround(a, d) || d.y > groundAt(a, d.x, d.z));
        }
        assert.ok(t < 15, `${what}: the ${kind} never got up the side`);
      }
    });
    assert.ok(slowest > 1);
  }
});

test('the sasquatch, aliens and the mushroom ring cope with them', () => {
  for (const a of forests.slice(0, 8)) {
    const v = a.valleys[0]!;
    const { x, z } = middleOf(v, 0);
    const random = seeded(a.seed);
    const zone = { x, z, r: 60, nx: x, nz: z, nr: 60 };
    // A sasquatch comes out on the ground, and runs down after someone at the bottom.
    const prey = [{ id: 'a', x, y: groundAt(a, x, z), z, alive: true, gliding: false }];
    const s = emerge(a, zone as never, prey as never, 0, random);
    assert.equal(s.y, groundAt(a, s.x, s.z));
    let caught = false;
    for (let t = 0; t < 40 && !caught; t += DT) {
      caught = !!moveSquatch(a, s, prey as never, zone as never, t, random);
      assert.ok(s.y >= groundAt(a, s.x, s.z) - 1e-9, 'never under the ground');
    }
    assert.ok(caught, `${a.seed}: the sasquatch got to them`);
    // An alien floats all the way down the beam to the floor.
    const ufo = arrive(a, zone, 0, random, { aliens: 1 });
    Object.assign(ufo, { spot: { x, z }, y: 45 });
    const alien = beamDown(ufo, 1, random);
    for (let i = 0; i < 400 && alien.mode === 0; i++) moveAlien(a, alien, [], ufo, i * DT, random);
    assert.equal(alien.mode, 1);
    assert.equal(alien.y, floorAt(a, alien.x, alien.z, alien.y));
    assert.ok(alien.y < -3);
  }
  // The ring sprouts where it's fairly level, even with a valley right in the middle of the circle.
  let level = 0;
  for (const a of forests) {
    const v = a.valleys[0]!;
    const shrooms = sproutRing(a, { x: v.x, z: v.z, r: 90, nx: v.x, nz: v.z, nr: 90 } as never, [], seeded(a.seed));
    assert.ok(shrooms.length >= 6, `${a.seed}: ${shrooms.length} mushrooms`);
    for (const m of shrooms) assert.equal(m.y, groundAt(a, m.x, m.z));
    const heights = shrooms.map((m) => m.y);
    if (Math.max(...heights) - Math.min(...heights) < 2.5) level++;
    assert.ok(Math.max(...heights) - Math.min(...heights) < RING_RADIUS * 2 * 0.25, `${a.seed}: ${Math.max(...heights) - Math.min(...heights)} from one side to the other`);
  }
  assert.ok(level >= forests.length - 2, `${level} of ${forests.length} are fairly level`);
});

test('things dropped down there fall to the floor, and bubbles lift from it and set down on it', () => {
  const match = new Match(['a', 'b'], seeded(5));
  match.useMap('forest', SEEDS[2]!);
  Object.assign(match.arena!, { boxes: [], trees: [], pads: [], loot: [], vehicles: [] });
  while (match.phase !== 'play') match.tick();
  const a = match.arena!;
  const { x, z } = middleOf(a.valleys[0]!, 0);
  const floor = groundAt(a, x, z);
  match.drops.push({ id: 901, kind: 'health', x, y: 3, z, vx: 1, vy: 0, vz: 0, until: match.now + 60 } as never);
  for (let i = 0; i < 60; i++) match.tick();
  const drop = match.drops.find((d) => d.id === 901)!;
  assert.ok(Math.abs(drop.y - groundAt(a, drop.x, drop.z)) < 1e-6 && drop.y < -3, `it's at ${drop.y}`);
  const p = match.players[0]!;
  Object.assign(p, { x, y: floor, z, vy: 0, gliding: false, dropping: false, riding: false, falling: null, caught: { by: 'b', at: match.now, from: floor, lasts: 2 } });
  let top = -Infinity;
  for (let i = 0; i < 20 * 6; i++) {
    match.tick();
    top = Math.max(top, p.y);
  }
  assert.ok(top > floor + 4, `floated up to ${top}`);
  assert.ok(Math.abs(p.y - groundAt(a, p.x, p.z)) < 1e-6 && p.y < -3, `and is back on the floor, at ${p.y}`);
  const view = match.view().players.find((o) => o.id === 'a')!;
  assert.ok(Math.abs(view.y - p.y) < 0.02, 'browsers are told the same');
});

test('bots go down, fight there and come out again, and finish whole games', () => {
  let [down, seconds, visits, outs, share, games, hits] = [0, 0, 0, 0, 0, 0, 0];
  let longest = 0;
  for (let seed = 0; seed < 20; seed++) {
    const ids = Array.from({ length: 5 }, (_, i) => `b${i}`);
    const match = new Match(ids, seeded(seed + 40));
    match.useMap('forest', seed * 101 + 9);
    const a = match.arena!;
    const bots = ids.map((id, i) => new Bot(id, seeded(seed * 50 + i)));
    const since = new Map<string, number>();
    const health = new Map<string, number>();
    const inside = (x: number, z: number) => a.valleys.some((v) => Math.abs(asideOf(v, x, z)) < v.floor + 4);
    let [cells, lows] = [0, 0];
    for (let x = -200; x <= 200; x += 5) for (let z = -200; z <= 200; z += 5) [cells, lows] = [cells + 1, lows + Number(inside(x, z))];
    share += lows / cells;
    games++;
    let ticks = 0;
    for (; match.phase !== 'done' && ticks < 20 * 700; ticks++) {
      for (const bot of bots) bot.think(match);
      match.tick();
      for (const p of match.players) {
        if (!p.alive || p.gliding || p.riding) {
          since.delete(p.id);
          continue;
        }
        assert.ok(isAboard(p) || p.y >= groundAt(a, p.x, p.z) - 0.3, `${seed}: ${p.id} is under the ground`);
        seconds += DT;
        if (inside(p.x, p.z)) {
          if (!since.has(p.id)) [visits] = [visits + 1, since.set(p.id, ticks)];
          down += DT;
          longest = Math.max(longest, (ticks - since.get(p.id)!) * DT);
          if (p.hp < (health.get(p.id) ?? 100)) hits++;
        } else if (since.delete(p.id)) outs++;
        health.set(p.id, p.hp);
      }
    }
    assert.equal(match.phase, 'done', `${seed} went on for ${ticks / 20} seconds`);
  }
  const spent = down / seconds;
  const even = share / games;
  assert.ok(visits > 60, `${visits} visits`);
  assert.ok(outs > visits * 0.5, `${outs} came out of ${visits}`);
  assert.ok(hits > 10, `hurt ${hits} times down there`);
  // The loot box draws them in, as it would anywhere: on the same Forests made flat, they're there just as much. But they don't stay.
  assert.ok(spent > even * 0.5 && spent < even * 3, `${spent} of the time down there, which is ${even} of the map`);
  assert.ok(longest < 60, `someone stayed ${longest} s`);
});
