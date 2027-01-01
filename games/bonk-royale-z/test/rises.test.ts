import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import {
  buildArena, DISGUISE_COUNT, groundAt, HALF, isInside, LOOT_COUNT, PAD_COUNT, padAt, RISE_STEEP, RISES, seeded, slopeAt, VEHICLES_ON,
} from '../src/arena.ts';
import type { Arena, Box, MapKind, Strip } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { drawnAt } from '../src/drape.ts';
import { moveGnome, wakeGnomes } from '../src/gnomes.ts';
import { Match } from '../src/match.ts';
import { stepWalk } from '../src/physics.ts';
import type { Body } from '../src/physics.ts';
import { arrive, perchFor, PIGEON_ROOFS } from '../src/pigeon.ts';
import { LEVELS } from '../src/quality.ts';
import { jumpOut, newSlide, slideAfter, stepSlide } from '../src/slide.ts';
import { newSprint } from '../src/sprint.ts';
import { forwardOf, onGround, stepDrive, VEHICLES } from '../src/vehicles.ts';
import type { Drive, VehicleKind } from '../src/vehicles.ts';
import { createWorld, disposeAll } from '../src/world.ts';
import { breakOut, moveAnimal } from '../src/zoo.ts';

// The City's and the Suburbs' gentle rises. ground.test.ts checks how everything stands on them.

