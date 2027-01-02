import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import {
  buildArena, canSee, DISGUISES_ON, floorAt, groundAt, HALF, INLAND, MAP_KINDS, pushOut, raiseAt, raiseUnder, rayHit, RAISE, seeded, standAt, steepAt, trunkRadius,
} from '../src/arena.ts';
import type { Arena, Box, Hill, Look, MapKind } from '../src/arena.ts';
import { DISGUISES, propFor, STANDS_AS } from '../src/disguise.ts';
import { canCrack, layRubble, SUNK } from '../src/cracks.ts';
import { drawnAt, drawnRest, layDown, layRing, standLoot, standOn, standPad } from '../src/drape.ts';
import { STANDS } from '../src/ground.ts';
import type { GroundItem } from '../src/ground.ts';
import { axesOf, runFoot } from '../src/lean.ts';
import type { Rest } from '../src/lean.ts';
import { Match } from '../src/match.ts';
import { createChest, createLootBox, createPad, createPickup, createTargetMarker } from '../src/models.ts';
import { STEM_WIDE } from '../src/mushrooms.ts';
import { createFireflies } from '../src/night.ts';
import { findWay, isGrounded, JUMP, RADIUS, stepWalk } from '../src/physics.ts';
import type { Body } from '../src/physics.ts';
import { LEVELS } from '../src/quality.ts';
import { createWorld, disposeAll } from '../src/world.ts';
import type { World } from '../src/world.ts';

// The map's surfaces are painted on canvases, which there are none of here. Nothing looks at what's on them.
const nothing: unknown = new Proxy(() => {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : nothing), apply: () => nothing, set: () => true });
const pen = new Proxy({}, {
  get: (_, key) => (key === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : nothing),
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };

const SEEDS = [1, 5, 77, 1234];
/** Made-up hills for the flat maps: wide gentle ones, and a few as steep as the Island's. */
const LAND: Hill[] = [
  { x: 0, z: 10, r: 110, h: 4 }, { x: -120, z: -110, r: 90, h: 3 }, { x: 118, z: 120, r: 85, h: 3.5 },
  { x: 130, z: -115, r: 60, h: 8 }, { x: -125, z: 110, r: 50, h: 7 }, { x: 0, z: -150, r: 45, h: 6 },
];
/** Every map as it is, and the two flat ones with hills put under them. */
const maps: { name: string; a: Arena }[] = [
  ...MAP_KINDS.flatMap((kind) => SEEDS.map((seed) => ({ name: `${kind} ${seed}`, a: buildArena(kind, seed) }))),
  ...(['city', 'suburbs'] as const).flatMap((kind) => SEEDS.map((seed) => ({ name: `hilly ${kind} ${seed}`, a: buildArena(kind, seed, true, LAND) }))),
];
const middleOf = (b: Box) => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 });

/** What each of a map's lists holds. A new one has to go here, and its things in `STANDS`. */
const LISTS: Partial<Record<keyof Arena, (thing: never) => GroundItem>> = {
  boxes: (b: Box) => b.look, strips: (s: Arena['strips'][number]) => s.look, trees: () => 'tree', bushes: () => 'bush', trashcans: () => 'trashcan', gnomes: () => 'gnome',
  pickups: () => 'pickup', loot: () => 'loot', pads: () => 'pad', vehicles: () => 'vehicle',
};
/** What events and people put on the ground, by where it is in `State`. */
const PUT_DOWN: Record<string, GroundItem> = {
  drops: 'pickup', gifts: 'pickup', chest: 'chest', shrooms: 'mushroom', eggs: 'egg', cannonballs: 'marker', tentacles: 'marker', gnomes: 'gnome', vehicles: 'vehicle', night: 'glow', scorches: 'scorch', smashed: 'stump', cracked: 'rubble',
};
/** And everything else there is in it: things that walk or fly, things that happen, and numbers. */
const NOT_ON_IT = `phase at clock votes map limited players teams downs ups ride zone stormOff gone lootOpened unboxed broken rams crashes breakdowns honks props changes rockets bubbles catches bursts
  shots hits swings bonks booms outs ufos aliens lasers pops squatch bounces swipes shrugs pigeon flapped gusts gnomeSpots confetti ship looted disco lowGravity mushrooms munches boings shrunk tsunami
  washes kraken slams chickenRain chickens zoo animals bumps spooks cracks puffs slimes opened dances awards solo test singed`.split(/\s+/);

