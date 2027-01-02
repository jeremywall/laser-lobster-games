import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildArena, DISGUISES_ON, dugAt, groundAt, HALF, HILLS, isFree, isInside, MAP_KINDS, nearestFree, seeded, trunkRadius } from '../src/arena.ts';
import type { Arena, Box, Hill } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { rimLight } from '../src/cladding.ts';
import { hitBuildings, unpackHits, packHits } from '../src/cracks.ts';
import type { Hits } from '../src/cracks.ts';
import { PRESSES } from '../src/controls.ts';
import { manifest } from '../src/manifest.ts';
import { GAME_SECONDS, Match, TEST_SOON } from '../src/match.ts';
import type { TestPicks } from '../src/match.ts';
import { LOW, TALL, TALL_STEEP, TALLEST } from '../src/mountains.ts';
import { FRONTS, LOW_ROOF, MAIN_HALF } from '../src/neon.ts';
import { frontsOf, SIGN_PULSE, SIGNS } from '../src/neonlook.ts';
import { findWay, isGrounded, JUMP, GRAVITY, stepWalk } from '../src/physics.ts';
import type { Body } from '../src/physics.ts';
import { LEVELS } from '../src/quality.ts';
import { CHOICE_NAMES, CHOICES } from '../src/shared.ts';
import { stepDrive, VEHICLES } from '../src/vehicles.ts';
import type { Drive, VehicleKind } from '../src/vehicles.ts';
import { createWorld, disposeAll } from '../src/world.ts';
import type { World } from '../src/world.ts';

// Signs and the older surfaces are painted on canvases, which there are none of here. Nothing looks at what's on them.
const nothing: unknown = new Proxy(() => {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : nothing), apply: () => nothing, set: () => true });
const pen = new Proxy({}, {
  get: (_, key) => (key === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : nothing),
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };

const maps = Array.from({ length: 24 }, (_, i) => buildArena('neon', i * 7919 + 5));
const nameOf = (a: Arena) => `neon ${a.seed}`;
const middleOf = (b: Box) => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 });
/** Where something is along the strip, and across it. */
const inTown = (a: Arena, x: number, z: number): [u: number, v: number] => (a.strip!.alongX ? [x, z] : [z, x]);
const mountainsOf = (a: Arena) => a.hills.filter((h) => h.big);
const canyonOf = (a: Arena) => a.hills.find((h): h is Hill & { valley: NonNullable<Hill['valley']> } => !!h.valley)!;
const isOpen = (a: Arena, x: number, z: number) => {
  const [u, v] = inTown(a, x, z);
  return Math.abs(u) > a.strip!.reach || Math.abs(v) > 44;
};

test('every map has its mountains, one of them over the town, and a canyon', () => {
  const [ways, places] = [new Set<boolean>(), new Set<string>()];
  for (const a of maps) {
    const mountains = mountainsOf(a);
    const [main, ...rest] = mountains;
    ways.add(a.strip!.alongX);
    places.add(`${main!.x} ${main!.z}`);
    const tall = rest.filter((h) => h.h >= TALL[0]);
    assert.ok(main!.h >= TALLEST[0] && main!.h <= TALLEST[1] && tall.length >= 2 && tall.every((h) => h.h < main!.h - 2), `${nameOf(a)}: ${mountains.map((h) => h.h)}`);
    assert.ok(rest.filter((h) => h.h <= LOW[1]).length >= 3, `${nameOf(a)}: few low ones`);
    // Its foot is right behind the town.
    const [u, v] = inTown(a, main!.x, main!.z);
    let foot = Math.abs(v);
    while (groundAt(a, ...(a.strip!.alongX ? [u, Math.sign(v) * foot] as const : [Math.sign(v) * foot, u] as const)) > 0.2) foot--;
    assert.ok(Math.abs(u) < a.strip!.reach && foot < 80, `${nameOf(a)}: its foot is ${foot} from the road`);
    const canyon = canyonOf(a);
    assert.equal(a.hills.at(-1), canyon);
    assert.ok(canyon.h < -7.5 && canyon.h > -13.5, `${nameOf(a)}: the canyon's ${canyon.h} deep`);
    assert.ok(a.deepest < canyon.h && a.peak > main!.h);
    // It winds.
    const { path } = canyon.valley;
    const [from, to] = [path[0]!, path.at(-1)!];
    const far = Math.hypot(to.x - from.x, to.z - from.z);
    assert.ok(far > 80 && Math.max(...path.map((m) => Math.abs((m.x - from.x) * (to.z - from.z) - (m.z - from.z) * (to.x - from.x)) / far)) > 3);
  }
  assert.equal(ways.size, 2, 'the road goes both ways');
  assert.equal(places.size, maps.length, 'every one is different');
  assert.deepEqual(HILLS.neon!.big, 4);
});

