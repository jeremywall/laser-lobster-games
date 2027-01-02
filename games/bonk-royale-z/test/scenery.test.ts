import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildArena, groundAt, MAP_KINDS, rayHit, trunkRadius } from '../src/arena.ts';
import type { Arena, Look, MapKind } from '../src/arena.ts';
import { SQUARE_FULL_RANGE, SQUARE_LIGHTER_RANGE, squareDetailAt, TREE_FULL_FADE, TREE_LIGHTER_FADE } from '../src/detail.ts';
import * as foliage from '../src/foliage.ts';
import { GOOD_NAMES, goodMesh, lootBody, lootLid, mushroomGills, padFrame, padMat } from '../src/goods.ts';
import { createLootBox, createMushroom, createPad, createPickup, detailPickup } from '../src/models.ts';
import { NEON } from '../src/neonlook.ts';
import { LEVELS } from '../src/quality.ts';
import { PROP_NAMES, propShape } from '../src/scenery.ts';
import type { Prop3D } from '../src/scenery.ts';
import { cost } from '../src/sculpt.ts';
import { SQUARE, squareOf } from '../src/squares.ts';
import { createWorld, disposeAll } from '../src/world.ts';
import type { World } from '../src/world.ts';

// The map's surfaces are painted on canvases, which there are none of here. Nothing looks at what's on them.
const nothing: unknown = new Proxy(() => {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : nothing), apply: () => nothing, set: () => true });
const pen = new Proxy({}, {
  get: (_, key) => (key === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : nothing),
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };

const SEED = 5;
const arenas = Object.fromEntries(MAP_KINDS.map((kind) => [kind, buildArena(kind, SEED)])) as Record<MapKind, Arena>;
/** Each map as it's drawn at each level, made once. */
const worlds = new Map<string, World>();
const worldOf = (kind: MapKind, level: keyof typeof LEVELS) => {
  const key = `${kind}/${level}`;
  if (!worlds.has(key)) worlds.set(key, createWorld(arenas[kind], LEVELS[level]));
  return worlds.get(key)!;
};
const triangles = (g: THREE.BufferGeometry) => {
  const all = (g.index ?? g.getAttribute('position')).count;
  return Math.min(all, g.drawRange.count) / 3;
};
/** What the whole map would draw if you could see all of it. */
function drawn(world: World) {
  const total = { triangles: 0, draws: 0 };
  world.group.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const count = o instanceof THREE.InstancedMesh ? o.count : 1;
    if (count === 0 || triangles(o.geometry) === 0) return;
    total.triangles += triangles(o.geometry) * count;
    total.draws++;
  });
  return total;
}

type Made = { solid: string; triangles: number; draws: number };
/** What Bonk Royale 1.55.0, which this game was copied from, made of seed 5's City and Suburbs, when they were flat: a fingerprint of the map, and what the whole of it takes to draw at Low. */
const FLAT: Record<'city' | 'suburbs', Made> = {
  city: { solid: '649abf821d930a14', triangles: 221362, draws: 244 },
  suburbs: { solid: 'a771241919b2a3c4', triangles: 505054, draws: 244 },
};
/**
 * And what this game makes of it now. The City and the Suburbs have had gentle rises since 1.13.0. The Island and the Forest are Z's own, since 1.7.0 gave them their big hills,
 * 1.12.1 the foundations under their huts and cabins, 1.12.2 crates, rocks and logs that lean with the slope, and 1.12.3 clearings
 * that are cut to match the ground under them. 1.19.0 dug the Forest's valleys. 1.13.0 left out 128 triangles at their edges with nothing to them.
 */
const BEFORE: Record<MapKind, Made> = {
  city: { solid: 'b74a70a420e3990b', triangles: 376350, draws: 257 },
  island: { solid: '6eeb7d08d282dfa3', triangles: 432676, draws: 127 },
  suburbs: { solid: '8f9c155f9cf30006', triangles: 671272, draws: 269 },
  forest: { solid: 'eca375f30483358b', triangles: 773274, draws: 186 },
  // New in 1.21.0.
  neon: { solid: '94386c9eaee97422', triangles: 315960, draws: 210 },
};
const fingerprint = (a: Arena) => createHash('sha256').update(JSON.stringify([a.boxes, a.trees, a.hills, a.pads, a.strips])).digest('hex').slice(0, 16);

test('the maps\' solid shapes are the same as before', () => {
  for (const kind of MAP_KINDS) assert.equal(fingerprint(arenas[kind]), BEFORE[kind].solid, kind);
});

