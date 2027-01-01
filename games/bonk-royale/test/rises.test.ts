import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildArena, canSee, DISGUISES_ON, floorAt, groundAt, HALF, leanAt, padAt, pushOut, rayHit, RISE_STEEPEST, RISES, slopeAt, tipAt,
} from '../src/arena.ts';
import type { Arena, Box, MapKind } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { propFor } from '../src/disguise.ts';
import { layDashes, layLand, PAINT_ABOVE, sheetAt } from '../src/land.ts';
import { Match } from '../src/match.ts';
import { isGrounded, stepWalk } from '../src/physics.ts';
import { arrive, leave, PIGEON_ROOFS } from '../src/pigeon.ts';
import { VEHICLES } from '../src/vehicles.ts';
import type { VehicleKind } from '../src/vehicles.ts';
import { drive, seeded, still } from './drive.ts';

/** The gentle rises of the City and the Suburbs, and everything that stands on them. */

const GENTLE = ['city', 'suburbs'] as const;
const SEEDS = [1, 7, 77, 1234, 5150, 90210];
const maps = () => GENTLE.flatMap((kind) => SEEDS.map((seed) => ({ kind, seed, a: buildArena(kind, seed), what: `${kind} ${seed}` })));
/** The corners of a rectangle, and points along its edges and across its middle. */
const under = (b: Pick<Box, 'x0' | 'x1' | 'z0' | 'z1'>, parts = 12) => Array.from({ length: (parts + 1) ** 2 }, (_, n) => [
  b.x0 + ((b.x1 - b.x0) * (n % (parts + 1))) / parts, b.z0 + ((b.z1 - b.z0) * Math.floor(n / (parts + 1))) / parts,
] as const);

/** How far anything's foot may be off the ground, and how far its sides may be in it. */
const GAP = 0.02;
const BURIED = 0.13;

test('the ground rises gently, by at least 2, with a street that climbs, on every seed of the City and the Suburbs', () => {
  for (const kind of GENTLE) {
    for (let seed = 1; seed <= 40; seed++) {
      const a = buildArena(kind, seed * 131);
      const what = `${kind} ${seed * 131}`;
      assert.deepEqual(buildArena(kind, seed * 131).hills, a.hills, 'built the same from the seed');
      assert.ok(a.hills.length >= 3, `${what}: ${a.hills.length} rises`);
      const spec = RISES[kind]!;
      for (const { r, h } of a.hills) assert.ok(r >= spec.radius[0] && r <= spec.radius[1] && h >= spec.height[0] && h <= spec.height[1], `${what}: ${r} by ${h}`);
      let [low, high, steep] = [Infinity, 0, 0];
      for (let x = -HALF; x <= HALF; x += 3) {
        for (let z = -HALF; z <= HALF; z += 3) {
          const y = groundAt(a, x, z);
          [low, high, steep] = [Math.min(low, y), Math.max(high, y), Math.max(steep, Math.hypot(...slopeAt(a, x, z)))];
        }
      }
      assert.ok(steep <= RISE_STEEPEST, `${what}: ${steep.toFixed(4)} steep`);
      assert.ok(high - low >= 2, `${what}: only ${(high - low).toFixed(2)} from lowest to highest`);
      assert.ok(high < a.peak, `${what}: nothing higher than the peak`);
      const climbs = a.strips.filter((s) => s.look === 'road').map((s) => {
        const long = s.x1 - s.x0 > s.z1 - s.z0;
        const ys = Array.from({ length: 141 }, (_, i) => (long ? groundAt(a, -HALF + i * 3, (s.z0 + s.z1) / 2) : groundAt(a, (s.x0 + s.x1) / 2, -HALF + i * 3)));
        return Math.max(...ys) - Math.min(...ys);
      });
      assert.ok(Math.max(...climbs) >= 2, `${what}: the hilliest street only climbs ${Math.max(...climbs).toFixed(2)}`);
    }
  }
});