test('they are folded out of flat faces, as steep as the big hills and no steeper, with a gentler way up each', () => {
  for (const a of maps) {
    for (const h of a.hills) {
      const { heights, half, folds } = (h.big ?? h.valley)!;
      const size = half * 2 + 1;
      assert.ok(folds!.length > (h.big ? 30 : 60), 'it has creases');
      let [flat, all, steepest] = [0, 0, 0];
      for (let k = 2; k < size - 2; k += 2) for (let i = 2; i < size - 2; i += 2) {
        const at = (di: number, dk: number) => heights[(k + dk) * size + i + di]!;
        if (at(0, 0) === 0) continue;
        all++;
        // On a flat face the middle of two spots is as high as halfway between them.
        const bends = Math.max(Math.abs(at(1, 0) + at(-1, 0) - 2 * at(0, 0)), Math.abs(at(0, 1) + at(0, -1) - 2 * at(0, 0)), Math.abs(at(1, 1) + at(-1, -1) - 2 * at(0, 0)));
        if (bends > 1e-3) continue;
        flat++;
        steepest = Math.max(steepest, Math.hypot(at(1, 0) - at(-1, 0), at(0, 1) - at(0, -1)) / 2);
      }
      assert.ok(flat / all > (h.h > 16 ? 0.5 : 0.2), `${nameOf(a)}: only ${((100 * flat) / all).toFixed(0)}% flat`);
      assert.ok(steepest <= TALL_STEEP + 1e-3, `${nameOf(a)}: ${steepest}`);
      if (h.h > 16) assert.ok(steepest > 0.6, `${nameOf(a)}: a tall one's only ${steepest} steep`);
      if (!h.big) continue;
      // Straight up from some way off, never steeper than this.
      const ways = Array.from({ length: 180 }, (_, n) => {
        const [sin, cos] = [Math.sin(n / 90 * Math.PI), Math.cos(n / 90 * Math.PI)];
        let most = 0;
        for (let out = 0; out < h.r - 2; out += 2) most = Math.max(most, (groundAt({ hills: [h] }, h.x + sin * out, h.z + cos * out) - groundAt({ hills: [h] }, h.x + sin * (out + 2), h.z + cos * (out + 2))) / 2);
        return most;
      });
      assert.ok(Math.min(...ways) < 0.5, `${nameOf(a)}: no gentle way up one ${h.h} high: ${Math.min(...ways)}`);
    }
  }
});

test('nothing stands on anything else: the land keeps off the town, the road, the edge and itself', () => {
  for (const a of maps) {
    for (let u = -HALF; u <= HALF; u += 3) for (let v = -44; v <= 44; v += 2) {
      if (Math.abs(u) > a.strip!.reach && Math.abs(v) > MAIN_HALF + 1) continue;
      assert.equal(groundAt(a, ...(a.strip!.alongX ? [u, v] as const : [v, u] as const)), 0, `${nameOf(a)}: the town's flat`);
    }
    for (let x = -HALF; x <= HALF; x += 3) for (let z = -HALF; z <= HALF; z += 3) {
      if (Math.max(Math.abs(x), Math.abs(z)) > HALF - 10) assert.equal(groundAt(a, x, z), 0);
      assert.ok(a.hills.filter((h) => Math.abs(groundAt({ hills: [h] }, x, z)) > 0).length <= 1, `${nameOf(a)}: two in one place`);
    }
  }
});