// The map's surfaces are painted on canvases, which there are none of here. Nothing looks at what's on them.
const nothing: unknown = new Proxy(() => {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : nothing), apply: () => nothing, set: () => true });
const pen = new Proxy({}, {
  get: (_, key) => (key === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : nothing),
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };

const KINDS = ['city', 'suburbs'] as const;
const maps = KINDS.flatMap((kind) => Array.from({ length: 10 }, (_, i) => buildArena(kind, i * 7919 + 5)));
const nameOf = (a: Arena) => `${a.kind} ${a.seed}`;
const roadsOf = (a: Arena) => a.strips.filter((s) => s.look === 'road');
/** A spot down the middle of a road, `along` it. */
const onRoad = (s: Strip, along: number): [number, number] => (s.x1 - s.x0 > s.z1 - s.z0 ? [along, (s.z0 + s.z1) / 2] : [(s.x0 + s.x1) / 2, along]);

test('the City and the Suburbs rise and dip gently, differently every game, and never steeper than they should', () => {
  for (const a of maps) {
    const { count, radius, high } = RISES[a.kind]!;
    assert.ok(a.hills.length >= 5 && a.hills.length <= count, `${nameOf(a)}: ${a.hills.length}`);
    for (const h of a.hills) assert.ok(!h.big && h.r >= radius[0] && h.r <= radius[1] && h.h >= high[0] && h.h <= high[1], `${nameOf(a)}: ${h.h} high and ${h.r} across`);
    let [low, top, steepest] = [Infinity, 0, 0];
    for (let x = -HALF; x <= HALF; x += 1.5) for (let z = -HALF; z <= HALF; z += 1.5) {
      const y = groundAt(a, x, z);
      [low, top] = [Math.min(low, y), Math.max(top, y)];
      steepest = Math.max(steepest, Math.hypot(...slopeAt(a, x, z, 0.1)));
    }
    assert.ok(steepest <= RISE_STEEP, `${nameOf(a)}: ${steepest}`);
    assert.ok(top - low >= 2 && top < a.peak, `${nameOf(a)}: ${low} to ${top}`);
    assert.deepEqual(buildArena(a.kind, a.seed).hills, a.hills, 'the same from the same seed');
  }
  assert.equal(new Set(maps.map((a) => JSON.stringify(a.hills[0]))).size, 10, 'and another with every seed');
});

test('some street always climbs enough to see', () => {
  for (const a of maps) {
    let most = 0;
    for (const s of roadsOf(a)) for (let from = -HALF; from <= HALF - 80; from += 5) for (let to = from + 20; to <= from + 80; to += 5) {
      most = Math.max(most, Math.abs(groundAt(a, ...onRoad(s, to)) - groundAt(a, ...onRoad(s, from))));
    }
    assert.ok(most >= 2, `${nameOf(a)}: ${most}`);
  }
});

test('the ground is flat all round the map\'s edge', () => {
  for (const a of maps) for (let at = -HALF; at <= HALF; at += 1) for (const in_ of [0, 6, 11.9]) {
    for (const [x, z] of [[at, HALF - in_], [at, in_ - HALF], [HALF - in_, at], [in_ - HALF, at]] as const) assert.equal(groundAt(a, x, z), 0, nameOf(a));
  }
});

test('nothing moved: only heights are any different from when the maps were flat', () => {
  for (const a of maps) {
    const flat = buildArena(a.kind, a.seed, true, []);
    const spots = (list: readonly object[]) => list.map((o) => ({ ...o, y: 0 }));
    for (const key of ['trees', 'strips', 'pickups', 'loot', 'pads', 'gnomes', 'bushes', 'trashcans', 'vehicles'] as const) assert.deepEqual(spots(a[key]), spots(flat[key]), `${nameOf(a)}: ${key}`);
    const plan = (b: Box) => [b.x0, b.x1, b.z0, b.z1, b.look, b.tint];
    assert.deepEqual(a.boxes.map(plan), flat.boxes.map(plan), nameOf(a));
    for (const [i, b] of a.boxes.entries()) {
      const tall = b.run ? b.run.tall : b.h - b.y!;
      assert.ok(Math.abs(tall - flat.boxes[i]!.h) < 1e-9, `${nameOf(a)}: a ${b.look} is as tall as it was`);
    }
    assert.equal(a.pickups.length, 160 + 50 + 20 + DISGUISE_COUNT + 45);
    assert.deepEqual([a.pads.length, a.loot.length], [PAD_COUNT, LOOT_COUNT]);
    assert.equal(a.vehicles.length, Object.values(VEHICLES_ON[a.kind]).reduce((x, y) => x + y));
    for (const p of a.pads) assert.equal(padAt(a, p.x, p.z, p.y!), a.pads.indexOf(p));
  }
});

test('from above, every bit of a map shows just what it should: the paint over the road, and never the ground under either', () => {
  for (const kind of KINDS) {
    const a = buildArena(kind, 5);
    for (const level of ['low', 'high'] as const) {
      const world = createWorld(a, LEVELS[level]);
      const all = world.group.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && !o.castShadow && !!o.geometry.getAttribute('color'));
      const sheet = all.find((o) => o.geometry.type === 'PlaneGeometry')!;
      assert.ok(sheet.visible, 'the ground is the same plain one at every level');
      const drawn = drawnAt(sheet.geometry);
      const flats = all.filter((o) => o === sheet || o.userData.runs);
      for (const mesh of flats) mesh.geometry.computeBoundingBox();
      const random = seeded(4);
      const down = new THREE.Vector3(0, -1, 0);
      const bare = { ...a, boxes: [], trees: [] };
      for (let i = 0; i < 700; i++) {
        // Some right at the edges of roads and blocks, where there could be a crack.
        const edge = a.strips[Math.floor(random() * a.strips.length)]!;
        const x = i % 3 === 0 ? edge.x0 + (random() - 0.5) * 0.02 : (random() - 0.5) * 2 * (HALF - 2);
        const z = i % 3 === 1 ? edge.z1 + (random() - 0.5) * 0.02 : (random() - 0.5) * 2 * (HALF - 2);
        if (!isInside(bare, x, z)) continue;
        const near = flats.filter(({ geometry: { boundingBox: b } }) => x >= b!.min.x && x <= b!.max.x && z >= b!.min.z && z <= b!.max.z);
        const hits = new THREE.Raycaster(new THREE.Vector3(x, 30, z), down).intersectObjects(near, false).map((h) => ({ over: 30 - h.distance - drawn(x, z), mesh: h.object as THREE.Mesh }));
        assert.ok(hits.length > 0 && hits[0]!.over > -1e-4 && hits[0]!.over < 0.08, `${nameOf(a)}: nothing's drawn at ${x}, ${z}`);
        // Whatever's on top is also nudged toward you at least as much as what's under it, and they're never in the same place.
        for (let k = 1; k < hits.length; k++) {
          const nudge = (n: number) => (hits[n]!.mesh.material as THREE.Material).polygonOffsetUnits;
          assert.ok(nudge(k - 1) <= nudge(k), `${nameOf(a)}: ${x}, ${z}`);
          if (hits[k]!.mesh !== hits[k - 1]!.mesh) assert.ok(nudge(k - 1) < nudge(k) || hits[k - 1]!.over - hits[k]!.over > 0.003, `${nameOf(a)}: ${x}, ${z}`);
        }
      }
      disposeAll(world.group);
    }
  }
});