test('the slope is what the ground does', () => {
  const a = buildArena('city', 7);
  for (let x = -190; x <= 190; x += 17) {
    for (let z = -190; z <= 190; z += 19) {
      const [sx, sz] = slopeAt(a, x, z);
      assert.ok(Math.abs(sx - (groundAt(a, x + 0.01, z) - groundAt(a, x - 0.01, z)) / 0.02) < 1e-4);
      assert.ok(Math.abs(sz - (groundAt(a, x, z + 0.01) - groundAt(a, x, z - 0.01)) / 0.02) < 1e-4);
    }
  }
});

test('it is flat at the edge of the map, where the walls stand', () => {
  for (const { a, what } of maps()) {
    for (let at = -HALF; at <= HALF; at += 2) {
      for (const edge of [-HALF, -HALF + 11, HALF - 11, HALF]) {
        assert.equal(groundAt(a, at, edge), 0, what);
        assert.equal(groundAt(a, edge, at), 0, what);
      }
    }
  }
});

test('the rises move nothing: everything is where it would be on flat ground', () => {
  const places = (kind: MapKind, seed: number) => {
    const a = buildArena(kind, seed);
    return {
      a,
      spots: [
        a.strips, a.boxes.map(({ x0, x1, z0, z1, look, tint }) => [x0, x1, z0, z1, look, tint]),
        ...[a.trees, a.pickups, a.loot, a.pads, a.gnomes, a.bushes, a.trashcans, a.vehicles].map((list) => list.map((o) => ({ ...o, y: 0 }))),
      ],
      tall: a.boxes.map((b) => Math.round((b.h - (b.floor ?? b.y ?? 0)) * 1e6)),
    };
  };
  for (const kind of GENTLE) {
    for (const seed of SEEDS) {
      const real = places(kind, seed);
      const spec = RISES[kind]!;
      const { count } = spec;
      spec.count = 0;
      const flat = places(kind, seed);
      spec.count = count;
      assert.equal(flat.a.hills.length, 0);
      assert.ok(real.a.hills.length > 0);
      assert.deepEqual(real.spots, flat.spots, `${kind} ${seed}`);
      assert.deepEqual(real.tall, flat.tall, `${kind} ${seed}: and just as tall`);
    }
  }
});

test('buildings, houses, sheds and fountains stand level, on a foundation down to the ground all the way round', () => {
  for (const { a, what } of maps()) {
    const level = a.boxes.filter((b) => ['building', 'house', 'shed', 'fountain'].includes(b.look));
    let founded = 0;
    for (const b of level) {
      const floor = b.floor ?? b.y!;
      assert.equal(b.lean, undefined, `${what} ${b.look} is level`);
      for (const [x, z] of under(b)) {
        const ground = groundAt(a, x, z);
        assert.ok(b.y! <= ground + GAP, `${what} ${b.look}: a gap of ${(b.y! - ground).toFixed(3)} under it`);
        assert.ok(floor >= ground - 0.03, `${what} ${b.look}: its wall is ${(ground - floor).toFixed(3)} in the ground`);
      }
      assert.ok(floor - b.y! < 2.1, `${what} ${b.look}: a foundation ${(floor - b.y!).toFixed(2)} high`);
      if (b.roof) assert.equal(b.roof.base, b.h, 'its roof is on its walls');
      if (b.floor !== undefined) founded++;
    }
    assert.ok(founded > level.length / 4, `${what}: ${founded} of ${level.length} on a slope`);
  }
});

test('fences, hedges, parked cars and benches lie along the ground, and crates and trees stand on it', () => {
  for (const { a, what } of maps()) {
    const seen = new Set<string>();
    for (const b of a.boxes) {
      if (['building', 'house', 'shed', 'fountain'].includes(b.look)) continue;
      seen.add(b.look);
      assert.equal(!!b.lean, b.look !== 'crate', `${what} ${b.look}`);
      assert.equal(b.floor, undefined);
      for (const [x, z] of under(b)) {
        const over = b.y! + leanAt(b, x, z) - groundAt(a, x, z);
        assert.ok(over <= GAP, `${what} ${b.look}: a gap of ${over.toFixed(3)} under it`);
        assert.ok(over >= -BURIED, `${what} ${b.look}: ${(-over).toFixed(3)} in the ground`);
      }
    }
    for (const look of a.kind === 'city' ? ['car', 'bench', 'crate'] : ['car', 'fence', 'hedge']) assert.ok(seen.has(look), `${what} has a ${look}`);
    for (const t of a.trees) assert.equal(t.y, groundAt(a, t.x, t.z));
  }
});