test('the same seed is the same map, and a browser whose sums come out a hair different still agrees', () => {
  const print = (a: Arena) => createHash('sha256').update(JSON.stringify([a.hills.map((h) => ({ ...h, big: h.big && [...h.big.heights], valley: h.valley && [...h.valley.heights] })), a.boxes, a.trees, a.strips])).digest('hex');
  const [sin, cos] = [Math.sin, Math.cos];
  try {
    for (const by of [Number.EPSILON, -Number.EPSILON]) {
      Math.sin = (n) => sin(n) * (1 + by);
      Math.cos = (n) => cos(n) * (1 - by);
      for (const a of maps.slice(0, 20)) assert.equal(print(buildArena('neon', a.seed)), print(a), nameOf(a));
    }
  } finally {
    [Math.sin, Math.cos] = [sin, cos];
  }
});

test('the strip: shops in line along one road, side streets, alleys, and low roofs you can climb to', () => {
  const jump = (JUMP * JUMP) / (2 * GRAVITY);
  for (const a of maps) {
    const buildings = a.boxes.filter((b) => b.look === 'building');
    assert.ok(buildings.length >= 24, `${nameOf(a)}: ${buildings.length} buildings`);
    assert.equal(a.strips.filter((s) => s.look === 'road').length, 7, 'one road, and three streets on both sides of it');
    const fronts = frontsOf(a);
    assert.ok(fronts.length >= 14, `${nameOf(a)}: ${fronts.length} shops on the main road`);
    for (const { box, side, sign, y, wide } of fronts) {
      const near = a.strip!.alongX ? (side > 0 ? box.z0 : -box.z1) : side > 0 ? box.x0 : -box.x1;
      assert.ok(Math.abs(near - FRONTS) < 0.01);
      assert.ok(SIGNS[sign] && wide > 6 && y > 3.5 && y < box.h, `${nameOf(a)}: a sign ${wide} wide, ${y} up, on one ${box.h} high`);
    }
    assert.ok(fronts.every((f, i) => f.sign !== fronts[i + 1]?.sign));
    // Wherever there's a low roof on the main road there are steps up to it behind, each a jump from the last.
    const low = fronts.filter(({ box }) => box.h === LOW_ROOF);
    const climbs = low.filter(({ box }) => {
      let up = 0;
      for (let n = 0; n < 4; n++) {
        const next = a.boxes.filter((b) => b.look === 'cube' && b.h > up + 0.1 && b.h < up + jump - 0.1 && b.x1 > box.x0 - 2.5 && b.x0 < box.x1 + 2.5 && b.z1 > box.z0 - 2.5 && b.z0 < box.z1 + 2.5);
        if (next.length === 0) break;
        up = Math.max(...next.map((b) => b.h));
      }
      return up + jump - 0.1 > box.h;
    });
    assert.ok(climbs.length >= low.length * 0.8, `${nameOf(a)}: a way up ${climbs.length} of ${low.length} low roofs`);
  }
  assert.ok(maps.filter((a) => frontsOf(a).some(({ box }) => box.h === LOW_ROOF)).length > 20);
});

test('there is always something to hide behind on the open grid, and plenty to pick up wherever you land', () => {
  const guns = new Set(['smg', 'shotgun', 'sniper', 'rpg']);
  const walks: number[] = [];
  for (const a of maps) {
    const away = (x: number, z: number) => Math.min(
      ...a.boxes.map((b) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1))), ...a.trees.map((t) => Math.hypot(t.x - x, t.z - z) - trunkRadius(t)));
    const far: number[] = [];
    for (let x = -HALF + 6; x < HALF - 5; x += 6) for (let z = -HALF + 6; z < HALF - 5; z += 6) {
      // Steep mountainsides and the canyon's are bare, as the big hills' are on other maps.
      if (!isOpen(a, x, z) || Math.abs(groundAt(a, x, z)) > 1) continue;
      far.push(away(x, z));
    }
    far.sort((p, q) => p - q);
    assert.ok(far[Math.floor(far.length * 0.95)]! < 11 && far.at(-1)! < 18, `${nameOf(a)}: ${far[Math.floor(far.length * 0.95)]} and ${far.at(-1)} from any cover`);
    for (const look of ['cube', 'pyramid', 'wall', 'rock', 'crate', 'car'] as const) assert.ok(a.boxes.filter((b) => b.look === look).length >= 20, `${nameOf(a)}: few ${look}s`);
    assert.ok(a.trees.length >= 180 && a.trees.every((t) => t.kind === 'palm'));
    const random = seeded(a.seed);
    for (let i = 0; i < 40; i++) {
      const [x, z] = [(random() * 2 - 1) * 195, (random() * 2 - 1) * 195];
      walks.push(Math.min(...a.pickups.filter((p) => guns.has(p.kind)).map((p) => Math.hypot(p.x - x, p.z - z))));
    }
    // Something worth going down into the canyon for, with cover there.
    const floor = canyonOf(a).valley.path.filter((m) => m.y < canyonOf(a).h * 0.6);
    const down = (x: number, z: number) => floor.some((m) => Math.hypot(x - m.x, z - m.z) < m.wide + 6);
    const kinds: string[] = a.pickups.filter((p) => down(p.x, p.z)).map((p) => p.kind);
    assert.ok(kinds.some((k) => ['sniper', 'rpg', 'shotgun'].includes(k)) && kinds.some((k) => ['armor', 'shield'].includes(k)), `${nameOf(a)}: ${kinds}`);
    assert.ok(a.boxes.filter((b) => down(middleOf(b).x, middleOf(b).z)).length >= 6, `${nameOf(a)}: cover in the canyon`);
  }
  walks.sort((p, q) => p - q);
  assert.ok(walks[walks.length >> 1]! < 20 && walks[Math.floor(walks.length * 0.95)]! < 41, `a gun is ${walks[walks.length >> 1]} away, or ${walks[Math.floor(walks.length * 0.95)]}`);
});