test('every kind of thing on the ground is on the shared rule', () => {
  for (const { name, a } of maps) {
    for (const [key, list] of Object.entries(a)) {
      if (!Array.isArray(list) || key === 'hills') continue;
      const kindOf = LISTS[key as keyof Arena];
      assert.ok(kindOf, `${name}: are the ${key} on the ground? If so, say in STANDS (ground.ts) how each stands, and here which it is`);
      for (const thing of list) assert.ok(STANDS[kindOf(thing as never)], `${name}: a ${kindOf(thing as never)} isn't in STANDS`);
    }
  }
  const match = new Match(['a', 'b'], seeded(3));
  for (const key of Object.keys(match.view('a'))) {
    if (NOT_ON_IT.includes(key)) continue;
    assert.ok(PUT_DOWN[key], `does \`${key}\` put anything on the ground? If so, say in STANDS (ground.ts) how it stands, and here which it is`);
    assert.ok(STANDS[PUT_DOWN[key]!]);
  }
  for (const kind of DISGUISES) assert.ok(STANDS[STANDS_AS[kind][0]], kind);
});

test('nothing is put at height 0 without asking how high the ground is', () => {
  const src = new URL('../src/', import.meta.url);
  for (const file of readdirSync(src).filter((f) => f.endsWith('.ts'))) {
    readFileSync(new URL(file, src), 'utf8').split('\n').forEach((line, i) => {
      // Somewhere on the map, not in a model: `x: spot.x, y: 0`, or `position.set(p.x, 0, p.z)`. The sea is at 0, and so is the foot of the zone's wall.
      const flat = /\bx: \w+\.x, (y: 0|z: [^,]+, y: 0)\b|position\.set\(\w+\.x, 0(\.\d+)?,/.test(line);
      assert.ok(!flat || /zoneWall/.test(line), `${file}:${i + 1} puts something at 0: ${line.trim()}`);
    });
  }
});

/** How far a foot is under the ground as it's drawn, or over it if it's less than 0: the least and the most, and how much deeper one side is than the other. */
function depthOf(ground: (x: number, z: number) => number, x: number, z: number, { y, up }: Rest, wide: number, deep: number, yaw: number, round: boolean) {
  const [ax, , az] = axesOf(up);
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const at = (u0: number, w0: number) => {
    const [u, w] = [u0 * cos + w0 * sin, w0 * cos - u0 * sin];
    return ground(x + ax[0] * u + az[0] * w, z + ax[2] * u + az[2] * w) - y - ax[1] * u - az[1] * w;
  };
  const n = 8;
  let [least, most] = [Infinity, -Infinity];
  const sides = [0, 0, 0, 0];
  for (let i = 0; i <= n; i++) for (let k = 0; k <= n; k++) {
    const [u, w] = [(i / n - 0.5) * wide, (k / n - 0.5) * deep];
    if (round && Math.hypot(u / wide, w / deep) > 0.5) continue;
    const d = at(u, w);
    [least, most] = [Math.min(least, d), Math.max(most, d)];
  }
  const k = round ? 0.35 : 0.5;
  for (let i = 0; i <= n; i++) {
    const t = (i / n - 0.5) * 2 * k;
    [[-k, t], [k, t], [t, -k], [t, k]].forEach(([u, w], side) => { sides[side]! += at(u! * wide, w! * deep) / (n + 1); });
  }
  return { least, most, uneven: Math.max(Math.abs(sides[0]! - sides[1]!), Math.abs(sides[2]! - sides[3]!)) };
}
const restOf = (thing: THREE.Object3D): Rest => ({ y: thing.position.y, up: new THREE.Vector3(0, 1, 0).applyQuaternion(thing.quaternion).toArray() });

/** Everything small that stands on a map, with how it's drawn standing there: what the map has, and what anyone or any event could put down. */
function* small(a: Arena): Generator<{ item: GroundItem; x: number; z: number; rest: Rest; wide: number; deep: number; yaw: number }> {
  const of = (item: GroundItem, x: number, z: number, yaw = 0, size = 0) => {
    const [wide, deep] = STANDS[item].foot ?? [size, size];
    return { item, x, z, rest: drawnRest(a, item, x, z, yaw, size), wide, deep, yaw };
  };
  for (const b of a.boxes) {
    if (STANDS[b.look].way !== 'leans') continue;
    const { x, z } = middleOf(b);
    yield { item: b.look, x, z, rest: { y: b.y! + raiseUnder(a, b.x0, b.x1, b.z0, b.z1)[0], up: b.lean?.up ?? [0, 1, 0] }, wide: b.x1 - b.x0, deep: b.z1 - b.z0, yaw: 0 };
  }
  for (const o of a.bushes) yield of('bush', o.x, o.z, o.yaw);
  for (const o of a.trashcans) yield of('trashcan', o.x, o.z, o.yaw);
  for (const o of a.gnomes) yield of('gnome', o.x, o.z, o.yaw);
  for (const o of a.pickups) yield of('pickup', o.x, o.z);
  for (const o of a.loot) {
    const { group } = createLootBox();
    standLoot({ group, near: group } as never, a, null, o);
    yield { ...of('loot', o.x, o.z, o.yaw), rest: restOf(group) };
  }
  for (const o of a.pads) {
    const pad = createPad(1.7);
    standPad(pad, a, null, o);
    yield { ...of('pad', o.x, o.z), rest: restOf(pad) };
  }
  // Round buildings that have been hit by enough rockets, here and there on them.
  for (const [index, b] of a.boxes.entries()) {
    if (!canCrack(b) || index % 4) continue;
    for (const { at: [x, y, z], up, yaw, size } of layRubble(a, index, 'AKgfKAgKffKg9Kf', 8)) yield { ...of('rubble', x, z, yaw), rest: { y: y - size[1] * SUNK, up } };
  }
  const random = seeded(a.seed);
  const chest = createChest();
  for (let i = 0; i < 60; i++) {
    const [x, z] = [(random() - 0.5) * 2 * 150, (random() - 0.5) * 2 * 150];
    if (Math.hypot(x, z) > INLAND - 4 && a.round || steepAt(a, x, z) > 0.4) continue;
    for (const kind of STEM_WIDE) yield of('mushroom', x, z, 0, kind * 2);
    standOn(chest, a, 'chest', x, z);
    yield { ...of('chest', x, z), rest: restOf(chest) };
  }
}

test('small things: no gap under any of them, and no side buried, on every map and on made-up hills', () => {
  const sloped = new Set<GroundItem>();
  for (const { name, a } of maps) {
    const drawn = (x: number, z: number) => groundAt(a, x, z) + raiseAt(a, x, z);
    for (const { item, x, z, rest, wide, deep, yaw } of small(a)) {
      const { round = false, roots = 0 } = STANDS[item];
      const { least, most, uneven } = depthOf(drawn, x, z, rest, wide, deep, yaw, round);
      const where = `${name}: a ${item} at ${x.toFixed(1)}, ${z.toFixed(1)}`;
      assert.ok(least + roots > -0.012, `${where} is ${(-least).toFixed(3)} off the ground`);
      assert.ok(uneven < 0.15, `${where} is ${uneven.toFixed(3)} deeper on one side`);
      // On the flat it's never further in than a sidewalk is over a road, or that is over the bare ground.
      if (a.hills.length === 0) assert.ok(most < 0.062 && rest.up[1] === 1, `${where} is ${most.toFixed(3)} deep`);
      if (rest.up[1] < 0.999) sloped.add(item);
    }
  }
  for (const item of Object.keys(STANDS) as GroundItem[]) {
    if (STANDS[item].way !== 'leans' || item === 'vehicle') continue;
    assert.ok(sloped.has(item), `no ${item} was on a slope, so nothing here checked that it leans`);
  }
});

test('buildings stand level on a foundation that goes into the ground all round, with nothing buried', () => {
  const sloped = new Set<Look>();
  for (const { name, a } of maps) {
    for (const b of a.boxes) {
      if (STANDS[b.look].way !== 'level') continue;
      let [low, high] = [Infinity, -Infinity];
      for (let i = 0; i <= 40; i++) for (const k of [0, 0.5, 1]) for (const [u, w] of [[i / 40, k], [k, i / 40]] as const) {
        const y = groundAt(a, b.x0 + (b.x1 - b.x0) * u, b.z0 + (b.z1 - b.z0) * w);
        [low, high] = [Math.min(low, y), Math.max(high, y)];
      }
      const where = `${name}: a ${b.look} at ${b.x0}, ${b.z0}`;
      assert.ok(b.y! >= high, `${where} is ${high - b.y!} deep`);
      assert.equal(b.lean, undefined);
      if (high - low < 1e-9) {
        // Or it's level under it, and not quite round it.
        assert.ok((b.foot ?? b.y!) <= low);
        continue;
      }
      assert.ok(b.foot! < low - 0.25, `${where} has a gap under it`);
      sloped.add(b.look);
    }
  }
  for (const look of Object.keys(STANDS) as Look[]) if (STANDS[look].way === 'level') assert.ok(sloped.has(look), `no ${look} was on a slope`);
});

test('fences and hedges follow the ground along their length', () => {
  const sloped = new Set<Look>();
  for (const { name, a } of maps) {
    for (const b of a.boxes) {
      if (STANDS[b.look].way !== 'along') continue;
      if (!b.run) {
        assert.equal(b.y, groundAt(a, b.x0, b.z0));
        continue;
      }
      const tall = b.look === 'fence' ? 1.25 : 1.2;
      assert.ok(Math.abs(b.run.tall - tall) < 1e-9);
      let [least, most, low, high] = [Infinity, -Infinity, Infinity, -Infinity];
      for (let i = 0; i <= 40; i++) for (const k of [0, 0.5, 1]) {
        const [x, z] = b.run.alongX ? [b.x0 + ((b.x1 - b.x0) * i) / 40, b.z0 + (b.z1 - b.z0) * k] : [b.x0 + (b.x1 - b.x0) * k, b.z0 + ((b.z1 - b.z0) * i) / 40];
        const [ground, foot] = [groundAt(a, x, z), runFoot(b, b.run, x, z)];
        [least, most] = [Math.min(least, ground - foot), Math.max(most, ground - foot)];
        [low, high] = [Math.min(low, foot), Math.max(high, foot)];
      }
      const where = `${name}: a ${b.look} at ${b.x0}, ${b.z0}`;
      assert.ok(least > 0, `${where} is ${-least} off the ground`);
      assert.ok(most < (b.look === 'hedge' ? 0.4 : 0.2), `${where} is ${most} deep`);
      assert.ok(b.y! <= low + 1e-9 && Math.abs(b.h - high - tall) < 1e-9);
      if (high - low > 0.3) sloped.add(b.look);
    }
  }
  assert.deepEqual([...sloped].sort(), ['fence', 'hedge']);
});

test('trees stand upright with their trunks down to the ground all round', () => {
  for (const { name, a } of maps) {
    for (const t of a.trees) {
      const { y, up } = standAt(a, 'tree', t.x, t.z, 0, trunkRadius(t));
      assert.equal(up[1], 1);
      const shown = drawnRest(a, 'tree', t.x, t.z, 0, trunkRadius(t)).y;
      for (let i = 0; i < 12; i++) {
        const [x, z] = [t.x + Math.sin(i * Math.PI / 6) * trunkRadius(t), t.z + Math.cos(i * Math.PI / 6) * trunkRadius(t)];
        assert.ok(y <= groundAt(a, x, z) + 0.01 && shown <= groundAt(a, x, z) + raiseAt(a, x, z) + 0.01, `${name}: a tree at ${t.x}, ${t.z} floats`);
      }
      assert.ok(t.y - y < 1, `${name}: a tree is ${t.y - y} deep`);
    }
  }
});

/** The ground's own mesh, or the flat sheet there is instead. */
const sheetOf = (world: World) => world.group.children.find((o): o is THREE.Mesh => o instanceof THREE.Mesh && /Ring|Plane/.test(o.geometry.type) && !!o.geometry.getAttribute('color'));
/** Maps with things to lie on: one of each kind, and the made-up ones. */
const laid = maps.filter(({ a }) => a.seed === 5);

test('roads, sidewalks, lawns and paint lie just over the ground everywhere, and paint just over the road', () => {
  const down = new THREE.Vector3(0, -1, 0);
  for (const { name, a } of laid) {
    if (a.strips.length === 0) continue;
    const world = createWorld(a, LEVELS.high);
    const sheet = sheetOf(world);
    // Neon's is in chunks, and says itself how high it's drawn.
    assert.equal(!!sheet, a.hills.length > 0 && a.kind !== 'neon');
    const ground = sheet ? drawnAt(sheet.geometry) : a.kind === 'neon' ? (x: number, z: number) => groundAt(a, x, z) + world.lies(x, z) : () => -0.02;
    const flat = world.group.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && !o.castShadow && o.geometry.getAttribute('position').count > 0 && o !== sheet
      && !(o.material as THREE.Material).transparent && o.userData.runs !== undefined);
    const random = seeded(8);
    let painted = 0;
    for (const s of a.strips) {
      for (let i = 0; i < (a.strips.length > 20 ? 4 : 40); i++) {
        // Half of them where there's paint, if it's a road.
        const long = s.x1 - s.x0 > s.z1 - s.z0;
        const [u, w] = [random(), s.look === 'road' && i % 2 ? 0.5 : random()];
        const [x, z] = long ? [s.x0 + (s.x1 - s.x0) * u, s.z0 + (s.z1 - s.z0) * w] : [s.x0 + (s.x1 - s.x0) * w, s.z0 + (s.z1 - s.z0) * u];
        const from = new THREE.Vector3(x, 30, z);
        const near = flat.filter((m) => {
          m.geometry.computeBoundingBox();
          const box = m.geometry.boundingBox!;
          return x >= box.min.x && x <= box.max.x && z >= box.min.z && z <= box.max.z;
        });
        const hits = new THREE.Raycaster(from, down).intersectObjects(near, false).map((h) => 30 - h.distance - ground(x, z)).filter((h) => h < 0.2);
        const top = Math.max(...hits);
        const paint = top > raiseAt(a, x, z) - (a.hills.length > 0 ? 0 : -0.02) + 0.01;
        if (paint) painted++;
        const over = raiseAt(a, x, z) + (a.hills.length > 0 ? 0 : 0.02);
        assert.ok(Math.abs(top - over - (paint ? 0.016 : 0)) < 0.0045, `${name}: at ${x}, ${z} a ${s.look} is ${top} over the ground, not ${over}`);
        if (a.hills.length > 0) assert.ok(top > 0.02, `${name}: a ${s.look} at ${x}, ${z}`);
        assert.equal(world.bumpMost(x, z), 0, 'and no rough ground pokes through it');
      }
    }
    // Neon's lines are glowing edges instead, which test/neon.test.ts looks at.
    if (a.kind !== 'neon' && a.strips.some((s) => s.look === 'road')) assert.ok(painted > 10, `${name}: ${painted}`);
    disposeAll(world.group);
  }
});

