import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildArena, floorAt, FLOOR_ROUND, FOOT_DEEP, groundAt, pushOut, rayHit, roofAt, seeded } from '../src/arena.ts';
import type { Arena, Box } from '../src/arena.ts';
import { drawnAt, layDown } from '../src/drape.ts';
import { CANNON_BLAST } from '../src/pirates.ts';
import { createTargetMarker } from '../src/models.ts';
import type { TargetMarker } from '../src/models.ts';
import { LEVELS } from '../src/quality.ts';
import { createWorld, disposeAll } from '../src/world.ts';

// The map's surfaces are painted on canvases, which there are none of here. Nothing looks at what's on them.
const nothing: unknown = new Proxy(() => {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : nothing), apply: () => nothing, set: () => true });
const pen = new Proxy({}, {
  get: (_, key) => (key === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : nothing),
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };

const maps = (['island', 'forest'] as const).flatMap((kind) => [1, 2, 3, 5, 77, 99, 512, 1234].map((seed) => buildArena(kind, seed)));
const nameOf = (a: Arena) => `${a.kind} ${a.seed}`;

/** Spots all over a map's hills, half of them on the big ones. */
function spots(a: Arena, count: number, seed = 3): [number, number][] {
  const random = seeded(a.seed + seed);
  const big = a.hills.filter((h) => h.big);
  return Array.from({ length: count }, (_, i) => {
    const list = i % 2 ? big : a.hills;
    const { x, z, r } = list[(i >> 1) % list.length]!;
    const [way, out] = [random() * Math.PI * 2, Math.sqrt(random()) * r];
    return [x + Math.sin(way) * out, z + Math.cos(way) * out];
  });
}

/** Every corner of a marker, and spots all over each of its triangles: where they are on the map, and how far from its middle. */
function eachSpot(marker: TargetMarker, look: (x: number, y: number, z: number, out: number) => void) {
  const { x, y, z } = marker.group.position;
  const [a, b, c, p] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  marker.group.updateMatrixWorld();
  assert.ok(marker.group.quaternion.angleTo(new THREE.Quaternion()) === 0);
  for (const mesh of marker.group.children as THREE.Mesh[]) {
    const position = mesh.geometry.getAttribute('position');
    const index = mesh.geometry.index!;
    for (let i = 0; i < index.count; i += 3) {
      [a, b, c].forEach((v, k) => v.fromBufferAttribute(position, index.getX(i + k)));
      for (const [u, v] of [[1, 0], [0, 1], [0, 0], [0.5, 0.5], [0.5, 0], [0, 0.5], [1 / 3, 1 / 3]] as const) {
        p.set(0, 0, 0).addScaledVector(a, u).addScaledVector(b, v).addScaledVector(c, 1 - u - v);
        look(x + p.x, y + p.y, z + p.z, Math.hypot(p.x, p.z));
      }
    }
  }
}

test('no part of a target marker is under the ground, however full it is, and none floats', () => {
  const marker = createTargetMarker(CANNON_BLAST);
  for (const a of maps) {
    for (const [x, z] of spots(a, 40)) {
      layDown(marker, a, null, x, groundAt(a, x, z), z);
      // The fill is there out to the ring whatever it's filled to, so this is every size of it.
      eachSpot(marker, (px, py, pz) => {
        const over = py - groundAt(a, px, pz);
        assert.ok(over > 0, `${nameOf(a)}: ${over} at ${px}, ${pz}`);
        assert.ok(over < 0.2, `${nameOf(a)}: floats ${over} at ${px}, ${pz}`);
      });
    }
  }
});

test('nor under the ground as it is drawn, folds, rough ground and all', () => {
  const down = new THREE.Vector3(0, -1, 0);
  for (const a of maps.filter((m) => m.seed === 5)) {
    const marker = createTargetMarker(CANNON_BLAST);
    const low = createWorld(a, LEVELS.low);
    const mesh = low.group.children.find((o): o is THREE.Mesh => o instanceof THREE.Mesh && /Ring|Plane/.test(o.geometry.type) && !!o.geometry.getAttribute('color'))!;
    const drawn = drawnAt(mesh.geometry);
    for (const [x, z] of spots(a, 60)) {
      const hit = new THREE.Raycaster(new THREE.Vector3(x, 60, z), down).intersectObject(mesh)[0]!;
      assert.ok(Math.abs(60 - hit.distance - drawn(x, z)) < 1e-3, `${nameOf(a)}: ${60 - hit.distance} is taken for ${drawn(x, z)}`);
    }
    let folds = 0;
    // Some of anywhere, and the sharpest folds there are.
    const fold = ([x, z]: [number, number]) => drawn(x, z) - groundAt(a, x, z);
    for (const [x, z] of [...spots(a, 20), ...spots(a, 6000, 4).sort((p, q) => fold(q) - fold(p)).slice(0, 40)]) {
      layDown(marker, a, low, x, groundAt(a, x, z), z);
      eachSpot(marker, (px, py, pz) => {
        folds = Math.max(folds, drawn(px, pz) - groundAt(a, px, pz));
        assert.ok(py > drawn(px, pz), `${nameOf(a)}: ${py - drawn(px, pz)} at ${px}, ${pz}`);
      });
    }
    assert.ok(folds > 0.1, `some of it is drawn too high: ${folds}`);
    disposeAll(low.group);
    const high = createWorld(a, LEVELS.high);
    for (const [x, z] of spots(a, 30)) {
      // Laid down while you're far off, and then you come right up to it.
      high.follow(-x, -z, 0);
      layDown(marker, a, high, x, groundAt(a, x, z), z);
      high.follow(x, z, groundAt(a, x, z));
      eachSpot(marker, (px, py, pz) => assert.ok(py > groundAt(a, px, pz) + high.bump(px, pz), `${nameOf(a)}: rough ground pokes through at ${px}, ${pz}`));
    }
    disposeAll(high.group);
  }
});

test('a target marker shows the blast\'s true size, and is only laid again when it has to be', () => {
  const a = maps[0]!;
  const marker = createTargetMarker(CANNON_BLAST);
  const [x, z] = spots(a, 2)[1]!;
  const y = groundAt(a, x, z);
  let laid = 0;
  const lay = marker.lay;
  marker.lay = (...where) => { laid++; lay(...where); };
  const ground = { over: () => 0, fineness: null as 'fine' | null };
  for (let i = 0; i < 5; i++) layDown(marker, a, ground, x, y, z);
  assert.equal(laid, 1);
  layDown(marker, a, { ...ground, fineness: 'fine' }, x, y, z);
  assert.equal(laid, 2, 'the quality changed');
  let far = 0;
  eachSpot(marker, (_x, _y, _z, out) => { far = Math.max(far, out); });
  assert.ok(Math.abs(far - CANNON_BLAST) < 1e-4, `it reaches ${far} along the flat`);
  const middle = marker.fill.geometry.getAttribute('fromMiddle');
  assert.ok(Math.abs(Math.max(...middle.array) - 1) < 1e-6 && Math.min(...middle.array) < 1e-6);

  // Up on something it's flat, hills or not.
  layDown(marker, a, ground, x, y + 3, z);
  assert.equal(laid, 3);
  eachSpot(marker, (_x, py) => assert.ok(py - y - 3 > 0.05 && py - y - 3 < 0.08));
});

/** Spots along a building's walls, `out` from them. */
function* walls(b: Box, out: number, step = 0.1): Generator<[number, number]> {
  const [x0, x1, z0, z1] = [b.x0 - out, b.x1 + out, b.z0 - out, b.z1 + out];
  for (let x = x0; x <= x1; x += step) yield* [[x, z0], [x, z1]] as [number, number][];
  for (let z = z0; z <= z1; z += step) yield* [[x0, z], [x1, z]] as [number, number][];
}
const homes = (a: Arena) => a.boxes.filter((b) => b.look === 'hut' || b.look === 'cabin');

test('no hut or cabin wall starts below the ground round it, and no foundation has a gap under it', () => {
  let founded = 0;
  let level = 0;
  for (const a of maps) {
    for (const b of homes(a)) {
      let [low, high] = [Infinity, -Infinity];
      for (const out of [0, FLOOR_ROUND / 2, FLOOR_ROUND]) for (const [x, z] of walls(b, out)) {
        const y = groundAt(a, x, z);
        [low, high] = [Math.min(low, y), Math.max(high, y)];
      }
      assert.ok(b.y! >= high, `${nameOf(a)}: a ${b.look} is ${high - b.y!} deep`);
      assert.ok(b.y! - high < 0.1, `${nameOf(a)}: a ${b.look} stands higher than it has to`);
      assert.ok(Math.abs(b.h - b.y! - (b.look === 'hut' ? 3.4 : 4)) < 1e-9, 'its walls are as high as ever');
      assert.equal(b.roof!.base, b.h);
      if (b.foot === undefined) {
        assert.equal(low, high, 'only level ground needs no foundation');
        level++;
        continue;
      }
      founded++;
      assert.ok(b.foot <= low - FOOT_DEEP + 0.03, `${nameOf(a)}: ${b.foot} is over ${low}`);
    }
  }
  assert.ok(founded > 50 && level > 50, `${founded} on slopes and ${level} on the flat`);
});

test('a foundation is as solid as it looks, and what is on top moved up with it', () => {
  for (const a of maps) {
    for (const b of homes(a)) {
      if (b.foot === undefined || b.y! - b.foot < 0.6) continue;
      const [mx, mz] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
      for (const [x, z, dx, dz] of [[b.x0, mz, 1, 0], [b.x1, mz, -1, 0], [mx, b.z0, 0, 1], [mx, b.z1, 0, -1]] as const) {
        const ground = groundAt(a, x, z);
        // Just over the ground, up at the walls, and at the roof.
        for (const y of [ground + 0.02, b.y! + 1]) {
          const hit = rayHit(a, x - dx * 0.5, y, z - dz * 0.5, dx, 0, dz, 3, false);
          assert.ok(Math.abs(hit - 0.5) < 1e-6, `${nameOf(a)}: a shot ${y - ground} up a ${b.look} goes ${hit}`);
        }
        const body = { x: x - dx * 0.1, y: ground, z: z - dz * 0.1 };
        assert.ok(pushOut(a, body, 0.6), 'nobody walks in');
      }
      const top = roofAt(b.roof!, mx, mz);
      assert.equal(floorAt(a, mx, mz, top + 1), top);
      assert.ok(Math.abs(rayHit(a, mx, top + 5, mz, 0, -1, 0, 20) - 5) < 1e-6);
    }
  }
});

test('foundations are drawn down into the ground all the way round, at every level', () => {
  for (const a of maps.filter((m) => m.seed === 5)) {
    for (const level of ['low', 'medium', 'high'] as const) {
      const world = createWorld(a, LEVELS[level]);
      let tried = 0;
      for (const b of homes(a)) {
        if (b.foot === undefined) continue;
        const [mx, mz] = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
        world.follow(mx, mz, b.y);
        const meshes: THREE.Object3D[] = [];
        world.group.traverseVisible((o) => {
          // Not the ground itself, or a shot at it from underneath would count.
          if (!(o instanceof THREE.Mesh) || /^ground/.test(o.name) || /Ring|Plane|Circle/.test(o.geometry.type)) return;
          const it: { boundingSphere: THREE.Sphere | null; computeBoundingSphere(): void } = o instanceof THREE.InstancedMesh ? o : o.geometry;
          if (!it.boundingSphere) it.computeBoundingSphere();
          const ball = it.boundingSphere!;
          if (Math.hypot(ball.center.x - mx, ball.center.z - mz) < ball.radius + 8) meshes.push(o);
        });
        for (const [x, z, dx, dz] of [0.13, 0.5, 0.86].flatMap((t) => [
          [b.x0, b.z0 + (b.z1 - b.z0) * t, 1, 0], [b.x1, b.z0 + (b.z1 - b.z0) * t, -1, 0],
          [b.x0 + (b.x1 - b.x0) * t, b.z0, 0, 1], [b.x0 + (b.x1 - b.x0) * t, b.z1, 0, -1],
        ] as const)) {
          const ground = groundAt(a, x, z);
          // From a bit under the ground up to where the walls start.
          for (const y of [ground - 0.2, (ground + b.y!) / 2, b.y! - 0.01]) {
            const hit = new THREE.Raycaster(new THREE.Vector3(x - dx * 0.8, y, z - dz * 0.8), new THREE.Vector3(dx, 0, dz), 0, 1).intersectObjects(meshes, false)[0];
            assert.ok(hit && hit.distance < 0.8, `${nameOf(a)} at ${level}: nothing under a ${b.look}'s wall ${y - ground} from the ground`);
            tried++;
          }
        }
      }
      assert.ok(tried > 30, `${tried}`);
      disposeAll(world.group);
    }
  }
});

test('foundations moved nothing: everything stands where it did before there were any', () => {
  const where = (a: Arena) => createHash('sha256').update(JSON.stringify([
    a.boxes.map((b) => [b.x0, b.x1, b.z0, b.z1, b.look, b.tint]), a.trees, a.hills, a.strips, a.pickups, a.loot, a.pads, a.bushes, a.vehicles,
  ])).digest('hex').slice(0, 16);
  // The Forest was laid out afresh for its valleys in 1.19.0, and this is how.
  const before = {
    island: { 5: '9b7765eab7647e94', 77: 'a18b5bf8b7de02b4', 1234: '022a1ffd2f62a71b' }, forest: { 5: '1f93c10f78647471', 77: '7e3fbe988e944820', 1234: 'fc1dd8276e45e0e0' },
  };
  for (const kind of ['island', 'forest'] as const) for (const seed of [5, 77, 1234] as const) assert.equal(where(maps.find((a) => a.kind === kind && a.seed === seed)!), before[kind][seed], `${kind} ${seed}`);
});

test('every stone and board is drawn once wherever you stand, even on a building across two squares', () => {
  for (const kind of ['island', 'forest'] as const) {
    const a = maps.find((m) => m.kind === kind && m.seed === 5)!;
    const [low, high] = [createWorld(a, LEVELS.low), createWorld(a, LEVELS.high)];
    /** How many triangles are drawn of everything merged into chunks. */
    const merged = (world: typeof low) => {
      let count = 0;
      world.group.traverse((o) => { if (o instanceof THREE.Mesh && o.userData.runs) count += Math.min(o.geometry.getAttribute('position').count, o.geometry.drawRange.count) / 3; });
      return count;
    };
    const name = kind === 'island' ? 'footBoard' : 'footStone';
    const all = merged(low);
    for (const b of homes(a).filter((o) => o.foot !== undefined)) {
      high.follow(b.x0, b.z0, b.y);
      let [pieces, crates] = [0, 0];
      high.group.traverseVisible((o) => {
        if (!(o instanceof THREE.InstancedMesh)) return;
        if (o.name === name) pieces += o.count;
        if (o.name === 'crate') crates += o.count;
      });
      assert.ok(pieces > 0);
      // Each takes the place of one flat piece, two triangles, and each crate of a box's ten.
      assert.equal(all - merged(high), pieces * 2 + crates * 10, `${kind}: ${pieces} pieces and ${crates} crates`);
    }
    disposeAll(low.group);
    disposeAll(high.group);
  }
});