/** Walks someone toward a spot like a bot does, round whatever's in the way. True if they get within `near` of it in time. */
function walksTo(a: Arena, from: { x: number; z: number }, to: { x: number; z: number }, near: number, seconds: number): boolean {
  const b: Body = { x: from.x, z: from.z, y: groundAt(a, from.x, from.z), vy: 0 };
  let was = { x: b.x, z: b.z };
  let side = 0;
  for (let i = 0; i < seconds * 20; i++) {
    if (Math.hypot(b.x - to.x, b.z - to.z) < near) return true;
    const ahead = Math.atan2(to.x - b.x, to.z - b.z) + side;
    const way = findWay(a, b, ahead);
    if (i % 20 === 19) {
      // Not getting anywhere: over it, or off to one side for a second, as a bot would.
      const stuck = Math.hypot(b.x - was.x, b.z - was.z) < 2;
      side = stuck ? (i % 40 === 19 ? 1.4 : -1.4) : 0;
      if (stuck) Object.assign(way, { heading: ahead, hop: true });
      was = { x: b.x, z: b.z };
    }
    if (way.hop && isGrounded(a, b)) b.vy = JUMP;
    stepWalk(a, b, Math.sin(way.heading), Math.cos(way.heading), 0.05, false);
    assert.ok(b.y >= groundAt(a, b.x, b.z) - 1e-9, 'never under the ground');
  }
  return false;
}

test('nobody gets stuck on foot: up every mountain, out of the canyon, and through the town', () => {
  for (const a of maps.slice(0, 20)) {
    const random = seeded(a.seed);
    const spot = (x: number, z: number) => nearestFree(a, x, z, 0.6);
    const trips: [string, { x: number; z: number }, { x: number; z: number }][] = [];
    for (const h of mountainsOf(a)) trips.push(['up a mountain', spot(h.x + (random() * 2 - 1) * h.r, h.z + h.r * (random() < 0.5 ? 1 : -1)), h]);
    const { path } = canyonOf(a).valley;
    for (const end of [path[0]!, path.at(-1)!, { x: path[path.length >> 1]!.x + 60, z: path[path.length >> 1]!.z }]) trips.push(['out of the canyon', spot(path[path.length >> 1]!.x, path[path.length >> 1]!.z), end]);
    for (let i = 0; i < 6; i++) {
      const at = () => {
        const [u, v] = [(random() * 2 - 1) * a.strip!.reach, (random() * 2 - 1) * 42];
        return a.strip!.alongX ? spot(u, v) : spot(v, u);
      };
      trips.push(['through the town', at(), at()]);
    }
    for (const [what, from, to] of trips) {
      const goal = { x: Math.max(-205, Math.min(205, to.x)), z: Math.max(-205, Math.min(205, to.z)) };
      assert.ok(walksTo(a, { x: Math.max(-205, Math.min(205, from.x)), z: Math.max(-205, Math.min(205, from.z)) }, goal, 7, 75), `${nameOf(a)}: stuck going ${what} from ${from.x}, ${from.z} to ${to.x}, ${to.z}`);
    }
  }
});