test('marks, rings and glows lie over everything that is drawn on the ground', () => {
  for (const { name, a } of laid) {
    const world = createWorld(a, LEVELS.low);
    const sheet = sheetOf(world);
    const ground = sheet ? drawnAt(sheet.geometry) : (x: number, z: number) => groundAt(a, x, z) + world.lies(x, z);
    const surface = (x: number, z: number) => ground(x, z) + raiseAt(a, x, z);
    const v = new THREE.Vector3();
    const check = (mesh: THREE.Mesh, what: string, most = 0.16) => {
      mesh.updateWorldMatrix(true, false);
      const position = mesh.geometry.getAttribute('position');
      for (let i = 0; i < position.count; i++) {
        v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
        const over = v.y - surface(v.x, v.z);
        assert.ok(over > 0.03 && over < most, `${name}: ${what} is ${over} over the ground at ${v.x}, ${v.z}`);
      }
    };
    const random = seeded(a.seed + 2);
    const marker = createTargetMarker(3);
    for (let i = 0; i < 60; i++) {
      const [x, z] = [(random() - 0.5) * 2 * 140, (random() - 0.5) * 2 * 140];
      layDown(marker, a, world, x, groundAt(a, x, z), z);
      for (const mesh of marker.group.children as THREE.Mesh[]) check(mesh, 'a marker', a.kind === 'neon' ? 0.4 : 0.3);
    }
    for (const p of a.pickups) {
      const model = createPickup('health');
      model.position.set(p.x, p.y + 1, p.z);
      layRing(model, a, world, p.x, p.y, p.z);
      check(model.getObjectByName('ring') as THREE.Mesh, 'a ring', 0.5);
    }
    for (const b of a.loot) {
      const model = createLootBox();
      standLoot(model, a, world, b);
      check(model.group.getObjectByName('ring') as THREE.Mesh, 'a loot box\'s ring', 0.25);
    }
    if (a.kind === 'forest') {
      const scene = new THREE.Scene();
      createFireflies(scene, a, world);
      check(scene.getObjectByName('glow') as THREE.Mesh, 'a glow', 0.4);
    }
    disposeAll(world.group);
  }
});