test('walking and sprinting take just as long up a street as down it, with your feet on it all the way', () => {
  for (const a of maps.filter((m) => m.seed < 20000)) {
    const bare = { ...a, boxes: [], trees: [], pads: [] };
    for (const s of roadsOf(a).slice(0, 4)) for (const way of [1, -1]) for (const pace of [1, 1.5]) {
      const [x, z] = onRoad(s, -190 * way);
      const b: Body = { x, y: groundAt(a, x, z), z, vy: 0 };
      const [dx, dz] = s.x1 - s.x0 > s.z1 - s.z0 ? [way * pace, 0] : [0, way * pace];
      for (let i = 0; i < 400; i++) {
        stepWalk(bare, b, dx, dz, 0.05, false);
        assert.ok(Math.abs(b.y - groundAt(a, b.x, b.z)) < 1e-9, nameOf(a));
      }
      assert.ok(Math.abs(Math.hypot(b.x - x, b.z - z) - 180 * pace) < 1e-6, `${nameOf(a)}: ${Math.hypot(b.x - x, b.z - z)}`);
    }
  }
});

test('every vehicle goes about as fast as on the flat, uphill and down, without leaving the road', () => {
  for (const a of [maps[0]!, maps[3]!, maps[10]!, maps[14]!]) {
    const bare = { ...a, boxes: [], trees: [], pads: [] };
    const flat = { ...bare, hills: [] };
    for (const kind of Object.keys(VEHICLES) as VehicleKind[]) {
      for (const s of roadsOf(a).slice(0, 6)) {
        const fastest = (on: Arena) => {
          const long = s.x1 - s.x0 > s.z1 - s.z0;
          const [x, z] = onRoad(s, -200);
          const d: Drive = { x, y: groundAt(on, x, z), z, yaw: long ? Math.PI / 2 : 0, vx: 0, vy: 0, vz: 0 };
          const speeds: number[] = [];
          while ((long ? d.x : d.z) < 190) {
            stepDrive(on, d, kind, 0, 1, 0.05);
            assert.ok(onGround(on, d), `${nameOf(a)}: the ${kind} leaves the ground`);
            if (long) [d.z, d.yaw] = [z, Math.PI / 2];
            else [d.x, d.yaw] = [x, 0];
            speeds.push(forwardOf(d));
          }
          return { top: Math.max(...speeds), end: speeds.length, least: Math.min(...speeds.slice(100)) };
        };
        const [now, was] = [fastest(bare), fastest(flat)];
        // The shopping cart is the one that runs away down a hill.
        assert.ok(now.top < was.top * (kind === 'basket' ? 1.12 : 1.04), `${nameOf(a)}: the ${kind} does ${now.top}, not ${was.top}`);
        assert.ok(now.least > was.least * 0.96, `${nameOf(a)}: the ${kind} slows to ${now.least}, from ${was.least}`);
        assert.ok(Math.abs(now.end - was.end) < was.end * 0.05, `${nameOf(a)}: the ${kind} takes ${now.end}, not ${was.end}`);
      }
    }
  }
});

test('a slide goes further down a street than on the flat, and not as far up it', () => {
  const slideOn = (a: Arena, x: number, z: number, dx: number, dz: number) => {
    const b: Body = { x, y: groundAt(a, x, z), z, vy: 0 };
    const [slide, sprint] = [newSlide(), { ...newSprint(), on: true }];
    for (let i = 0; i < 200; i++) {
      const move = stepSlide(slide, sprint, { crouch: true, blocked: false, grounded: true, move: [dx, dz] }, 0.05);
      if (!move || !slide.on) break;
      const from = { ...b };
      stepWalk(a, b, move[0], move[1], 0.05, false);
      slideAfter(slide, Math.hypot(b.x - from.x, b.z - from.z), b.y - from.y, true, 0.05);
    }
    jumpOut(slide);
    return Math.hypot(b.x - x, b.z - z);
  };
  for (const a of maps.slice(0, 20)) {
    const bare = { ...a, boxes: [], trees: [], pads: [] };
    const h = a.hills[0]!;
    // From partway down the widest side of it.
    const way = h.x > 0 ? -1 : 1;
    const [down, up, flat] = [slideOn(bare, h.x + way * h.r * 0.3, h.z, way, 0), slideOn(bare, h.x + way * h.r * 0.8, h.z, -way, 0), slideOn({ ...bare, hills: [] }, 0, 0, 1, 0)];
    assert.ok(down > up + 3 && down < flat * 3.1 && up > flat * 0.5, `${nameOf(a)}: ${down} down, ${up} up and ${flat} on the flat`);
  }
});