test('nobody gets stuck in any vehicle: wherever one starts it can drive off, and bare ground never stops one', () => {
  for (const a of maps.slice(0, 20)) {
    for (const v of a.vehicles) {
      const d: Drive = { x: v.x, y: v.y, z: v.z, yaw: v.yaw, vx: 0, vy: 0, vz: 0 };
      for (let i = 0; i < 20 * 3; i++) stepDrive(a, d, v.kind, 0, 1, 0.05);
      assert.ok(Math.hypot(d.x - v.x, d.z - v.z) > 9, `${nameOf(a)}: a ${v.kind} at ${v.x}, ${v.z} only got ${Math.hypot(d.x - v.x, d.z - v.z)}`);
    }
    const bare = { ...a, boxes: [], trees: [], pads: [] };
    const canyon = canyonOf(a).valley.path;
    for (const kind of Object.keys(VEHICLES) as VehicleKind[]) for (const from of [mountainsOf(a)[0]!, canyon[canyon.length >> 1]!]) for (let way = 0; way < 6; way++) {
      // Down from the top or up from the floor, and over whatever comes next.
      const yaw = way * 1.05 + a.seed;
      const d: Drive = { x: from.x, y: groundAt(a, from.x, from.z), z: from.z, yaw, vx: 0, vy: 0, vz: 0 };
      let far = 0;
      for (let i = 0; i < 20 * 20 && far < 70; i++) {
        stepDrive(bare, d, kind, 0, 1, 0.05);
        assert.ok(d.y > groundAt(a, d.x, d.z) - 0.01, `a ${kind} goes under the ground`);
        far = Math.max(far, Math.hypot(d.x - from.x, d.z - from.z), isInside(a, d.x, d.z, 3) ? 0 : 70);
      }
      assert.ok(far >= 70, `${nameOf(a)}: a ${kind} got ${far} from ${from.x}, ${from.z}`);
    }
  }
});

test('bots finish whole games there with everything that can happen happening, and go all over it', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const seen = { town: 0, mountain: 0, canyon: 0, open: 0 };
  for (const [n, a] of [maps[0]!, maps[7]!, maps[16]!].entries()) {
    const random = seeded(n + 31);
    const match = new Match(ids, random);
    match.useMap('neon', a.seed);
    for (const [i, at] of (['ufoAt', 'chickenAt', 'discoAt', 'lowGravityAt'] as const).entries()) match[at] = 25 + i * 20;
    const bots = ids.map((id) => new Bot(id, random));
    for (let i = 0; i < 20 * (GAME_SECONDS + 30) && !match.finished; i++) {
      for (const bot of bots) bot.think(match);
      match.tick();
      if (match.phase === 'play') for (const p of match.players) {
        if (!p.alive || p.gliding || p.riding) continue;
        const y = groundAt(match.arena!, p.x, p.z);
        // Somebody shoved uphill by a vehicle is a little behind it, as on any hill.
        assert.ok(Number.isFinite(p.y) && p.y >= y - 0.25, `${p.id} is ${y - p.y} under the ground`);
        seen[!isOpen(match.arena!, p.x, p.z) ? 'town' : dugAt(match.arena!, p.x, p.z) > 3 ? 'canyon' : y > 3 ? 'mountain' : 'open']++;
      }
    }
    assert.ok(match.finished, nameOf(a));
    assert.ok(match.winnerIds().length >= 1);
  }
  for (const [where, times] of Object.entries(seen)) assert.ok(times > 100, `nobody went to the ${where}: ${JSON.stringify(seen)}`);
});