/** How far off the first thing drawn is that way, leaving out the ground, what lies on it and the grass. */
function seen(world: World, from: THREE.Vector3, way: THREE.Vector3, far: number): number | null {
  const meshes: THREE.Object3D[] = [];
  world.group.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh) || /^ground/.test(o.name) || /Ring|Plane|Circle/.test(o.geometry.type) || (o.material as THREE.Material).alphaTest > 0) return;
    if (!o.castShadow && !(o instanceof THREE.InstancedMesh)) return;
    const it: { boundingSphere: THREE.Sphere | null; computeBoundingSphere(): void } = o instanceof THREE.InstancedMesh ? o : o.geometry;
    if (!it.boundingSphere) it.computeBoundingSphere();
    if (it.boundingSphere!.center.distanceTo(from) < it.boundingSphere!.radius + far) meshes.push(o);
  });
  return new THREE.Raycaster(from, way, 0, far).intersectObjects(meshes, false)[0]?.distance ?? null;
}

test('on made-up hills what stops a shot is drawn right where it stops, down to the ground, at every level', () => {
  const tried: Partial<Record<Look, number>> = {};
  for (const kind of ['city', 'suburbs', 'island'] as MapKind[]) {
    const whole = buildArena(kind, 5, true, kind === 'island' ? [{ x: 0, z: 0, r: 154, h: 18 }] : LAND);
    const looks = [...new Set(whole.boxes.map((b) => b.look))].filter((look) => !['rock', 'crate', 'hut'].includes(look));
    // The steepest few of each.
    const some = looks.flatMap((look) => whole.boxes.filter((b) => b.look === look && (b.foot !== undefined || b.run || b.lean))
      .sort((p, q) => steepAt(whole, middleOf(q).x, middleOf(q).z) - steepAt(whole, middleOf(p).x, middleOf(p).z)).slice(0, 2));
    const a: Arena = { ...whole, boxes: some, trees: [], bushes: [], trashcans: [] };
    for (const level of ['low', 'medium', 'high'] as const) {
      const world = createWorld(a, LEVELS[level]);
      for (const b of some) {
        const { x, z } = middleOf(b);
        world.follow(x, z, b.y);
        for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          // Two places along each side, just over the ground there, and halfway up.
          for (const t of [-0.3, 0.2]) {
            const [ex, ez] = [x + nx * (b.x1 - b.x0) / 2 + nz * t * (b.x1 - b.x0), z + nz * (b.z1 - b.z0) / 2 + nx * t * (b.z1 - b.z0)];
            const ground = groundAt(a, ex + nx * 0.1, ez + nz * 0.1);
            // A car, a bench and a fence have room under them, in the middle of what's solid.
            const low = b.look === 'car' ? 0.5 : b.look === 'bench' ? 0.55 : b.look === 'fence' ? 0.3 : 0.1;
            for (const y of [ground + low, ground + (b.run?.tall ?? b.h - b.y!) * (b.look === 'bench' ? 0.92 : 0.4)]) {
              const from = new THREE.Vector3(ex + nx * 1.5, y, ez + nz * 1.5);
              const way = new THREE.Vector3(-nx, 0, -nz);
              const stop = rayHit(a, from.x, from.y, from.z, way.x, 0, way.z, 6, false);
              if (stop >= 6) continue;
              const sight = seen(world, from, way, 6);
              // A lighthouse is round, a car's corners are, and ledges and doorsteps stick out a little.
              const [near, far] = b.look === 'tower' ? [1, 1.6] : b.look === 'car' ? [0.15, 0.5] : ['building', 'house', 'shed', 'fountain'].includes(b.look) ? [0.75, 0.1] : [0.12, 0.12];
              assert.ok(sight !== null && sight > stop - near && sight < stop + far, `${kind} at ${level}: a ${b.look} at ${ex}, ${ez} stops a shot ${y - ground} up at ${stop} and is drawn at ${sight}`);
              tried[b.look] = (tried[b.look] ?? 0) + 1;
            }
          }
        }
        // And its top, from above.
        if (!b.run && !b.lean) continue;
        const top = rayHit(a, x + 0.01, b.h + 4, z + 0.01, 0, -1, 0, 20, false);
        const sight = seen(world, new THREE.Vector3(x + 0.01, b.h + 4, z + 0.01), new THREE.Vector3(0, -1, 0), 20);
        assert.ok(sight !== null && Math.abs(sight - top) < 0.15, `${kind} at ${level}: the top of a ${b.look} is at ${top} and drawn at ${sight}`);
      }
      disposeAll(world.group);
    }
  }
  for (const look of ['building', 'car', 'fountain', 'bench', 'house', 'shed', 'fence', 'hedge', 'tower'] as Look[]) assert.ok(tried[look]! >= 12, `${look}: ${tried[look]}`);
});