test('without their rises the City and the Suburbs are just as they were when they were flat', () => {
  for (const kind of ['city', 'suburbs'] as const) {
    const a = buildArena(kind, SEED, true, []);
    const world = createWorld(a, LEVELS.low);
    assert.deepEqual({ solid: fingerprint(a), ...drawn(world) }, FLAT[kind]);
    disposeAll(world.group);
  }
});

test('at Low every map draws exactly what it did before, wherever you stand', () => {
  for (const kind of MAP_KINDS) {
    const world = worldOf(kind, 'low');
    // Before anyone has stood anywhere, nothing's left out for being in the fog.
    const { solid, ...before } = BEFORE[kind];
    assert.ok(solid);
    assert.deepEqual(drawn(world), before, kind);
    world.follow(40, 40);
    const here = drawn(world);
    world.group.traverse((o) => assert.ok(!(PROP_NAMES as string[]).includes(o.name), `${kind}: ${o.name}`));
    assert.ok(here.triangles <= before.triangles);
  }
});

test('close up High draws much more than Low, Medium something between, and turning quality down puts the simple map back', () => {
  for (const kind of MAP_KINDS) {
    const [low, medium, high] = (['low', 'medium', 'high'] as const).map((level) => {
      const world = worldOf(kind, level);
      world.follow(40, 40);
      let things = 0;
      world.group.traverseVisible((o) => { if (o instanceof THREE.InstancedMesh && o.name) things += triangles(o.geometry) * o.count; });
      return things;
    });
    assert.equal(low, 0);
    assert.ok(high! > medium! * 1.2 && medium! > 20000, `${kind}: ${high} against ${medium}`);
    const world = worldOf(kind, 'medium');
    world.setRung(LEVELS.low);
    world.follow(40, 40);
    // Neon's own sky, ground and glowing edges are the same at every level.
    world.group.traverseVisible((o) => assert.ok(!o.name || (kind === 'neon' && /^(neon|far) /.test(o.name)), `${kind}: ${o.name} is still drawn`));
    const plain = worldOf(kind, 'low');
    plain.follow(40, 40);
    assert.deepEqual(drawn(world), drawn(plain), kind);
    world.setRung(LEVELS.medium);
  }
});

/** The first thing you'd see looking this way, of what's drawn now, or null. */
function seen(world: World, from: THREE.Vector3, way: THREE.Vector3, far: number): number | null {
  const ray = new THREE.Raycaster(from, way, 0, far);
  const meshes: THREE.Object3D[] = [];
  world.group.traverseVisible((o) => { if (o instanceof THREE.Mesh) meshes.push(o); });
  const hits = ray.intersectObjects(meshes, false);
  return hits[0]?.distance ?? null;
}

test('the ground is drawn where it is, ridges, gullies and all, and shows through the fog up high', () => {
  const down = new THREE.Vector3(0, -1, 0);
  for (const kind of ['island', 'forest'] as const) {
    const a = arenas[kind];
    const world = worldOf(kind, 'low');
    const grounds = world.group.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh && /Ring|Plane/.test(o.geometry.type) && !!o.geometry.getAttribute('color'));
    assert.equal(grounds.length, 1, kind);
    assert.match((grounds[0]!.material as THREE.Material).customProgramCacheKey(), /hill/);
    let worst = 0;
    for (const h of a.hills.filter((o) => o.big)) {
      for (let i = 0; i < 40; i++) {
        const [angle, out] = [i * 2.4, Math.sqrt((i + 0.5) / 40) * h.r];
        const [x, z] = [h.x + Math.sin(angle) * out, h.z + Math.cos(angle) * out];
        const hit = new THREE.Raycaster(new THREE.Vector3(x, 60, z), down).intersectObject(grounds[0]!)[0];
        assert.ok(hit, kind);
        worst = Math.max(worst, Math.abs(60 - hit.distance - groundAt(a, x, z)));
      }
    }
    assert.ok(worst < 0.2, `${kind}: drawn ${worst.toFixed(2)} off`);
  }
});