test('events that come on any map come here, and none of the other maps\' own do', () => {
  const quiet: TestPicks = { ufos: 0, chickens: false, disco: false, gravity: false };
  const events: [keyof TestPicks, (m: Match) => boolean][] = [
    ['ufos', (m) => m.ufos.length === 3], ['chickens', (m) => m.chickens.length > 0], ['disco', (m) => m.discoLeft() > 0], ['gravity', (m) => m.gravity() < 1],
  ];
  const run = (match: Match, seconds: number) => {
    while (match.phase !== 'play') match.tick();
    for (let i = 0; i < seconds * 20; i++) match.tick();
  };
  for (const [key, here] of events) {
    const match = new Match(['a', 'b'], seeded(3), { ...quiet, map: 'neon', [key]: key === 'ufos' ? 3 : true });
    run(match, TEST_SOON + 1.5);
    assert.ok(here(match), `no ${key}`);
  }
  // Made once, as laying the land out is the slow part.
  const others = Array.from({ length: 20 }, (_, seed) => new Match(['a', 'b'], seeded(seed), { map: 'neon' }));
  for (const [key, at] of [['sasquatch', 'squatchAt'], ['night', 'nightAt'], ['mushrooms', 'mushroomAt'], ['pirates', 'pirateAt'], ['pigeon', 'pigeonAt'], ['gnomes', 'gnomeAt'], ['tsunami', 'tsunamiAt'], ['kraken', 'krakenAt'], ['zoo', 'zooAt']] as const) {
    assert.equal(new Match(['a', 'b'], seeded(3), { map: 'neon', [key]: true })[at], Infinity, key);
    for (const match of others) assert.equal(match[at], Infinity, key);
  }
});

test('the vote: six choices, each with a key, and Random can pick Neon', () => {
  assert.deepEqual([...CHOICES], ['city', 'island', 'suburbs', 'forest', 'neon', 'random']);
  assert.equal(CHOICE_NAMES.neon, 'Neon');
  CHOICES.forEach((_, i) => assert.equal(PRESSES[`Digit${i + 1}`], i));
  for (const [i, choice] of CHOICES.entries()) {
    const match = new Match(['a'], seeded(i + 2));
    match.vote('a', i);
    match.vote('a', CHOICES.length);
    assert.deepEqual(match.view('a').votes, { a: i }, 'and there is no seventh');
    while (match.phase === 'pick') match.tick();
    if (choice !== 'random') assert.equal(match.arena!.kind, choice);
  }
  const picked = new Set<string>();
  for (let seed = 1; seed < 80 && picked.size < MAP_KINDS.length; seed++) {
    const match = new Match(['a'], seeded(seed * 77));
    match.vote('a', CHOICES.indexOf('random'));
    while (match.phase === 'pick') match.tick();
    picked.add(match.arena!.kind);
  }
  assert.deepEqual([...picked].sort(), [...MAP_KINDS].sort());
  const option = manifest.testOptions!.find((o) => o.key === 'map')!;
  assert.deepEqual(option.choices.map((c) => c.value), ['vote', ...MAP_KINDS]);
  assert.match(manifest.controls!.map((c) => c.keys).join(), /1–6/);
});

// --- How it's drawn ---

const edgesIn = (world: World) => world.group.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh && o.name === 'neon edges');
/** How many glowing lines there are within `reach` of a spot. */
function linesNear(world: World, [x, y, z]: readonly number[], reach: number): number {
  let count = 0;
  for (const { geometry } of edgesIn(world)) {
    const [at, edge] = [geometry.getAttribute('position'), geometry.getAttribute('edge')];
    for (let i = 0; i < at.count; i += 4) {
      if (edge.getX(i) === 0) continue;
      if (Math.hypot((at.getX(i) + at.getX(i + 2)) / 2 - x!, (at.getY(i) + at.getY(i + 2)) / 2 - y!, (at.getZ(i) + at.getZ(i + 2)) / 2 - z!) < reach) count++;
    }
  }
  return count;
}