test('a fence on a slope can be hopped, walked along and hidden behind, as on the flat', () => {
  for (const { name, a } of maps) {
    for (const b of a.boxes.filter((o) => o.run).slice(0, 25)) {
      const run = b.run!;
      const { x, z } = middleOf(b);
      const alone = { ...a, boxes: [b], trees: [], pads: [] };
      const [sx, sz] = run.alongX ? [0, 1] : [1, 0];
      const foot = runFoot(b, run, x, z);
      // Cover low down, and nothing over its top.
      assert.ok(!canSee(alone, x + sx * 2, foot + 0.7, z + sz * 2, x - sx * 2, foot + 0.7, z - sz * 2));
      assert.ok(canSee(alone, x + sx, foot + run.tall + 0.3, z + sz, x - sx, foot + run.tall + 0.3, z - sz));
      // Walking into it stops you, and hopping gets you over.
      const body: Body = { x: x + sx * 3, y: 0, z: z + sz * 3, vy: 0 };
      body.y = groundAt(a, body.x, body.z);
      for (let i = 0; i < 40; i++) stepWalk(alone, body, -sx * 0.5, -sz * 0.5, 0.05, false);
      const gap = Math.abs(run.alongX ? body.z - z : body.x - x) - (run.alongX ? b.z1 - b.z0 : b.x1 - b.x0) / 2;
      assert.ok(Math.abs(gap - RADIUS) < 0.05, `${name}: stopped ${gap} from a ${b.look}`);
      for (let i = 0; i < 80; i++) {
        const { heading, hop } = findWay(alone, body, Math.atan2(-sx, -sz));
        if (hop && isGrounded(alone, body)) body.vy = JUMP;
        stepWalk(alone, body, Math.sin(heading) * 0.6, Math.cos(heading) * 0.6, 0.05, false);
      }
      assert.ok((run.alongX ? body.z - z : body.x - x) < -1, `${name}: never got over a ${b.look}`);
      // Along its top from one end to the other, never falling through.
      const ends = run.alongX ? [[b.x0 + 0.2, z], [b.x1 - 0.2, z]] as const : [[x, b.z0 + 0.2], [x, b.z1 - 0.2]] as const;
      const walker: Body = { x: ends[0][0], y: 0, z: ends[0][1], vy: 0 };
      walker.y = floorAt(alone, walker.x, walker.z, 99);
      for (let i = 0; i < 60; i++) {
        const far = Math.hypot(ends[1][0] - walker.x, ends[1][1] - walker.z);
        if (far < 0.15) break;
        const pace = Math.min(0.5, far / 0.45);
        stepWalk(alone, walker, ((ends[1][0] - walker.x) / far) * pace, ((ends[1][1] - walker.z) / far) * pace, 0.05, false);
        assert.ok(Math.abs(walker.y - runFoot(b, run, walker.x, walker.z) - run.tall) < 1e-6, `${name}: off the top of a ${b.look}`);
      }
      assert.ok(Math.hypot(ends[1][0] - walker.x, ends[1][1] - walker.z) < 0.15, `${name}: stuck on a ${b.look}`);
      assert.ok(!pushOut(alone, { ...walker }, RADIUS));
    }
  }
});

