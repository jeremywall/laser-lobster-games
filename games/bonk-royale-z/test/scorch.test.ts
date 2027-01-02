import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildArena, groundAt, HALF, isInside, MAP_KINDS, raiseUnder, rayHit, seeded, SHORE, steepAt } from '../src/arena.ts';
import type { Arena } from '../src/arena.ts';
import { drawnAt } from '../src/drape.ts';
import { Match } from '../src/match.ts';
import { LEVELS } from '../src/quality.ts';
import type { Level } from '../src/quality.ts';
import { layScorch, mostCorners, mostTriangles, SCORCH_MOST, SCORCH_NEAR, SCORCH_SIZE, scorchOn, sideOf } from '../src/scorch.ts';
import type { Laid, Scorch } from '../src/scorch.ts';
import { BITS_AT, createScorches, SCORCH_CELLS, SCORCH_FADE, SCORCH_FADING, SCORCH_LOOKS, SCORCHES_AT, scorchPicture } from '../src/scorches.ts';
import { createWorld, disposeAll } from '../src/world.ts';
import { giveGuns } from './guns.ts';
import { WEAPONS } from '../src/shared.ts';

// The map's surfaces are painted on canvases, which there are none of here. Nothing looks at what's on them.
const nothing: unknown = new Proxy(() => {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : nothing), apply: () => nothing, set: () => true });
const pen = new Proxy({}, {
  get: (_, key) => (key === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : nothing),
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };

const LEVEL_NAMES = ['low', 'medium', 'high'] as const;
const FLAT_LAND = { lies: () => 0, rockOf: () => ({ turn: 0, reach: () => 1 }), painted: '' };
const maps = MAP_KINDS.flatMap((kind) => [5, 77].map((seed) => buildArena(kind, seed)));
const nameOf = (a: Arena) => `${a.kind} ${a.seed}`;

/** Rockets fired every way from all over a map: where each goes off, and which way it was going. */
function* rockets(a: Arena, count: number, seed = 1): Generator<{ at: [number, number, number]; way: [number, number, number] }> {
  const random = seeded(a.seed * 31 + seed);
  for (let made = 0; made < count;) {
    const [x, z] = [(random() - 0.5) * 2 * (HALF - 12), (random() - 0.5) * 2 * (HALF - 12)];
    if (!isInside(a, x, z, 8)) continue;
    const from = [x, groundAt(a, x, z) + 1 + random() * 9, z] as const;
    // Not from inside something.
    if (a.boxes.some((b) => { const r = b.lean ?? b.roof ?? b; return x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1; })) continue;
    const [yaw, pitch] = [random() * Math.PI * 2, (random() - 0.6) * 1.4];
    const way: [number, number, number] = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
    const far = rayHit(a, ...from, ...way, 60);
    if (far >= 60) continue;
    made++;
    yield { at: from.map((n, k) => n + way[k]! * far) as [number, number, number], way };
  }
}
/** Every corner of a mark, and spots all over each of its triangles. */
function* spotsOf({ at, triangles }: Pick<Laid, 'at' | 'triangles'>): Generator<[number, number, number]> {
  const corner = (i: number) => at.slice(i * 3, i * 3 + 3);
  for (let i = 0; i < triangles.length; i += 3) {
    const [p, q, r] = [corner(triangles[i]!), corner(triangles[i + 1]!), corner(triangles[i + 2]!)];
    for (const [u, v] of [[1, 0], [0, 1], [0, 0], [0.5, 0.5], [0.5, 0], [0, 0.5], [1 / 3, 1 / 3]] as const) yield [0, 1, 2].map((k) => p[k]! * u + q[k]! * v + r[k]! * (1 - u - v)) as [number, number, number];
  }
}

test('a rocket marks the very thing it hit, on every kind of thing there is', () => {
  const hit = new Map<string, number>();
  for (const a of maps) {
    for (const { at, way } of rockets(a, 700)) {
      const what = scorchOn(a, ...at);
      if (what === null) {
        // Only the sea and the water in a fountain have nothing to mark.
        const wet = (a.round && Math.hypot(at[0], at[2]) > SHORE + 3) || a.boxes.some((b) => b.look === 'fountain' && at[0] > b.x0 && at[0] < b.x1 && at[2] > b.z0 && at[2] < b.z1);
        assert.ok(wet, `${nameOf(a)}: no mark at ${at}`);
        continue;
      }
      const side = sideOf(a, [1, ...at, what])!;
      assert.ok(side.gap(...at) < SCORCH_NEAR);
      const box = a.boxes[Math.floor((what - 1) / 16)];
      const name = what === 0 ? 'ground' : what < 0 ? 'tree' : box!.look;
      hit.set(name, (hit.get(name) ?? 0) + 1);
      const laid = layScorch(a, [1, ...at, what], 8)!;
      assert.ok(laid.triangles.length > 0, `${nameOf(a)}: nothing to see on a ${name} at ${at}`);
      assert.ok(Math.max(...laid.facing) <= 1 + 1e-9 && Math.abs(Math.hypot(...laid.facing) - 1) < 1e-9);
      // It faces back the way the rocket came, unless it only clipped a corner of something rounder or lower than what stops it.
      if (!['rock', 'log', 'tower', 'tree', 'car'].includes(name)) {
        const back = laid.facing[0] * way[0] + laid.facing[1] * way[1] + laid.facing[2] * way[2];
        assert.ok(back < 0.25, `${nameOf(a)}: a mark on the far side of a ${name} at ${at} (${back})`);
      }
    }
  }
  for (const name of ['ground', 'tree', 'building', 'house', 'shed', 'crate', 'rock', 'car', 'fence', 'hedge', 'hut', 'cabin', 'log', 'fountain']) assert.ok((hit.get(name) ?? 0) > 0, `${name}: ${hit.get(name)}`);
});

test('marks lie on what they are on: none floats, and none hangs over an edge', () => {
  let tried = 0;
  for (const a of maps) {
    for (const { at } of rockets(a, 500, 2)) {
      const what = scorchOn(a, ...at);
      if (what === null || what <= 0) continue;
      const look = a.boxes[Math.floor((what - 1) / 16)]!.look;
      // What's drawn of these isn't the box that stops a rocket, so their marks aren't on that either.
      if (['rock', 'log', 'tower', 'car'].includes(look)) continue;
      const laid = layScorch(a, [3, ...at, what], 8)!;
      const middle = [0, 1, 2].map((k) => [...spotsOf(laid)].reduce((sum, p) => sum + p[k]!, 0) / [...spotsOf(laid)].length);
      for (const spot of spotsOf(laid)) {
        // Just in from its edge, and then straight at the surface from half a unit off it.
        const [x, y, z] = spot.map((n, k) => n + (middle[k]! - n) * 0.02) as [number, number, number];
        const [ox, oy, oz] = laid.facing;
        const from = [x + ox * 0.5, y + oy * 0.5, z + oz * 0.5] as const;
        const gone = rayHit(a, ...from, -ox, -oy, -oz, 2, false);
        // Something else can be in the way first, like a fence against a wall. A shed's roof is a slab on top, and a bit wider.
        assert.ok(gone < (look === 'shed' ? 0.7 : 0.53) || (look === 'shed' && oy > 0.9), `${nameOf(a)}: a mark on a ${look} is ${gone - 0.5} off it at ${x}, ${y}, ${z}`);
        assert.ok(y >= groundAt(a, x, z) - 0.15, `${nameOf(a)}: under the ground on a ${look}`);
        tried++;
      }
    }
  }
  assert.ok(tried > 5000, `${tried}`);
});

test('on the ground a mark follows the slope, with none of it under the ground', () => {
  let steepest = 0;
  // Neon's creases are sharper than any other ground, so a mark across one is a little higher over it.
  for (const a of maps) {
    const random = seeded(a.seed);
    for (let i = 0; i < 150; i++) {
      const hill = a.hills[i % a.hills.length]!;
      const [turn, out] = [random() * Math.PI * 2, random() * hill.r * 0.8];
      const [x, z] = [hill.x + Math.sin(turn) * out, hill.z + Math.cos(turn) * out];
      const y = groundAt(a, x, z);
      steepest = Math.max(steepest, steepAt(a, x, z));
      const raise = raiseUnder(a, x - 2.1, x + 2.1, z - 2.1, z + 2.1)[1];
      for (const cells of [6, 8]) {
        const laid = layScorch(a, [1, x, y, z, 0], cells)!;
        for (const [px, py, pz] of spotsOf(laid)) {
          const over = py - raise - groundAt(a, px, pz);
          assert.ok(over > 0 && over < (a.kind === 'neon' ? 0.16 : 0.12), `${nameOf(a)}: ${over} over the ground at ${px}, ${pz}`);
        }
        // It's as big along a slope as on the flat.
        const first = new THREE.Vector3(...laid.at.slice(0, 3));
        const across = first.distanceTo(new THREE.Vector3(...laid.at.slice(cells * 3, cells * 3 + 3)));
        assert.ok(Math.abs(across / (SCORCH_SIZE.ground * 2) - 1) < 0.2, `${across} across`);
      }
    }
  }
  assert.ok(steepest > 0.5, `${steepest}`);
});

test('nor under the ground as it is drawn, folds and rough ground and all', () => {
  for (const a of maps.filter((m) => m.seed === 5 && (m.kind === 'forest' || m.kind === 'island'))) {
    for (const level of ['low', 'high'] as const) {
      const world = createWorld(a, LEVELS[level]);
      const mesh = world.group.children.find((o): o is THREE.Mesh => o instanceof THREE.Mesh && /Ring|Plane/.test(o.geometry.type) && !!o.geometry.getAttribute('color'))!;
      const plain = drawnAt(mesh.geometry);
      const random = seeded(4);
      let rough = 0;
      for (let i = 0; i < 80; i++) {
        const hill = a.hills.filter((h) => h.big)[i % 3]!;
        const [turn, out] = [random() * Math.PI * 2, random() * hill.r * 0.7];
        const [x, z] = [hill.x + Math.sin(turn) * out, hill.z + Math.cos(turn) * out];
        world.follow(x, z, groundAt(a, x, z));
        const laid = layScorch(a, [1, x, groundAt(a, x, z), z, 0], SCORCH_CELLS[level], world)!;
        for (const [px, py, pz] of spotsOf(laid)) {
          const drawn = level === 'low' ? plain(px, pz) : groundAt(a, px, pz) + world.bump(px, pz);
          rough = Math.max(rough, Math.abs(drawn - groundAt(a, px, pz)));
          // What pokes up between two corners is less than how much nearer it's drawn.
          assert.ok(py - drawn > -laid.stands, `${nameOf(a)} at ${level}: ${py - drawn} at ${px}, ${pz}`);
          assert.ok(py - drawn < 0.3, `${nameOf(a)} at ${level}: floats ${py - drawn} at ${px}, ${pz}`);
        }
        for (let k = 0; k < laid.at.length; k += 3) {
          const [px, py, pz] = laid.at.slice(k, k + 3) as [number, number, number];
          assert.ok(py > groundAt(a, px, pz) + world.lies(px, pz), 'every corner is over it');
        }
      }
      assert.ok(rough > 0.05, `${rough}`);
      disposeAll(world.group);
    }
  }
});

test('on a rock a mark is on the rock as it is drawn, turned and lumpy, in each version', () => {
  const a = maps.find((m) => m.kind === 'island' && m.seed === 5)!;
  for (const level of ['low', 'high'] as const) {
    const world = createWorld(a, LEVELS[level]);
    let tried = 0;
    a.boxes.forEach((b, i) => {
      if (b.look !== 'rock' || tried >= 12) return;
      tried++;
      const [mx, mz] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
      world.follow(mx, mz, b.y);
      const meshes: THREE.Object3D[] = [];
      world.group.traverseVisible((o) => { if (o instanceof THREE.Mesh && !/Plane|Ring|Circle/.test(o.geometry.type) && o.name !== 'ground' && (level === 'low' || /^rock/.test(o.name))) meshes.push(o); });
      const from = [b.x1 + 1, (b.y! + b.h) / 2, b.z1 + 1] as const;
      const way = [-1, 0, -1].map((n) => n / Math.SQRT2) as [number, number, number];
      const far = rayHit(a, ...from, ...way, 9);
      const at = from.map((n, k) => n + way[k]! * far) as [number, number, number];
      const laid = layScorch(a, [1, ...at, 1 + i * 16], 8, world)!;
      for (let k = 0; k < laid.at.length; k += 15) {
        const spot = new THREE.Vector3(...laid.at.slice(k, k + 3));
        if (spot.y < groundAt(a, spot.x, spot.z) + 0.1) continue;
        const out = spot.clone().sub(new THREE.Vector3(b.lean?.x ?? mx, (b.y ?? 0) + (b.h - (b.y ?? 0)) * 0.42, b.lean?.z ?? mz)).normalize();
        const hit = new THREE.Raycaster(spot.clone().addScaledVector(out, 1), out.negate(), 0, 3).intersectObjects(meshes, false)[0];
        assert.ok(hit && Math.abs(hit.distance - 1) < 0.16, `${level}: ${hit && hit.distance - 1} off a rock`);
      }
    });
    assert.ok(tried > 8);
    disposeAll(world.group);
  }
});

/** A fight with everyone holding an RPG, and nothing solid on the map unless a test puts it there. */
function fight(ids: string[], seed = 7) {
  const match = new Match(ids, seeded(1));
  match.useMap('city', seed);
  for (const at of ['ufoAt', 'squatchAt', 'pigeonAt', 'chickenAt', 'zooAt', 'discoAt', 'lowGravityAt'] as const) match[at] = Infinity;
  Object.assign(match.arena!, { boxes: [], trees: [], hills: [], pickups: [], pads: [], loot: [], vehicles: [] });
  match.vehicles = [];
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  giveGuns(match.players);
  match.players.forEach((p, i) => Object.assign(p, { x: i * 50, z: -100, y: 0, vy: 0, gliding: false, past: [], weapon: WEAPONS.indexOf('rpg') }));
  return match;
}
/** Sends a rocket off from here, and waits for it to go off. */
function send(match: Match, from: [number, number, number], way: [number, number, number], lasts = 5) {
  const before = match.rockets.length;
  match.rockets.push({ id: 9000, owner: 'a', x: from[0], y: from[1], z: from[2], vx: way[0] * 45, vy: way[1] * 45, vz: way[2] * 45, until: match.now + lasts });
  for (let i = 0; i < 200 && match.rockets.length > before; i++) match.tick();
  assert.equal(match.rockets.length, before);
}
const DOWN: [number, number, number] = [0, -1, 0];

test('a rocket in the air or that hits only a person leaves no mark, unless the ground or a wall is close', () => {
  const match = fight(['a', 'b', 'c']);
  const marks = () => match.view('a').scorches;
  assert.deepEqual(marks(), []);
  send(match, [0, 20, 0], [0, 1, 0], 0.5);
  assert.equal(marks().length, 0, 'it went off in the air');
  const b = match.players[1]!;
  Object.assign(b, { x: 0, z: 0, y: 0 });
  send(match, [0, 1.3, -8], [0, 0, 1]);
  assert.ok(match.view('a').players[1]!.hp < 100 && marks().length === 0, 'it hit someone in the chest');
  b.hp = 100;
  send(match, [0, 0.4, -8], [0, 0, 1]);
  assert.deepEqual(marks().map((m) => m[4]), [0], 'and here in the shins, so it marked the ground');
  // Someone right beside a wall.
  match.arena!.boxes.push({ x0: 0.75, x1: 4, z0: -3, z1: 3, h: 6, look: 'building', tint: 0 });
  b.hp = 100;
  send(match, [0, 1.4, -8], [0, 0, 1]);
  assert.equal(marks().length, 2);
  assert.ok(marks()[1]![4] > 0, 'on the wall');
  // The pirates' cannonballs, and eggs, aren't rockets.
  assert.ok(marks().every((m) => m.length === 5));
});

test('the server keeps the newest marks, sends everyone the same, and starts each match with none', () => {
  const match = fight(['a', 'b']);
  for (let i = 0; i < SCORCH_MOST + 9; i++) {
    send(match, [-150 + (i % 20) * 6, 6, Math.floor(i / 20) * 6], DOWN);
    match.players.forEach((p) => { p.hp = 100; });
  }
  const { scorches } = match.view('a');
  assert.equal(scorches.length, SCORCH_MOST);
  assert.deepEqual(scorches.map((m) => m[0]), Array.from({ length: SCORCH_MOST }, (_, i) => i + 10), 'oldest first');
  assert.deepEqual(match.view('b').scorches, scorches);
  // All of them together aren't much to send.
  assert.ok(JSON.stringify(scorches).length < 2000, `${JSON.stringify(scorches).length}`);
  assert.deepEqual(new Match(['a', 'b'], seeded(1)).view('a').scorches, []);
});

/** `count` marks all over a map. */
function marksOn(a: Arena, count: number): Scorch[] {
  const list: Scorch[] = [];
  for (const { at } of rockets(a, count * 2, 5)) {
    const spot = at.map((n) => Math.round(n * 100) / 100) as [number, number, number];
    const what = scorchOn(a, ...at);
    if (what !== null && list.length < count) list.push([list.length + 1, ...spot, what]);
  }
  assert.equal(list.length, count);
  return list;
}
/** Where every corner of every triangle drawn is, in turn. */
function drawn({ marks }: ReturnType<typeof createScorches>): number[] {
  const [position, index] = [marks.geometry.getAttribute('position'), marks.geometry.index!];
  return Array.from({ length: marks.geometry.drawRange.count }, (_, i) => index.getX(i)).flatMap((i) => [position.getX(i), position.getY(i), position.getZ(i)]);
}

test('no more marks than the level has: past it the oldest fades out, in one draw all the while', () => {
  const a = maps[0]!;
  const all = marksOn(a, SCORCH_MOST);
  const most: Record<Level, number> = { low: 12, medium: 30, high: 60 };
  assert.deepEqual(SCORCHES_AT, most);
  for (const level of LEVEL_NAMES) {
    const scorches = createScorches(new THREE.Scene(), level);
    scorches.show([], a, FLAT_LAND);
    for (let i = 1; i <= all.length; i++) {
      scorches.show(all.slice(0, i), a, FLAT_LAND);
      scorches.update(0.01);
      const now = scorches.counts();
      assert.equal(now.marks, Math.min(i, most[level]));
      assert.ok(now.fading <= SCORCH_FADING && now.draws === 1);
      assert.ok(now.triangles <= (now.marks + now.fading) * mostTriangles(SCORCH_CELLS[level]));
      assert.equal(scorches.marks.geometry.drawRange.count, now.triangles * 3);
    }
    // And one that the server's forgotten goes the same way.
    if (level === 'high') scorches.show([...all.slice(1), [61, ...all[0]!.slice(1)] as unknown as Scorch], a, FLAT_LAND);
    assert.ok(scorches.counts().fading > 0);
    const color = scorches.marks.geometry.getAttribute('color');
    const faint = (share: number) => Array.from(scorches.marks.geometry.index!.array.slice(0, 3)).every((i) => color.getW(i) <= share);
    scorches.update(SCORCH_FADE * 0.9);
    assert.ok(faint(0.15), 'the oldest is nearly gone');
    scorches.update(SCORCH_FADE);
    assert.deepEqual([scorches.counts().marks, scorches.counts().fading], [most[level], 0]);
  }
});

test('everyone has the same marks in the same places, and so does someone who comes back', () => {
  for (const a of maps.filter((m) => m.seed === 5)) {
    const all = marksOn(a, 50);
    for (const level of LEVEL_NAMES) {
      const world = createWorld(a, LEVELS[level]);
      const [stayed, back] = [createScorches(new THREE.Scene(), level), createScorches(new THREE.Scene(), level)];
      stayed.show([], a, world);
      for (let i = 1; i <= all.length; i++) {
        stayed.show(all.slice(0, i), a, world);
        stayed.update(0.5);
      }
      stayed.update(SCORCH_FADE);
      back.show(all, a, world);
      assert.equal(back.counts().bits, 0, 'nothing flies off for someone who comes back');
      assert.equal(back.counts().marks, Math.min(50, SCORCHES_AT[level]));
      assert.deepEqual(drawn(back), drawn(stayed), `${nameOf(a)} at ${level}`);
      disposeAll(world.group);
    }
  }
});

test('marks go with the match, and changing quality draws them again', () => {
  const [a, b] = [maps[0]!, maps[1]!];
  const all = marksOn(a, 40);
  const scorches = createScorches(new THREE.Scene(), 'high');
  scorches.show(all, a, FLAT_LAND);
  scorches.setLevel('low');
  scorches.show(all, a, FLAT_LAND);
  scorches.update(0.1);
  assert.equal(scorches.counts().marks, 12);
  scorches.setLevel('high');
  scorches.show(all, a, FLAT_LAND);
  scorches.update(SCORCH_FADE);
  assert.deepEqual([scorches.counts().marks, scorches.counts().fading, scorches.counts().bits], [40, 0, 0]);
  const fresh = createScorches(new THREE.Scene(), 'high');
  fresh.show(all, a, FLAT_LAND);
  assert.deepEqual(drawn(scorches), drawn(fresh));
  scorches.show([], b, FLAT_LAND);
  assert.deepEqual([scorches.counts().marks, scorches.counts().fading], [0, 0]);
});

test('bits of what was hit fly out, fall and fade, and everything is ready before the first rocket', () => {
  const a = maps.find((m) => m.kind === 'suburbs')!;
  for (const level of LEVEL_NAMES) {
    const scorches = createScorches(new THREE.Scene(), level);
    scorches.show([], a, FLAT_LAND);
    // Drawn a few times with nothing to see, and then not at all.
    scorches.update(0.016);
    assert.ok(scorches.marks.visible && scorches.bits.visible && scorches.bits.count === 1 && scorches.marks.geometry.drawRange.count === 3);
    for (let i = 0; i < 5; i++) scorches.update(0.016);
    assert.ok(!scorches.marks.visible && !scorches.bits.visible);
    const { map } = scorches.marks.material as THREE.MeshStandardMaterial;
    const buffers = Object.values(scorches.marks.geometry.attributes).map((at) => at.array);

    const mark = marksOn(a, 1)[0]!;
    scorches.show([mark], a, FLAT_LAND);
    scorches.update(0.016);
    assert.equal(scorches.counts().bits, BITS_AT[level]);
    assert.equal(scorches.bits.count, BITS_AT[level]);
    const high = () => {
      const at = new THREE.Matrix4();
      return Array.from({ length: scorches.bits.count }, (_, i) => { scorches.bits.getMatrixAt(i, at); return at.elements[13]!; }).reduce((p, q) => p + q, 0) / scorches.bits.count;
    };
    let [top, last] = [-Infinity, 0];
    for (let i = 0; i < 65; i++) {
      scorches.update(0.016);
      last = high();
      top = Math.max(top, last);
    }
    assert.ok(last < top - 0.3, 'they come down again');
    for (let i = 0; i < 100; i++) scorches.update(0.016);
    assert.equal(scorches.counts().bits, 0);
    assert.ok(!scorches.bits.visible && scorches.marks.visible);
    assert.equal((scorches.marks.material as THREE.MeshStandardMaterial).map, map);
    assert.deepEqual(Object.values(scorches.marks.geometry.attributes).map((at) => at.array), buffers);
  }
  assert.ok(BITS_AT.low < BITS_AT.medium && BITS_AT.medium < BITS_AT.high);
  // What flies off suits what was hit.
  const bits = (look: string) => {
    const on = maps.find((m) => m.boxes.some((b) => b.look === look))!;
    return sideOf(on, [1, 0, 0, 0, 1 + on.boxes.findIndex((b) => b.look === look) * 16])!.bits;
  };
  assert.deepEqual([bits('crate'), bits('hedge'), bits('car')], [['wood'], ['leaves'], ['metal']]);
  assert.ok(sideOf(a, [1, 0, 0, 0, -1])!.bits.includes('leaves'));
  const road = a.strips.find((s) => s.look === 'road')!;
  assert.deepEqual(sideOf(a, [1, road.x0 + 2, 0, road.z0 + 2, 0])!.bits, ['stone']);
  assert.ok(sideOf(a, [1, 30, 0, 50, 0])!.bits.includes('dirt'));
});

test('a mark never takes more room than it is given', () => {
  for (const a of maps) for (const { at } of rockets(a, 300, 9)) {
    const what = scorchOn(a, ...at);
    if (what === null) continue;
    for (const cells of [6, 8]) {
      const laid: Laid = layScorch(a, [2, ...at, what], cells)!;
      assert.ok(laid.shows.length <= mostCorners(cells) && laid.triangles.length / 3 <= mostTriangles(cells), `${laid.shows.length} corners and ${laid.triangles.length / 3} triangles`);
      assert.ok(laid.on.every((n) => Math.abs(n) <= 1 + 1e-9) && laid.at.every(Number.isFinite));
    }
  }
});

test('a mark is darkest in the middle with a ragged edge, and a dip has a side in the sun and a side in the shade', () => {
  const pixels = 64;
  const picture = scorchPicture(pixels);
  const at = (look: number, row: number, x: number, y: number, k: number) => {
    const [i, j] = [Math.round(((x + 1) / 2) * (pixels - 1)), Math.round(((y + 1) / 2) * (pixels - 1))];
    return picture[((row * pixels + j) * pixels * SCORCH_LOOKS + look * pixels + i) * 4 + k]!;
  };
  for (let row = 0; row < 2; row++) for (let look = 0; look < SCORCH_LOOKS; look++) {
    for (let t = -1; t <= 1; t += 0.05) for (const [x, y] of [[t, -1], [t, 1], [-1, t], [1, t]] as const) assert.equal(at(look, row, x, y, 3), 0, 'nothing at the edge of its square');
    const ring = (r: number, k: number) => Array.from({ length: 48 }, (_, i) => at(look, row, Math.cos((i / 24) * Math.PI) * r, Math.sin((i / 24) * Math.PI) * r, k));
    const mean = (list: number[]) => list.reduce((p, q) => p + q, 0) / list.length;
    assert.ok(mean(ring(0.1, 3)) > 200 && mean(ring(0.1, 0)) < 70, 'black in the middle');
    assert.ok(mean(ring(0.1, 0)) < mean(ring(0.6, 0)), 'and lighter further out');
    // How far out it reaches isn't the same every way.
    const reach = Array.from({ length: 48 }, (_, i) => {
      for (let r = 0.95; r > 0; r -= 0.03) if (at(look, row, Math.cos((i / 24) * Math.PI) * r, Math.sin((i / 24) * Math.PI) * r, 3) > 60) return r;
      return 0;
    });
    assert.ok(Math.max(...reach) - Math.min(...reach) > 0.12, `ragged by ${Math.max(...reach) - Math.min(...reach)}`);
    if (row === 1) continue;
    // The sun's toward +x and down the picture, so a dip's far side from it is the one that's lit.
    const way = [0.844, -0.537] as const;
    const side = (s: number) => mean([0.25, 0.3, 0.35, 0.4].flatMap((r) => [-0.3, 0, 0.3].map((turn) => {
      const [c, n] = [Math.cos(turn), Math.sin(turn)];
      return at(look, 0, (way[0] * c - way[1] * n) * r * s, (way[1] * c + way[0] * n) * r * s, 0);
    })));
    assert.ok(side(-1) > side(1) * 1.15, `${side(-1)} in the sun and ${side(1)} in the shade`);
  }
});