test('the giant pigeon lands on the same roofs as it did, and perches on top of them', () => {
  for (const a of maps.filter((m) => m.kind === 'city')) {
    const flat = buildArena('city', a.seed, true, []);
    for (let i = 0; i < 12; i++) {
      const zone = { x: 0, z: 0, r: 200, nx: (i - 6) * 20, nz: (i % 4) * 30 - 45, nr: 90 };
      const [now, was] = [perchFor(a, zone, [], seeded(i))!, perchFor(flat, zone, [], seeded(i))!];
      assert.deepEqual([now.perch.x, now.perch.z, now.yaw, now.loot], [was.perch.x, was.perch.z, was.yaw, was.loot]);
      const under = a.boxes.find((b) => b.look === 'building' && now.perch.x > b.x0 && now.perch.x < b.x1 && now.perch.z > b.z0 && now.perch.z < b.z1)!;
      assert.equal(now.perch.y, under.h);
      assert.ok(under.h - under.y! >= PIGEON_ROOFS[0] && under.h - under.y! <= PIGEON_ROOFS[1]);
      assert.ok(arrive(a, zone, [], 0, seeded(i)));
    }
  }
});

test('the zoo\'s animals and the garden gnomes stay on the ground as they go', () => {
  for (const a of maps.filter((m) => m.seed < 20000)) {
    const bare = { ...a, boxes: [], trees: [], pads: [] };
    const zone = { x: 0, z: 0, r: 190, nx: 0, nz: 0, nr: 100 };
    const random = seeded(a.seed);
    const animals = breakOut(bare, zone, [], 0, random);
    for (let i = 0; i < 20 * 40; i++) for (const animal of animals) {
      moveAnimal(bare, animal, [], zone, i * 0.05, 0, random);
      const over = animal.y - groundAt(a, animal.x, animal.z);
      assert.ok(over > -1e-9 && over < (animal.kind === 'kangaroo' ? 2.6 : 1e-9), `${nameOf(a)}: the ${animal.kind} is ${over} up`);
    }
    if (a.kind !== 'suburbs') continue;
    const prey = [{ id: 'a', x: 20, y: groundAt(a, 20, 20), z: 20, alive: true, gliding: false }];
    const gnomes = wakeGnomes(a, zone, prey, 0, random);
    assert.ok(gnomes.length >= 6);
    for (let i = 0; i < 20 * 20; i++) for (const gnome of gnomes) {
      moveGnome(bare, gnome, prey, i * 0.05);
      const over = gnome.y - groundAt(a, gnome.x, gnome.z);
      assert.ok(over > -1e-9 && (i < 30 || over < 0.05), `${nameOf(a)}: a gnome is ${over} up`);
    }
  }
});

test('bots finish whole games in both, with everything that can happen there happening', () => {
  for (const [kind, test] of [['city', { pigeon: 'always' }], ['suburbs', { gnomes: 'always' }]] as [MapKind, object][]) {
    const match = new Match(['a', 'b', 'c', 'd', 'e', 'f'], seeded(31), { map: kind, zoo: true, chickens: true, ufos: 1, ...Object.fromEntries(Object.keys(test).map((k) => [k, true])) } as never);
    const bots = match.players.map((p, i) => new Bot(p.id, seeded(200 + i)));
    let ticks = 0;
    while (match.phase !== 'over' && ticks++ < 20 * 60 * 9) {
      for (const b of bots) b.think(match);
      match.tick();
      if (!match.arena) continue;
      for (const p of match.players) assert.ok(p.y > groundAt(match.arena, p.x, p.z) - 0.05, `${kind}: under the ground`);
      for (const d of match.drops) assert.ok(d.y > groundAt(match.arena, d.x, d.z) - 0.05, `${kind}: a ${d.kind} is under the ground`);
    }
    assert.equal(match.phase, 'over', `${kind}: still ${match.phase} after ${ticks} ticks`);
    assert.ok(match.players.filter((p) => p.alive).length <= 1);
  }
});