test('a disguise stands just as the real thing does, on every map and on made-up hills', () => {
  for (const { name, a } of maps) {
    for (const [kind, list] of [['bush', a.bushes], ['trashcan', a.trashcans], ['gnome', a.gnomes]] as const) {
      for (const o of list) {
        const prop = propFor(a, 1, kind, { ...o, y: groundAt(a, o.x, o.z) });
        const real = standAt(a, kind, o.x, o.z, o.yaw);
        assert.deepEqual([prop.y, prop.up ?? [0, 1, 0]], [real.y, [...real.up]], `${name}: a ${kind}`);
      }
    }
    for (const b of a.boxes.filter((o) => o.look === 'crate')) {
      const { x, z } = middleOf(b);
      const prop = propFor(a, 1, 'crate', { x, z, y: groundAt(a, x, z), yaw: 1 });
      assert.deepEqual([prop.y, prop.up], [b.y, b.lean?.up], `${name}: a crate`);
    }
    assert.ok(DISGUISES_ON[a.kind].length === 2);
  }
});

test('what is under something is found exactly, curbs and all', () => {
  const random = seeded(6);
  for (const { name, a } of maps.filter((m) => m.a.seed === 5)) {
    for (let i = 0; i < 300; i++) {
      const [x, z, w, d] = [(random() - 0.5) * 2 * (HALF - 8), (random() - 0.5) * 2 * (HALF - 8), random() * 12, random() * 12];
      const [least, most] = raiseUnder(a, x, x + w, z, z + d);
      let [low, high] = [Infinity, -Infinity];
      for (let n = 1; n < 24; n++) for (let k = 1; k < 24; k++) {
        const up = raiseAt(a, x + (w * n) / 24, z + (d * k) / 24);
        [low, high] = [Math.min(low, up), Math.max(high, up)];
      }
      // Looking here and there can miss a sliver, but never the other way.
      assert.ok(least <= low + 1e-12 && most >= high - 1e-12, `${name}: ${least} to ${most}, and ${low} to ${high}`);
      assert.ok(Math.abs(least - low) < 1e-9 || w < 4 || d < 4 || most - least < 0.07);
    }
  }
  assert.ok(RAISE.sidewalk > RAISE.road && RAISE.road > RAISE.lawn);
});