test('a building\'s edges break where rockets hit it, its sign goes dark, and a crate takes its edges with it', () => {
  const a = buildArena('neon', 5);
  const world = createWorld(a, LEVELS.low);
  const { box, index, side, y, u } = frontsOf(a)[3]!;
  const corner = [side > 0 === a.strip!.alongX ? box.x0 : box.x0, 2, box.z0] as const;
  const far = [box.x1, box.h, box.z1] as const;
  const before = [linesNear(world, corner, 1.5), linesNear(world, far, 2)] as const;
  assert.ok(before[0] >= 2 && before[1] >= 3);
  const hits: Hits = new Map();
  for (let i = 0; i < 2; i++) hitBuildings(a, hits, corner[0] - 0.05, corner[1], corner[2] + 0.1);
  const spots = unpackHits(packHits(hits)).get(index)!;
  world.strip(index, spots);
  assert.ok(linesNear(world, corner, 1) < before[0], 'broken');
  assert.equal(linesNear(world, far, 2), before[1], 'and the rest still glow');
  // And on its sign.
  const signs = world.group.children.find((o) => o.name === 'neon signs') as THREE.Mesh;
  const pulse = signs.geometry.getAttribute('pulse');
  const lit = () => Array.from({ length: pulse.count }, (_, i) => pulse.getY(i)).filter((n) => n === 1).length;
  const all = lit();
  assert.equal(all, frontsOf(a).length * 4);
  const v = side * (FRONTS - 0.05);
  for (let i = 0; i < 2; i++) hitBuildings(a, hits, ...(a.strip!.alongX ? [u, y, v] as const : [v, y, u] as const));
  world.strip(index, unpackHits(packHits(hits)).get(index)!);
  assert.equal(lit(), all - 4);

  const crate = a.boxes.findIndex((b) => b.look === 'crate');
  const { x, z } = middleOf(a.boxes[crate]!);
  const at = [x, (a.boxes[crate]!.y ?? 0) + 0.75, z];
  assert.ok(linesNear(world, at, 1.2) >= 12);
  const were = linesNear(world, at, 1.2);
  world.remove(crate);
  assert.equal(linesNear(world, at, 1.2), were - 12);
  disposeAll(world.group);
});

test('every level has the same glowing edges on the same things, and only High has the glow round them', () => {
  const a = buildArena('neon', 77);
  const counts = (['low', 'medium', 'high'] as const).map((level) => {
    const world = createWorld(a, LEVELS[level]);
    const halos = world.group.children.filter((o) => o.name === 'neon glow').length;
    world.follow(0, 0);
    assert.ok(world.group.children.some((o) => o.name === 'neon ground' && o.visible));
    let lights = 0;
    world.group.traverse((o) => { if (o instanceof THREE.Light && !(o instanceof THREE.HemisphereLight) && !(o instanceof THREE.DirectionalLight)) lights++; });
    assert.equal(lights, 0, 'none of it is a real light');
    const lines = edgesIn(world).reduce((sum, { geometry }) => sum + geometry.index!.count / 6, 0);
    disposeAll(world.group);
    return { lines, halos: halos > 0 };
  });
  assert.equal(new Set(counts.map((c) => c.lines)).size, 1);
  assert.deepEqual(counts.map((c) => c.halos), [false, false, true]);
});

test('the lines of the road and the creases of the land lie just over the ground as it is drawn', () => {
  const a = buildArena('neon', 5);
  const world = createWorld(a, LEVELS.low);
  const drawn = (x: number, z: number) => groundAt(a, x, z) + world.lies(x, z);
  const solid = (x: number, z: number) => a.boxes.map((b) => b.lean ?? b).some((b) => x > b.x0 - 1.7 && x < b.x1 + 1.7 && z > b.z0 - 1.7 && z < b.z1 + 1.7);
  let checked = 0;
  for (const { geometry } of edgesIn(world)) {
    const at = geometry.getAttribute('position');
    for (let i = 0; i < at.count; i += 2) {
      const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
      if (Math.max(Math.abs(x), Math.abs(z)) > HALF - 2 || solid(x, z)) continue;
      const over = y - drawn(x, z);
      assert.ok(over > 0.02 && over < 1.2, `a line is ${over} over the ground at ${x}, ${z}`);
      checked++;
    }
  }
  assert.ok(checked > 1500, `${checked}`);
  disposeAll(world.group);
});

test('people have a light rim there and nowhere else, signs pulse slowly, and its disguises are a crate and a palm', () => {
  const light = () => Math.max(...rimLight.value.toArray());
  for (const kind of ['neon', 'city', 'neon', 'forest'] as const) {
    const world = createWorld(buildArena(kind, 5), LEVELS.low);
    assert.equal(light() > 0.3, kind === 'neon', kind);
    disposeAll(world.group);
  }
  assert.ok(SIGN_PULSE.seconds >= 2 && SIGN_PULSE.by < 0.2);
  assert.deepEqual([...DISGUISES_ON.neon].sort(), ['crate', 'palm']);
  for (const a of maps) assert.ok(isFree(a, a.loot[0]!.x, a.loot[0]!.z, 1));
});