test('pickups, loot boxes, bounce pads, vehicles, gnomes, bushes and trash cans are on the ground, and lie along it', () => {
  for (const { a, what } of maps()) {
    for (const list of [a.pickups, a.loot, a.pads, a.vehicles]) for (const o of list) assert.equal(o.y, groundAt(a, o.x, o.z), what);
    assert.ok(a.pads.length >= 6, `${what}: ${a.pads.length} pads`);
    for (const p of a.pads) assert.equal(padAt(a, p.x, p.z, p.y!), a.pads.indexOf(p), 'standing on one works');
    // What's flat underneath is tipped to lie along the slope: out to its rim it's never off the ground or in it.
    for (const [list, rim] of [[a.pads, 2.6], [a.loot, 1.3], [a.pickups, 0.75]] as const) {
      for (const { x, y, z } of list) {
        const [sx, sz] = tipAt(a, x, y!, z);
        for (let i = 0; i < 12; i++) {
          const [dx, dz] = [Math.sin(i / 2) * rim, Math.cos(i / 2) * rim];
          const off = y! + sx * dx + sz * dz - groundAt(a, x + dx, z + dz);
          assert.ok(Math.abs(off) < 0.03, `${what}: ${off.toFixed(3)} off the ground ${rim} out`);
        }
      }
    }
    for (const [kind, list, foot] of [['gnome', a.gnomes, 0.2], ['bush', a.bushes, 0.5], ['trashcan', a.trashcans, 0.3]] as const) {
      for (const o of list) {
        const { y } = propFor(a, 0, kind, { ...o, y: groundAt(a, o.x, o.z) });
        for (let i = 0; i < 8; i++) {
          const over = y - groundAt(a, o.x + Math.sin(i) * foot, o.z + Math.cos(i) * foot);
          assert.ok(over <= GAP && over >= -BURIED, `${what} ${kind}: ${over.toFixed(3)} over the ground`);
        }
      }
    }
  }
  // Nothing tips up on a roof, or on the hills of the other maps.
  const city = buildArena('city', 7);
  assert.deepEqual(tipAt(city, 20, groundAt(city, 20, 20) + 5, 20), [0, 0]);
  const forest = buildArena('forest', 7);
  for (const p of forest.pads) assert.deepEqual(tipAt(forest, p.x, p.y!, p.z), [0, 0]);
});

test('someone disguised as something stands just like the real one', () => {
  for (const { a, what } of maps()) {
    for (const kind of DISGUISES_ON[a.kind]) {
      if (kind !== 'crate') continue;
      for (const b of a.boxes.filter((o) => o.look === 'crate')) {
        const [x, z] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
        const prop = propFor(a, 0, kind, { x, y: groundAt(a, x, z), z, yaw: 1 });
        assert.ok(Math.abs(prop.y - b.y!) < 0.01, `${what}: ${prop.y} and ${b.y}`);
        assert.equal(prop.yaw, 0);
      }
    }
  }
});