test('whatever stops a shot is drawn, in every version, and right where the shot stops', () => {
  // How far what's drawn can be from the box it stands for: rocks and logs are round, and cars taper.
  const loose: Partial<Record<Look, number>> = { rock: 1.6, log: 0.2, car: 0.35, bench: 0.35, tower: 0.4, fence: 0.13 };
  const looks = new Set<string>();
  const versions = new Set<string>();
  for (const kind of MAP_KINDS) {
    const world = worldOf(kind, 'high');
    const a = arenas[kind];
    world.follow(30, 30);
    const near = (x: number, z: number) => Math.hypot(x - 30, z - 30) < 105;
    const tried: Record<string, number> = {};
    for (const b of a.boxes) {
      const [x, z] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
      if (!near(x, z)) continue;
      const version = squareDetailAt(LEVELS.high, awayFrom(30, 30, squareOf(x, z)));
      const key = `${b.look}/${version}`;
      if ((tried[key] = (tried[key] ?? 0) + 1) > 4) continue;
      const y = (b.y ?? 0) + (b.h - (b.y ?? 0)) * 0.45;
      // Straight at it from each side, a little off its middle, where a door or a gap between pickets might be. Rocks bulge out past their box.
      const off = b.look === 'rock' ? 1.8 : 0.9;
      for (const [ox, oz, dx, dz] of [[b.x0 - off, z + 0.12, 1, 0], [x + 0.12, b.z1 + off, 0, -1]] as const) {
        const stop = rayHit(a, ox, y, oz, dx, 0, dz, 3, false);
        // The sides of something that leans are somewhere near there.
        if (b.lean ? stop >= 3 : Math.abs(stop - off) > 1e-6) continue;
        const sight = seen(world, new THREE.Vector3(ox, y, oz), new THREE.Vector3(dx, 0, dz), 5);
        assert.ok(sight !== null, `${kind}: nothing's drawn at ${key}`);
        assert.ok(sight < stop + (loose[b.look] ?? 0.1), `${kind}: ${key} is drawn ${(sight - stop).toFixed(2)} behind where it stops a shot`);
        looks.add(b.look);
        versions.add(version);
      }
    }
    let trunks = 0;
    for (const t of a.trees) {
      if (!near(t.x, t.z) || trunks++ > 25) continue;
      const from = new THREE.Vector3(t.x - trunkRadius(t) - 0.8, t.y + 1.2, t.z);
      if (Math.abs(rayHit(a, from.x, from.y, from.z, 1, 0, 0, 2, false) - 0.8) > 1e-3) continue;
      const sight = seen(world, from, new THREE.Vector3(1, 0, 0), 3);
      assert.ok(sight !== null && Math.abs(sight - 0.8) < 0.32 * t.size, `${kind}: a ${t.kind} trunk is seen at ${sight}, and stops a shot at 0.8`);
    }
  }
  for (const look of ['building', 'house', 'shed', 'crate', 'rock', 'car', 'fence', 'hedge', 'hut', 'cabin', 'log', 'fountain', 'bench', 'cube', 'pyramid', 'wall']) assert.ok(looks.has(look), look);
  assert.deepEqual([...versions].sort(), ['full', 'lighter', 'simple']);
});

/** How far (x, z) is from the nearest edge of a square. */
function awayFrom(x: number, z: number, square: number): number {
  const across = Math.ceil(420 / SQUARE);
  const [cx, cz] = [((square % across) + 0.5) * SQUARE - 210, (Math.floor(square / across) + 0.5) * SQUARE - 210];
  return Math.hypot(Math.max(0, Math.abs(x - cx) - SQUARE / 2), Math.max(0, Math.abs(z - cz) - SQUARE / 2));
}