test('the ground is drawn as one sheet, along the ground people walk on, each bit of it once', () => {
  for (const { a, what } of maps()) {
    const land = layLand(a);
    assert.equal(land.xs[0], -HALF);
    assert.equal(land.xs.at(-1), HALF);
    for (let n = 0; n < 4000; n++) {
      const [x, z] = [((n * 0.61803) % 1) * 419.9 - 209.95, ((n * 0.75488) % 1) * 419.9 - 209.95];
      const off = sheetAt(land, x, z) - groundAt(a, x, z);
      assert.ok(Math.abs(off) < 0.02, `${what}: ${off.toFixed(4)} off at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
    // Every road, sidewalk and lawn is all there, right up to its edges.
    const across = land.zs.length - 1;
    const areas = new Map<string, number>();
    land.on.forEach((n, c) => {
      const [i, k] = [Math.floor(c / across), c % across];
      const [x0, x1, z0, z1] = [land.xs[i]!, land.xs[i + 1]!, land.zs[k]!, land.zs[k + 1]!];
      const s = a.strips[n];
      if (s) assert.ok(x0 >= s.x0 - 1e-6 && x1 <= s.x1 + 1e-6 && z0 >= s.z0 - 1e-6 && z1 <= s.z1 + 1e-6, 'no square hangs over an edge');
      const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
      const here = (look: string) => a.strips.some((o) => o.look === look && x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1);
      assert.equal(s?.look, here('sidewalk') ? 'sidewalk' : here('road') ? 'road' : here('lawn') ? 'lawn' : undefined, what);
      areas.set(s?.look ?? 'bare', (areas.get(s?.look ?? 'bare') ?? 0) + (x1 - x0) * (z1 - z0));
    });
    assert.ok(Math.abs([...areas.values()].reduce((sum, area) => sum + area, 0) - (HALF * 2) ** 2) < 1e-3, 'and no holes');
    if (a.kind === 'suburbs') assert.ok(!areas.has('bare'), 'lawns all over');
  }
});

test('the painted lines lie on top of the road, all along it', () => {
  for (const { a, what } of maps()) {
    const land = layLand(a);
    const dashes = layDashes(a, land);
    assert.ok(dashes.length > 500, what);
    for (const [p, q, r, s] of dashes) {
      // It's drawn as two triangles, p q r and p r s. Look all over both.
      for (const [o, u, v] of [[p!, q!, r!], [p!, r!, s!]]) {
        for (const [i, k] of [[0.02, 0.02], [0.96, 0.02], [0.02, 0.96], [0.33, 0.33], [0.5, 0.1], [0.1, 0.5], [0.48, 0.48]] as const) {
          const [x, y, z] = [0, 1, 2].map((d) => o![d]! + i * (u![d]! - o![d]!) + k * (v![d]! - o![d]!)) as [number, number, number];
          const over = y - sheetAt(land, x, z);
          assert.ok(a.strips.some((o) => o.look === 'road' && Math.min(Math.abs(x - (o.x0 + o.x1) / 2), Math.abs(z - (o.z0 + o.z1) / 2)) <= 0.121), `${what}: down the middle of a road`);
          assert.ok(over > PAINT_ABOVE * 0.6 && over < PAINT_ABOVE * 1.4, `${what}: ${over.toFixed(4)} over the road at ${x.toFixed(1)}, ${z.toFixed(1)}`);
        }
      }
    }
  }
});

test('what you see is what you hit: you stand on, bump into and shoot a leaning box where it is', () => {
  const a: Arena = { ...buildArena('city', 7), boxes: [], trees: [], hills: [], peak: 0 };
  const car: Box = { x0: -2, x1: 2, z0: -1, z1: 1, y: 0, h: 1.5, look: 'car', tint: 0, lean: [0.05, 0] };
  a.boxes = [car];
  // Its top is a ramp, from 1.4 up to 1.6.
  assert.ok(Math.abs(floorAt(a, -1.9, 0, 3) - 1.405) < 1e-9);
  assert.ok(Math.abs(floorAt(a, 1.9, 0, 3) - 1.595) < 1e-9);
  // From above, a shot stops on it, and from the side it passes just over one end and hits the other.
  assert.ok(Math.abs(rayHit(a, 1.9, 5, 0, 0, -1, 0, 9) - (5 - 1.595)) < 1e-9);
  assert.equal(rayHit(a, -1.9, 1.5, 9, 0, 0, -1, 20), 20);
  assert.ok(Math.abs(rayHit(a, 1.9, 1.5, 9, 0, 0, -1, 20) - 8) < 1e-9);
  // Along it, level, it meets the ramp partway.
  assert.ok(Math.abs(rayHit(a, -9, 1.5, 0, 1, 0, 0, 20) - 9) < 1e-9);
  assert.ok(!canSee(a, 1.9, 1, 5, 1.9, 1, -5));
  // High enough to be over the low end, but not over the high end.
  assert.equal(pushOut(a, { x: -2.2, y: 1.15, z: 0 }, 0.6), false);
  assert.equal(pushOut(a, { x: 2.2, y: 1.15, z: 0 }, 0.6), true);
});

test('walking over the rises keeps your feet on the ground, at the same speed as ever', () => {
  const a = { ...buildArena('city', 77), boxes: [], trees: [], pads: [] };
  const b = { x: -200, y: groundAt(a, -200, 20), z: 20, vy: 0 };
  for (let i = 0; i < 20 * 40; i++) {
    stepWalk(a, b, 1, 0, 0.05, false);
    assert.ok(isGrounded(a, b), `step ${i}`);
    assert.ok(Math.abs(b.y - groundAt(a, b.x, b.z)) < 1e-9);
  }
  assert.ok(Math.abs(b.x - 160) < 1e-6, `${b.x}`);
});

test('every vehicle does about the same speed as on the flat, uphill and down', () => {
  const real = { ...buildArena('city', 77), boxes: [], trees: [], pads: [] };
  const flat = { ...real, hills: [], peak: 0 };
  for (const kind of Object.keys(VEHICLES) as VehicleKind[]) {
    for (const way of [1, -1]) {
      const run = (a: Arena) => {
        const d = { ...still(-180 * way, 20, (Math.PI / 2) * way), y: groundAt(a, -180 * way, 20) };
        let top = 0;
        for (let i = 0; i < 300 && Math.abs(d.x) <= 185; i++) {
          drive(a, kind, d, 0.05, 0, 1);
          top = Math.max(top, Math.hypot(d.vx, d.vz));
          assert.ok(d.y - groundAt(a, d.x, d.z) < 0.15, `${kind} stays on the ground`);
        }
        return { top, far: Math.hypot(d.x + 180 * way, d.z - 20) };
      };
      const [hilly, level] = [run(real), run(flat)];
      assert.ok(Math.abs(hilly.top / level.top - 1) < 0.16, `${kind}: ${hilly.top.toFixed(1)} against ${level.top.toFixed(1)}`);
      assert.ok(Math.abs(hilly.far / level.far - 1) < 0.1, `${kind}: went ${hilly.far.toFixed(1)} against ${level.far.toFixed(1)}`);
    }
  }
});

test('the giant pigeon lands on the same roofs as before, and its loot lands on the street', () => {
  const match = new Match(['a', 'b'], seeded(1));
  match.useMap('city', 77);
  while (match.phase !== 'play') match.tick();
  const a = match.arena!;
  const top = a.hills.reduce((best, h) => (groundAt(a, h.x, h.z) > groundAt(a, best.x, best.z) ? h : best));
  const pigeon = arrive(a, { nx: top.x, nz: top.z, nr: 20 }, [], 0, seeded(3))!;
  const roof = a.boxes.find((b) => b.h === pigeon.perch.y)!;
  const tall = roof.h - (roof.floor ?? roof.y!);
  assert.ok(tall >= PIGEON_ROOFS[0] && tall <= PIGEON_ROOFS[1]);
  assert.ok(groundAt(a, pigeon.loot.x, pigeon.loot.z) > 1, 'up on a rise');
  Object.assign(pigeon, pigeon.perch, { stage: 1 });
  match.pigeon = pigeon;
  (match as unknown as { hurtPigeon(amount: number, by: string): void }).hurtPigeon(1e6, 'a');
  assert.ok(match.drops.length > 0);
  for (let i = 0; i < 40; i++) match.tick();
  for (const d of match.drops) assert.ok(Math.abs(d.y - groundAt(a, d.x, d.z)) < 0.05, `at ${d.y}, and the street is at ${groundAt(a, d.x, d.z)}`);
  leave(pigeon, match.playTime, 4);
});

test('bots finish whole games on both maps', () => {
  for (const kind of GENTLE) {
    const ids = Array.from({ length: 8 }, (_, i) => `b${i}`);
    const match = new Match(ids, seeded(21));
    match.useMap(kind, 77);
    const bots = ids.map((id, i) => new Bot(id, seeded(100 + i)));
    let ticks = 0;
    for (; match.phase !== 'done' && ticks < 20 * 700; ticks++) {
      for (const bot of bots) bot.think(match);
      match.tick();
      for (const p of match.players) {
        if (p.alive && ticks % 10 === 0) assert.ok(p.y >= groundAt(match.arena!, p.x, p.z) - 0.05, `${kind}: ${p.id} is under the ground`);
      }
    }
    assert.equal(match.phase, 'done', `${kind} went on for ${ticks / 20} seconds`);
  }
});