test('every thing on the map is drawn once: high poly or simple, never both and never neither', () => {
  for (const kind of MAP_KINDS) {
    const world = worldOf(kind, 'high');
    for (const [x, z] of [[30, 30], [-120, 60], [0, -150]] as const) {
      world.follow(x, z);
      const fine: Record<string, number> = {};
      // Trees go one by one: those between two versions are drawn as both, each in the pixels the other leaves out.
      let [simpleTrunks, trees] = [0, 0];
      world.group.traverseVisible((o) => {
        if (!(o instanceof THREE.InstancedMesh)) return;
        if (o.name) fine[o.name] = (fine[o.name] ?? 0) + o.count;
        if (/ tree (full|lighter) /.test(o.name)) trees += o.count;
      });
      // Anything past the fog isn't drawn, so count what's been left out of the simple trees instead.
      world.group.traverse((o) => {
        if (o instanceof THREE.InstancedMesh && !o.name && o.frustumCulled && (o.material as THREE.MeshStandardMaterial).color.getHex() === (kind === 'neon' ? NEON.trunk : 0x8a6a4e)) simpleTrunks += o.count;
      });
      const away = arenas[kind].trees.map((t) => Math.hypot(t.x - x, t.z - z));
      assert.equal(simpleTrunks, away.filter((far) => far > TREE_LIGHTER_FADE[0] - 0.5).length, `${kind}: simple trees`);
      const both = away.filter((far) => far > TREE_FULL_FADE[0] && far < TREE_FULL_FADE[1]).length;
      assert.equal(trees, away.filter((far) => far < TREE_LIGHTER_FADE[1]).length + both, `${kind}: high-poly trees`);
      const upClose = (b: { x0: number; x1: number; z0: number; z1: number }) => squareDetailAt(LEVELS.high, awayFrom(x, z, squareOf((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2))) !== 'simple';
      const close = (look: Look) => arenas[kind].boxes.filter((b) => b.look === look && !b.run && upClose(b)).length;
      // On a slope a fence goes down in pieces.
      const pieces = arenas[kind].boxes.flatMap((b) => {
        const steps = b.look === 'fence' && b.run ? b.run.feet.length - 1 : 0;
        return Array.from({ length: steps }, (_, i) => ({ ...b, z0: b.z0 + ((b.z1 - b.z0) * i) / steps, z1: b.z0 + ((b.z1 - b.z0) * (i + 1)) / steps }));
      }).filter(upClose).length;
      assert.ok((fine.fencePiece ?? 0) >= pieces, `${kind}: ${fine.fencePiece ?? 0} of ${pieces} pieces of fence`);
      for (const [look, name] of [['crate', 'crate'], ['car', 'car'], ['fence', 'fence'], ['log', 'log'], ['bench', 'bench'], ['house', 'houseWalls'], ['cabin', 'cabinWalls'], ['hut', 'hutTrim'], ['hedge', 'hedge'], ['cube', 'neonCube'], ['wall', 'neonWall'], ['pyramid', 'neonPyramid']] as const) {
        // Squares that were just left hold on a bit longer, so there can be a few more.
        assert.ok((fine[name] ?? 0) >= close(look), `${kind}: ${fine[name] ?? 0} of ${close(look)} ${look}`);
      }
    }
  }
});

test('squares near you are full, then lighter, then simple, and far up everything is simple', () => {
  assert.equal(squareDetailAt(LEVELS.high, 0), 'full');
  assert.equal(squareDetailAt(LEVELS.high, SQUARE_FULL_RANGE + 1), 'lighter');
  assert.equal(squareDetailAt(LEVELS.high, SQUARE_LIGHTER_RANGE + 1), 'simple');
  assert.equal(squareDetailAt(LEVELS.high, SQUARE_LIGHTER_RANGE + 1, 'lighter'), 'lighter', 'it holds on a little');
  assert.equal(squareDetailAt(LEVELS.medium, 0), 'lighter');
  assert.equal(squareDetailAt(LEVELS.low, 0), 'simple');
  const world = worldOf('suburbs', 'high');
  world.follow(0, 0, 65);
  world.group.traverseVisible((o) => assert.ok(!o.name, `${o.name} is drawn from the pigeon`));
});

/** How big each thing is on the map: half its width, its height, half its depth. */
const SIZES: Partial<Record<Prop3D, [number, number, number]>> = {
  crate: [0.75, 1.5, 0.75], fence: [0.15, 1.25, 5], bench: [1.5, 0.6, 0.4], log: [3, 0.9, 0.45], car: [1.1, 1.5, 2.3], trashcan: [0.42, 1.15, 0.42],
  houseWalls: [5, 6.6, 5], houseRoof: [5.6, 6.6, 5.6], cabinWalls: [4, 4, 3], cabinRoof: [4.7, 6.2, 3.7], hutTrim: [3.9, 6, 3.9], shedTrim: [1.7, 2.55, 1.7], fountainTrim: [2.5, 1, 2.5], neonCube: [0.5, 1, 0.5], neonWall: [0.5, 1, 0.5], neonPyramid: [0.5, 2.55, 0.5],
};

test('every prop has a full and a lighter version, about the size of what it stands for', () => {
  for (const name of PROP_NAMES) {
    const [full, lighter] = [propShape(name, true), propShape(name, false)];
    assert.ok(triangles(full) >= triangles(lighter) * 1.2, `${name}: ${triangles(full)} against ${triangles(lighter)}`);
    const size = SIZES[name];
    for (const g of size ? [full, lighter] : []) {
      g.computeBoundingBox();
      const { min, max } = g.boundingBox!;
      // Steps stick out the furthest: up to 0.2 high and thin rails, so nobody could hide behind them.
      const spare = name === 'houseWalls' || name === 'cabinWalls' || name === 'hutTrim' ? 0.8 : 0.2;
      for (const [k, half] of [[0, size![0]], [2, size![2]]] as const) {
        assert.ok(Math.max(-min.getComponent(k), max.getComponent(k)) < half + spare, `${name} sticks out ${max.getComponent(k)} of ${half}`);
        assert.ok(max.getComponent(k) > half - 0.15, `${name} only reaches ${max.getComponent(k)} of ${half}`);
      }
      assert.ok(min.y > -0.35, `${name} goes down to ${min.y}`);
      // Only thin things reach up past the top: an aerial, a stovepipe, chimney pots.
      assert.ok(max.y < size![1] + 0.85, `${name} reaches up to ${max.y} of ${size![1]}`);
    }
  }
});

test('bushes and hedges keep the outline of the simple ones', () => {
  const box = (g: THREE.BufferGeometry) => {
    g.computeBoundingBox();
    return g.boundingBox!;
  };
  for (const fine of [true, false]) {
    const bush = box(foliage.bushTop(fine));
    assert.ok(bush.max.x > 0.8 && bush.max.x < 1.12 && bush.max.y > 1.1 && bush.max.y < 1.42);
    const hedge = box(foliage.hedgeTop([4, 1.2, 1], fine));
    assert.ok(hedge.max.x >= 1.95 && hedge.max.x < 2.35 && hedge.max.z >= 0.46 && hedge.max.z < 0.8 && hedge.max.y < 1.5);
  }
});

/** What each pickup took to draw in Bonk Royale 1.55.0, without its ring: triangles. */
const GOODS_BEFORE: Record<string, number> = {
  health: 48, shield: 360, armor: 48, gift: 972, ammo: 288, bigammo: 528, bush: 4224, tree: 2484, gnome: 3316, crate: 2388, trashcan: 2916, palm: 5208, loot: 2532, pad: 640, shroom: 908,
};

test('pickups, loot boxes, pads and mushrooms have three versions, and Low draws no more than before', () => {
  for (const kind of GOOD_NAMES) {
    const pickup = createPickup(kind, 'simple');
    const item = pickup.getObjectByName('item')!;
    assert.ok(cost(item).triangles <= GOODS_BEFORE[kind]!, `${kind}: ${cost(item).triangles}`);
    const before = new THREE.Box3().setFromObject(item, true).getSize(new THREE.Vector3());
    const count = (['full', 'lighter'] as const).map((version) => {
      detailPickup(pickup, version);
      assert.equal(cost(item).draws, 1, `${kind} is one draw`);
      const size = new THREE.Box3().setFromObject(goodMesh(kind, version), true).getSize(new THREE.Vector3());
      for (const axis of ['x', 'y', 'z'] as const) assert.ok(Math.abs(size[axis] - before[axis]) < 0.3, `${kind} is ${size[axis]} across ${axis}, was ${before[axis]}`);
      return cost(item).triangles;
    });
    assert.ok(count[0]! > count[1]! * 1.8, `${kind}: ${count}`);
    detailPickup(pickup, 'simple');
    assert.ok(cost(item).triangles <= GOODS_BEFORE[kind]!, `${kind} goes back`);
  }
  for (const [name, make, before] of [
    ['loot', (v: 'full' | 'lighter' | 'simple') => createLootBox(v).near, GOODS_BEFORE.loot!],
    ['pad', (v: 'full' | 'lighter' | 'simple') => createPad(1.7, v), GOODS_BEFORE.pad!],
    ['shroom', (v: 'full' | 'lighter' | 'simple') => createMushroom(true, 0xff4d6d, 2, 1.45, v).group, GOODS_BEFORE.shroom!],
  ] as const) {
    const [full, lighter, simple] = (['full', 'lighter', 'simple'] as const).map((v) => cost(make(v)).triangles);
    assert.ok(simple! <= before && full! > lighter! * 1.8 && lighter! > simple!, `${name}: ${full}, ${lighter}, ${simple} (${before} before)`);
  }
  for (const part of [lootBody, lootLid, (v: 'full') => padFrame(1.7, v), (v: 'full') => padMat(1.7, v), mushroomGills]) assert.ok(triangles(part('full').geometry) > 1000);
});
