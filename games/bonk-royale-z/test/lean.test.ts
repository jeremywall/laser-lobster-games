import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildArena, canSee, floorAt, groundAt, MAP_KINDS, pushOut, raiseUnder, rayHit, restAt, seeded, steepAt, trunkFoot, trunkRadius, upAt } from '../src/arena.ts';
import type { Arena, Box, Look } from '../src/arena.ts';
import { Rig } from '../src/bodywork.ts';
import { CRATE_SIZE, propFor, propOf } from '../src/disguise.ts';
import type { DisguiseKind } from '../src/disguise.ts';
import { clearOf, drawnAt, layRing, leaning, standLoot, standOn, standPad } from '../src/drape.ts';
import { axesOf, leanTop, withinOf } from '../src/lean.ts';
import type { Rest, Up } from '../src/lean.ts';
import { hitShape, shapesOfProp } from '../src/match.ts';
import { createChest, createLootBox, createPad, createPickup } from '../src/models.ts';
import { CAP_RADIUS, CAP_TOP, capTopAt, shroomAt, STEM_WIDE } from '../src/mushrooms.ts';
import { findWay, HEIGHT, isGrounded, JUMP, RADIUS, stepFlight, stepWalk } from '../src/physics.ts';
import type { Body } from '../src/physics.ts';
import { LEVELS } from '../src/quality.ts';
import { stepDrive, VEHICLES } from '../src/vehicles.ts';
import type { Drive, Seen } from '../src/vehicles.ts';
import { createWorld, disposeAll } from '../src/world.ts';
import type { World } from '../src/world.ts';

// The map's surfaces are painted on canvases, which there are none of here. Nothing looks at what's on them.
const nothing: unknown = new Proxy(() => {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : nothing), apply: () => nothing, set: () => true });
const pen = new Proxy({}, {
  get: (_, key) => (key === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : nothing),
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };

const maps = (['island', 'forest'] as const).flatMap((kind) => [1, 2, 3, 5, 77, 99, 512, 1234].map((seed) => buildArena(kind, seed)));
/** What's solid and leans on these maps. */
const LEANS: Look[] = ['crate', 'rock', 'log'];
const nameOf = (a: Arena) => `${a.kind} ${a.seed}`;
const middleOf = (b: Box) => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 });
const leaners = (a: Arena, look?: Look) => a.boxes.filter((b) => b.lean && (!look || b.look === look));
/** How steep something leans, as rise over run. */
const tiltOf = ([, y]: Up) => Math.sqrt(1 - y * y) / y;

/**
 * How deep a foot is in the ground, all over: the least, the most, and how much deeper one side is than the one across from it.
 * `ground` is how high it is, as it really is or as it's drawn.
 */
function depthOf(ground: (x: number, z: number) => number, { x, z }: { x: number; z: number }, { y, up }: Rest, wide: number, deep: number, yaw = 0, round = false) {
  const [ax, , az] = axesOf(up);
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const at = (u0: number, w0: number) => {
    const [u, w] = [u0 * cos + w0 * sin, w0 * cos - u0 * sin];
    return ground(x + ax[0] * u + az[0] * w, z + ax[2] * u + az[2] * w) - y - ax[1] * u - az[1] * w;
  };
  let [least, most, uneven] = [Infinity, -Infinity, 0];
  const n = 12;
  for (let i = 0; i <= n; i++) for (let k = 0; k <= n; k++) {
    const [u, w] = [(i / n - 0.5) * wide, (k / n - 0.5) * deep];
    if (round && Math.hypot(u / wide, w / deep) > 0.5) continue;
    least = Math.min(least, at(u, w));
    most = Math.max(most, at(u, w));
  }
  const side = (of: (t: number) => [number, number]) => Array.from({ length: n + 1 }, (_, i) => at(...of(i / n - 0.5))).reduce((sum, d) => sum + d / (n + 1), 0);
  uneven = Math.max(
    Math.abs(side((t) => [wide / 2, t * deep * (round ? 0.5 : 1)]) - side((t) => [-wide / 2, t * deep * (round ? 0.5 : 1)])),
    Math.abs(side((t) => [t * wide * (round ? 0.5 : 1), deep / 2]) - side((t) => [t * wide * (round ? 0.5 : 1), -deep / 2])),
  );
  return { least, most, uneven };
}

/** Everything on a hilly map that leans, with how it stands and how big its foot is. */
function* standing(a: Arena): Generator<{ name: string; at: { x: number; z: number }; rest: Rest; wide: number; deep: number; yaw: number; round: boolean; roots: number }> {
  for (const b of leaners(a)) yield { name: b.look, at: middleOf(b), rest: { y: b.y!, up: b.lean!.up }, wide: b.x1 - b.x0, deep: b.z1 - b.z0, yaw: 0, round: false, roots: 0 };
  for (const b of a.bushes) {
    const p = propFor(a, 0, 'bush', { ...b, y: groundAt(a, b.x, b.z) });
    yield { name: 'bush', at: b, rest: { y: p.y, up: p.up ?? [0, 1, 0] }, wide: 1, deep: 1, yaw: 0, round: true, roots: 0.1 };
  }
  // These are as they're drawn, on top of the lawn in a clearing.
  const drawn = (at: { x: number; z: number }, thing: THREE.Object3D, r: number): Rest => {
    const { y, up } = restOf(thing);
    return { y: y - raiseUnder(a, at.x - r, at.x + r, at.z - r, at.z + r)[0], up };
  };
  for (const b of a.loot) yield { name: 'loot box', at: b, rest: drawn(b, standLootHere(a, b).group, 0.7), wide: 1.4, deep: 1.06, yaw: b.yaw, round: false, roots: 0 };
  for (const p of a.pads) yield { name: 'bounce pad', at: p, rest: drawn(p, standPadHere(a, p), 2.05), wide: 4.1, deep: 4.1, yaw: 0, round: true, roots: 0 };
  // Mushrooms, trash cans and a chest the sea left somewhere, all over the slopes they could be on.
  const random = seeded(a.seed);
  for (let i = 0; i < 60; i++) {
    const h = a.hills[i % a.hills.length]!;
    const [way, out] = [random() * Math.PI * 2, Math.sqrt(random()) * h.r];
    const at = { x: h.x + Math.sin(way) * out, z: h.z + Math.cos(way) * out };
    if (steepAt(a, at.x, at.z) > 0.4) continue;
    yield { name: 'mushroom', at, rest: shroomAt(a, at), wide: STEM_WIDE[0] * 2, deep: STEM_WIDE[0] * 2, yaw: 0, round: true, roots: 0 };
    const can = propFor(a, 0, 'trashcan', { ...at, y: groundAt(a, at.x, at.z), yaw: 1 });
    yield { name: 'trash can', at, rest: { y: can.y, up: can.up ?? [0, 1, 0] }, wide: 0.64, deep: 0.64, yaw: 0, round: true, roots: 0 };
    const chest = createChest();
    standOn(chest, a, 'chest', at.x, at.z);
    yield { name: 'chest', at, rest: drawn(at, chest, 0.95), wide: 1.9, deep: 1.9, yaw: 0, round: true, roots: 0 };
  }
}
const standLootHere = (a: Arena, at: Arena['loot'][number]) => {
  const model = createLootBox();
  standLoot(model, a, null, at);
  return model;
};
const standPadHere = (a: Arena, at: Arena['pads'][number]) => {
  const model = createPad(1.7);
  standPad(model, a, null, at);
  return model;
};
/** How a model was left standing. */
const restOf = (thing: THREE.Object3D): Rest => ({ y: thing.position.y, up: new THREE.Vector3(0, 1, 0).applyQuaternion(thing.quaternion).toArray() });

test('everything that stands on the ground lies along it: no gap under it, and no side deeper in than the other', () => {
  for (const a of maps) {
    const sloped: Record<string, number> = {};
    for (const { name, at, rest, wide, deep, yaw, round, roots } of standing(a)) {
      const { least, uneven } = depthOf((x, z) => groundAt(a, x, z), at, rest, wide, deep, yaw, round);
      const where = `${nameOf(a)}: a ${name} at ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`;
      assert.ok(least + roots > -0.012, `${where} is ${(-least).toFixed(3)} off the ground`);
      assert.ok(uneven < 0.15, `${where} is ${uneven.toFixed(3)} deeper on one side`);
      if (tiltOf(rest.up) > 0.1) sloped[name] = (sloped[name] ?? 0) + 1;
    }
    for (const name of ['crate', 'rock', ...(a.kind === 'forest' ? ['log', 'bush'] : []), 'mushroom', 'trash can', 'chest']) assert.ok(sloped[name]! > 0, `${nameOf(a)}: no ${name} on a slope`);
  }
});

test('nor is there a gap to the ground as it is drawn, folds and all', () => {
  for (const a of maps.filter((m) => m.seed === 5 || m.seed === 99)) {
    const world = createWorld(a, LEVELS.low);
    const mesh = world.group.children.find((o): o is THREE.Mesh => o instanceof THREE.Mesh && /Ring|Plane/.test(o.geometry.type) && !!o.geometry.getAttribute('color'))!;
    const drawn = drawnAt(mesh.geometry);
    for (const { name, at, rest, wide, deep, yaw, round, roots } of standing(a)) {
      const { least } = depthOf(drawn, at, rest, wide, deep, yaw, round);
      assert.ok(least + roots > -0.03, `${nameOf(a)}: a ${name} at ${at.x}, ${at.z} is drawn ${-least} off the ground`);
    }
    for (const t of a.trees) {
      const [r, foot] = [0.42 * t.size, trunkFoot(a, t.x, t.z, trunkRadius(t))];
      for (let i = 0; i < 16; i++) {
        const [x, z] = [t.x + Math.sin(i * Math.PI / 8) * r, t.z + Math.cos(i * Math.PI / 8) * r];
        assert.ok(foot <= groundAt(a, x, z) + 0.01 && foot <= drawn(x, z) + 0.05, `${nameOf(a)}: a ${t.kind} at ${t.x}, ${t.z}`);
      }
    }
    disposeAll(world.group);
  }
});

test('nothing leans on flat ground, and everything stands just where it did', () => {
  for (const kind of MAP_KINDS) {
    const a = buildArena(kind, 5);
    for (const b of a.boxes) {
      const { x, z } = middleOf(b);
      // A building is up to 26 across.
      const flat = a.hills.every((h) => Math.hypot(h.x - x, h.z - z) > h.r + 20);
      if (!flat) continue;
      assert.equal(b.lean, undefined);
      assert.equal(b.y, 0);
      assert.equal(b.foot, undefined);
    }
    if (kind === 'island' || kind === 'forest') continue;
    // With no rises at all, as the City and the Suburbs used to be.
    const level = buildArena(kind, 5, true, []);
    for (const b of level.loot) {
      const { group } = standLootHere(level, b);
      const [least, most] = raiseUnder(level, b.x - 1.3, b.x + 1.3, b.z - 1.3, b.z + 1.3);
      assert.ok(group.position.y >= least && group.position.y <= most, 'on the road, the sidewalk or the lawn there');
      assert.deepEqual([group.rotation.x, group.rotation.z], [0, 0]);
      assert.ok(Math.abs(group.position.y + group.getObjectByName('ring')!.position.y - most - 0.05) < 1e-9);
      assert.equal(Math.abs(group.getObjectByName('beam')!.position.y), 0);
    }
  }
});

/** How far off the first thing drawn is that way, leaving out the ground and the grass on it. */
function seen(world: World, from: THREE.Vector3, way: THREE.Vector3, far: number, about: { x: number; z: number }): number | null {
  const meshes: THREE.Object3D[] = [];
  world.group.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh) || /^ground/.test(o.name) || /Ring|Plane|Circle/.test(o.geometry.type)) return;
    // Nor the grass.
    if ((o.material as THREE.Material).alphaTest > 0) return;
    const it: { boundingSphere: THREE.Sphere | null; computeBoundingSphere(): void } = o instanceof THREE.InstancedMesh ? o : o.geometry;
    if (!it.boundingSphere) it.computeBoundingSphere();
    if (Math.hypot(it.boundingSphere!.center.x - about.x, it.boundingSphere!.center.z - about.z) < it.boundingSphere!.radius + 8) meshes.push(o);
  });
  return new THREE.Raycaster(from, way, 0, far).intersectObjects(meshes, false)[0]?.distance ?? null;
}

test('a shot stops right where a leaning crate or log is drawn, at every level', () => {
  for (const a of maps.filter((m) => m.seed === 5)) {
    for (const level of ['low', 'medium', 'high'] as const) {
      const world = createWorld(a, LEVELS[level]);
      for (const look of (a.kind === 'forest' ? ['crate', 'log'] : ['crate']) as Look[]) {
        const steepest = leaners(a, look).sort((p, q) => tiltOf(q.lean!.up) - tiltOf(p.lean!.up)).slice(0, 4);
        let tried = 0;
        for (const b of steepest) {
          const l = b.lean!;
          assert.ok(tiltOf(l.up) > 0.1);
          world.follow(l.x, l.z, b.y);
          const on = (u: number, v: number, w: number) => new THREE.Vector3(l.x, l.y, l.z)
            .addScaledVector(new THREE.Vector3(...l.ax), u).addScaledVector(new THREE.Vector3(...l.up), v).addScaledVector(new THREE.Vector3(...l.az), w);
          // Straight at each side of it and its top, as it leans, a little off its middle. A log's sides are round, so halfway up, or along the top of it.
          for (const [u, v, w, du, dv, dw] of [
            [l.wide + 1, 0.5, 0.1, -1, 0, 0], [-l.wide - 1, 0.5, 0.1, 1, 0, 0], [0.13, 0.5, l.deep + 1, 0, 0, -1], [0.13, 0.5, -l.deep - 1, 0, 0, 1],
            ...(l.deep > l.wide ? [[0, 1.5, 0.7, 0, -1, 0], [0, 1.5, -0.3, 0, -1, 0]] as const : [[0.7, 1.5, 0, 0, -1, 0], [-0.3, 1.5, 0, 0, -1, 0]] as const),
          ] as const) {
            const from = on(u, v === 1.5 ? l.tall + 1 : v * l.tall, w);
            const way = on(u + du, (v === 1.5 ? l.tall + 1 : v * l.tall) + dv, w + dw).sub(from);
            // Not through the ground or something else on the way.
            const stop = rayHit(a, from.x, from.y, from.z, way.x, way.y, way.z, 3);
            if (Math.abs(stop - 1) > 1e-6) continue;
            const sight = seen(world, from, way, 3, l);
            assert.ok(sight !== null && Math.abs(sight - 1) < 0.1, `${nameOf(a)} at ${level}: a ${look} is drawn at ${sight} and stops a shot at 1`);
            tried++;
          }
        }
        assert.ok(tried >= 12, `${nameOf(a)} at ${level}: ${tried} shots at a ${look}`);
      }
      disposeAll(world.group);
    }
  }
});

test('a leaning rock is drawn round its solid box just as one on the flat is', () => {
  // A rock is a round stone and what's solid is a box, here as on flat ground. Leaning takes both the same way.
  for (const a of maps.filter((m) => m.seed === 5)) {
    const steepest = leaners(a, 'rock').sort((p, q) => tiltOf(q.lean!.up) - tiltOf(p.lean!.up)).slice(0, 6);
    // By themselves, so there's nothing else to see.
    const bare: Arena = { ...a, boxes: steepest, trees: [], bushes: [], strips: [] };
    const level: Arena = { ...bare, boxes: steepest.map(({ lean, ...b }) => ({ ...b, y: 0, h: lean!.tall })) };
    for (const rung of [LEVELS.low, LEVELS.high]) {
      const [world, flat] = [createWorld(bare, rung), createWorld(level, rung)];
      let tried = 0;
      for (const b of steepest) {
        const l = b.lean!;
        for (const w of [world, flat]) w.follow(l.x, l.z, b.y);
        const turn = leaning(l.up);
        for (let i = 0; i < 12; i++) {
          // From all round, at its middle.
          const from = new THREE.Vector3(Math.sin(i * 0.53) * 5, 0.5 + (i % 4), Math.cos(i * 0.53) * 5);
          const way = new THREE.Vector3(0, l.tall * 0.42, 0).sub(from).normalize();
          const sight = seen(flat, from.clone().add(new THREE.Vector3(l.x, 0, l.z)), way, 8, l);
          from.applyQuaternion(turn).add(new THREE.Vector3(l.x, l.y, l.z));
          way.applyQuaternion(turn);
          const leant = seen(world, from, way, 8, l);
          if (sight === null || leant === null) continue;
          assert.ok(Math.abs(leant - sight) < 0.01, `${nameOf(a)}: ${leant} and ${sight}`);
          tried++;
        }
      }
      assert.ok(tried > 50, `${tried}`);
      disposeAll(world.group);
      disposeAll(flat.group);
    }
  }
});

test('you stand on a leaning top where it is, and walk all over it without falling through or sticking', () => {
  for (const a of maps) {
    for (const b of leaners(a)) {
      const l = b.lean!;
      const [ax, , az] = axesOf(l.up);
      const topAt = (u: number, w: number) => [l.x + l.up[0] * l.tall + ax[0] * u + az[0] * w, l.y + l.up[1] * l.tall + ax[1] * u + az[1] * w, l.z + l.up[2] * l.tall + ax[2] * u + az[2] * w] as const;
      for (const [u, w] of [[0, 0], [0.9, 0.9], [-0.9, 0.9], [0.9, -0.9], [-0.9, -0.9]] as const) {
        const [x, y, z] = topAt(u * l.wide, w * l.deep);
        assert.ok(Math.abs(floorAt(a, x, z, y + 0.5) - y) < 1e-6, `${nameOf(a)}: the top of a ${b.look}`);
        assert.ok(Math.abs(rayHit(a, x, y + 3, z, 0, -1, 0, 9) - 3) < 1e-6);
      }
      // From one corner to the other, and back.
      const [x0, y0, z0] = topAt(-0.9 * l.wide, -0.9 * l.deep);
      const [x1, , z1] = topAt(0.9 * l.wide, 0.9 * l.deep);
      const body: Body = { x: x0, y: y0, z: z0, vy: 0 };
      for (const [tx, tz] of [[x1, z1], [x0, z0]] as const) {
        for (let i = 0; i < 60 && Math.hypot(tx - body.x, tz - body.z) > 0.1; i++) {
          const far = Math.hypot(tx - body.x, tz - body.z);
          const pace = Math.min(1, far / 0.45);
          stepWalk(a, body, ((tx - body.x) / far) * pace, ((tz - body.z) / far) * pace, 0.05, false);
          assert.ok(Math.abs(body.y - leanTop(l, body.x, body.z)) < 1e-6 && isGrounded(a, body), `${nameOf(a)}: off the top of a ${b.look} by ${body.y - leanTop(l, body.x, body.z)}`);
        }
        assert.ok(Math.hypot(tx - body.x, tz - body.z) <= 0.1, `${nameOf(a)}: stuck on top of a ${b.look}`);
      }
    }
  }
});

/** How far the nearest solid bit of it beside someone standing here is from them, looking all round at every height. */
function gapTo(b: Box, x: number, y: number, z: number): number {
  const l = b.lean!;
  let least = Infinity;
  for (let high = 0.02; high < HEIGHT; high += 0.06) {
    for (let i = 0; i < 48; i++) {
      const [dx, dz] = [Math.sin(i * Math.PI / 24), Math.cos(i * Math.PI / 24)];
      for (let out = 0; out < 1.2; out += 0.04) {
        const [u, v, w] = withinOf(l, [l.ax, l.up, l.az], x + dx * out, y + high, z + dz * out);
        if (Math.abs(u) > l.wide || v < 0 || v > l.tall || Math.abs(w) > l.deep) continue;
        least = Math.min(least, out);
        break;
      }
    }
  }
  return least;
}

test('walking into the side of something leaning stops you against it as it leans, and never traps you', () => {
  for (const a of maps.filter((m) => [1, 5, 99].includes(m.seed))) {
    const steep = LEANS.flatMap((look) => leaners(a, look).sort((p, q) => tiltOf(q.lean!.up) - tiltOf(p.lean!.up)).slice(0, 5));
    let touched = 0;
    for (const b of steep) {
      const l = b.lean!;
      for (let i = 0; i < 16; i++) {
        const [sin, cos] = [Math.sin(i * Math.PI / 8), Math.cos(i * Math.PI / 8)];
        const body: Body = { x: l.x + sin * 6, y: 0, z: l.z + cos * 6, vy: 0 };
        // By itself, so nothing else is in the way.
        const alone = { ...a, boxes: [b], trees: [], pads: [] };
        body.y = groundAt(a, body.x, body.z);
        let [x, z] = [body.x, body.z];
        for (let n = 0; n < 60; n++) {
          [x, z] = [body.x, body.z];
          const far = Math.hypot(l.x - x, l.z - z);
          stepWalk(alone, body, ((l.x - x) / far) * 0.5, ((l.z - z) / far) * 0.5, 0.05, false);
        }
        const gap = gapTo(b, body.x, body.y, body.z);
        assert.ok(gap > RADIUS - 0.1, `${nameOf(a)}: ${gap} into a ${b.look}`);
        assert.ok(gap < RADIUS + 0.12, `${nameOf(a)}: stopped ${gap} short of a ${b.look}`);
        assert.equal(body.y, groundAt(a, body.x, body.z), 'still on the ground');
        touched++;
        // And off again the way they came.
        for (let n = 0; n < 20; n++) stepWalk(alone, body, sin, cos, 0.05, false);
        assert.ok(Math.hypot(body.x - l.x, body.z - l.z) > 5, `${nameOf(a)}: stuck to a ${b.look}`);
      }
    }
    assert.ok(touched >= 16 * 5);
  }
});

test('whoever lands anywhere on or beside something leaning can walk off it, and bots find their way past', () => {
  const random = seeded(4);
  for (const a of maps) {
    for (const b of leaners(a)) {
      const l = b.lean!;
      const body: Body = { x: l.x + (random() - 0.5) * (l.wide * 2 + 2), y: 0, z: l.z + (random() - 0.5) * (l.deep * 2 + 2), vy: 0 };
      body.y = l.top + 1;
      for (let i = 0; i < 30; i++) stepWalk(a, body, 0, 0, 0.05, false, 1, true);
      assert.ok(isGrounded(a, body, true), `${nameOf(a)}: never landed`);
      const still = { ...body };
      assert.ok(!pushOut(a, still, RADIUS) || Math.hypot(still.x - body.x, still.z - body.z) < 0.05, `${nameOf(a)}: a ${b.look} keeps pushing them`);
      // Any way out will do: a tree can be in the way of some.
      const out = [0, 1, 2, 3, 4, 5, 6, 7].some((way) => {
        const walker = { ...body };
        for (let i = 0; i < 100; i++) {
          const { heading, hop } = findWay(a, walker, way * Math.PI / 4);
          if (hop && isGrounded(a, walker, true)) walker.vy = JUMP;
          stepWalk(a, walker, Math.sin(heading), Math.cos(heading), 0.05, false, 1, true);
          if (Math.hypot(walker.x - l.x, walker.z - l.z) > 8) return true;
        }
        return false;
      });
      assert.ok(out, `${nameOf(a)}: stuck at a ${b.look} at ${l.x}, ${l.z}`);
    }
  }
});

test('a vehicle driven into something leaning stops or goes round, and backs off it', () => {
  for (const a of maps.filter((m) => m.seed === 5)) {
    for (const b of LEANS.flatMap((look) => leaners(a, look).sort((p, q) => tiltOf(q.lean!.up) - tiltOf(p.lean!.up)).slice(0, 4))) {
      const l = b.lean!;
      const alone = { ...a, boxes: [b], trees: [], pads: [] };
      for (let i = 0; i < 8; i++) {
        const way = i * Math.PI / 4;
        const d: Drive = { x: l.x - Math.sin(way) * 9, y: 0, z: l.z - Math.cos(way) * 9, yaw: way, vx: 0, vy: 0, vz: 0 };
        d.y = groundAt(a, d.x, d.z);
        for (let n = 0; n < 40; n++) {
          stepDrive(alone, d, 'kart', 0, 1, 0.05);
          const floor = floorAt(alone, d.x, d.z, d.y + 0.01);
          assert.ok(d.y >= floor - 1e-6 && Number.isFinite(d.x + d.y + d.z), 'never under the ground or the top');
          const [u, v, w] = withinOf(l, [l.ax, l.up, l.az], d.x, d.y + 0.3, d.z);
          assert.ok(Math.abs(u) > l.wide || Math.abs(w) > l.deep || v > l.tall - 0.1, `${nameOf(a)}: inside a ${b.look}`);
        }
        const [x, z] = [d.x, d.z];
        for (let n = 0; n < 100; n++) stepDrive(alone, d, 'kart', 0, -1, 0.05);
        assert.ok(Math.hypot(d.x - x, d.z - z) > 3, `${nameOf(a)}: a kart is stuck on a ${b.look}`);
      }
    }
  }
});

test('a leaning crate is cover: nobody behind it is seen, and over its top they are', () => {
  for (const a of maps) {
    for (const b of leaners(a, 'crate')) {
      const l = b.lean!;
      const alone = { ...a, boxes: [b], trees: [] };
      const near = (side: number, up: number) => [l.x + l.ax[0] * side + l.up[0] * up, l.y + l.ax[1] * side + l.up[1] * up, l.z + l.ax[2] * side + l.up[2] * up] as const;
      assert.ok(!canSee(alone, ...near(1.5, 0.9), ...near(-1.5, 0.9)));
      assert.ok(canSee(alone, ...near(1.5, 1.6), ...near(-1.5, 1.6)));
    }
  }
});

test('someone disguised leans exactly as the real thing there does, for shots as well as to look at', () => {
  for (const a of maps) {
    for (const b of leaners(a, 'crate')) {
      const { x, z } = middleOf(b);
      const prop = propFor(a, 1, 'crate', { x, y: groundAt(a, x, z), z, yaw: 2 });
      assert.deepEqual([prop.y, prop.up, prop.yaw], [b.y, b.lean!.up, 0]);
      const [shape] = shapesOfProp(prop);
      const random = seeded(Math.round(x * 100));
      const alone = { ...a, boxes: [b], trees: [] };
      for (let i = 0; i < 20; i++) {
        const from = [x + (random() - 0.5) * 8, prop.y + 2 + random() * 2, z + (random() - 0.5) * 8] as const;
        const to = [x + (random() - 0.5) * 2, prop.y + random() * 1.5, z + (random() - 0.5) * 2] as const;
        const long = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
        const way = [(to[0] - from[0]) / long, (to[1] - from[1]) / long, (to[2] - from[2]) / long] as const;
        const real = rayHit(alone, ...from, ...way, 20, false);
        const hit = hitShape(from, way, shape!) ?? 20;
        assert.ok(Math.abs(hit - real) < 1e-6, `${nameOf(a)}: a disguise stops a shot at ${hit}, and a real one at ${real}`);
      }
    }
    for (const b of a.bushes) {
      const y = groundAt(a, b.x, b.z);
      const prop = propFor(a, 1, 'bush', { ...b, y });
      const rest = restAt(a, b.x, b.z, 1, 1, { round: true, roots: 0.1 });
      assert.deepEqual([prop.y, prop.up ?? [0, 1, 0]], [rest.y, [...rest.up]]);
    }
  }
});

test('a disguise looks the same after going over the network, and lies along whatever it is up on', () => {
  const a = maps.find((m) => m.kind === 'forest' && m.seed === 5)!;
  const b = leaners(a, 'rock').sort((p, q) => tiltOf(q.lean!.up) - tiltOf(p.lean!.up))[0]!;
  const l = b.lean!;
  const at = { x: l.x + l.up[0] * l.tall, y: 0, z: l.z + l.up[2] * l.tall, yaw: 0 };
  at.y = floorAt(a, at.x, at.z, 99);
  for (const kind of ['crate', 'bush', 'trashcan', 'gnome'] as DisguiseKind[]) {
    const prop = propFor(a, 1, kind, at);
    assert.equal(prop.y, at.y);
    assert.deepEqual(prop.up, l.up, `a ${kind} on a rock`);
  }
  for (const kind of ['tree', 'palm'] as DisguiseKind[]) assert.equal(propFor(a, 1, kind, at).up, undefined, 'trees stay upright');
  const up = propOf([1, 3, 0, 0, 0, 0, Number(l.up[0].toFixed(4)), Number(l.up[2].toFixed(4))]).up!;
  assert.ok(up.every((n, i) => Math.abs(n - l.up[i]!) < 2e-4));
  assert.equal(propOf([1, 3, 0, 0, 0, 0]).up, undefined);
});

test('a real crate and a disguise beside it are drawn with the same lean, at every level', () => {
  const a = maps.find((m) => m.kind === 'island' && m.seed === 5)!;
  const b = leaners(a, 'crate').sort((p, q) => tiltOf(q.lean!.up) - tiltOf(p.lean!.up))[0]!;
  const { x, z } = middleOf(b);
  const without: Arena = { ...a, boxes: a.boxes.filter((o) => o !== b) };
  const l = b.lean!;
  for (const level of ['low', 'medium', 'high'] as const) {
    const [real, hiding] = [createWorld(a, LEVELS[level]), createWorld(without, LEVELS[level])];
    hiding.setProps([propFor(without, 9, 'crate', { x, y: groundAt(a, x, z), z, yaw: 1 })]);
    for (const w of [real, hiding]) w.follow(x, z, b.y);
    let tried = 0;
    for (let i = 0; i < 24; i++) {
      const from = new THREE.Vector3(x + Math.sin(i) * 4, b.y! + 1 + (i % 5) * 0.7, z + Math.cos(i) * 4);
      const way = new THREE.Vector3(l.x + l.up[0] * 0.75, l.y + 0.3 + (i % 3) * 0.4, l.z + l.up[2] * 0.75).sub(from).normalize();
      const [one, two] = [seen(real, from, way, 6, l), seen(hiding, from, way, 6, l)];
      assert.ok(one !== null && two !== null && Math.abs(one - two) < 0.01, `${level}: a real one is at ${one}, and a disguise at ${two}`);
      tried++;
    }
    assert.equal(tried, 24);
    for (const w of [real, hiding]) disposeAll(w.group);
  }
  assert.ok(Math.abs(b.x1 - b.x0 - CRATE_SIZE) < 1e-9);
});

test('rings lie on top of the ground as it is drawn, and the beams stand straight up with their feet in it', () => {
  for (const a of maps.filter((m) => m.seed === 5)) {
    const world = createWorld(a, LEVELS.low);
    const mesh = world.group.children.find((o): o is THREE.Mesh => o instanceof THREE.Mesh && /Ring|Plane/.test(o.geometry.type) && !!o.geometry.getAttribute('color'))!;
    const drawn = drawnAt(mesh.geometry);
    const check = (thing: THREE.Object3D, name: string) => {
      thing.updateWorldMatrix(true, true);
      const ring = thing.getObjectByName('ring') as THREE.Mesh;
      const position = ring.geometry.getAttribute('position');
      const v = new THREE.Vector3();
      let low = Infinity;
      for (let i = 0; i < position.count; i++) {
        v.fromBufferAttribute(position, i).applyMatrix4(ring.matrixWorld);
        low = Math.min(low, v.y - drawn(v.x, v.z));
      }
      assert.ok(low > 0, `${nameOf(a)}: a ${name}'s ring is ${-low} under the ground`);
      assert.ok(low < 0.15, `${nameOf(a)}: a ${name}'s ring floats ${low}`);
      const beam = thing.getObjectByName('beam') as THREE.Mesh | undefined;
      if (!beam) return;
      assert.ok(new THREE.Vector3(0, 1, 0).transformDirection(beam.matrixWorld).y > 1 - 1e-9, 'straight up');
      const shape = beam.geometry.getAttribute('position');
      for (let i = 0; i < shape.count; i++) {
        v.fromBufferAttribute(shape, i);
        if (v.y > 0.01) continue;
        v.applyMatrix4(beam.matrixWorld);
        assert.ok(v.y <= groundAt(a, v.x, v.z) + 0.03, `${nameOf(a)}: a ${name}'s beam starts ${v.y - groundAt(a, v.x, v.z)} up`);
      }
    };
    for (const b of a.loot) {
      const model = createLootBox();
      standLoot(model, a, world, b);
      check(model.group, 'loot box');
    }
    for (const p of a.pads) {
      const model = createPad(1.7);
      standPad(model, a, world, p);
      check(model, 'bounce pad');
    }
    for (const p of a.pickups) {
      const model = createPickup(p.kind === 'smg' ? 'health' : p.kind);
      model.position.set(p.x, p.y + 1, p.z);
      layRing(model, a, world, p.x, p.y, p.z);
      check(model, 'pickup');
    }
    // Something dropped on top of a leaning crate lies along that.
    for (const b of leaners(a, 'crate')) {
      const l = b.lean!;
      const [x, z] = [l.x + l.up[0] * l.tall, l.z + l.up[2] * l.tall];
      const y = floorAt(a, x, z, 99);
      const model = createPickup('gift');
      model.position.set(x, y + 1, z);
      layRing(model, a, world, x, y, z);
      const ring = model.getObjectByName('ring')!;
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(ring.quaternion);
      assert.ok(up.distanceTo(new THREE.Vector3(...l.up)) < 1e-6);
      assert.ok(Math.abs(ring.position.y + 0.95) < 1e-6);
    }
    disposeAll(world.group);
  }
  const city = buildArena('city', 5, true, []);
  const [, most] = raiseUnder(city, -2, 2, -2, 2);
  assert.equal(clearOf(city, null, { y: most, up: [0, 1, 0] }, 0, 0, 1, 2), 0);
  assert.equal(clearOf(city, null, { y: 0, up: [0, 1, 0] }, 0, 0, 1, 2), most);
});

test('which way is up on a roof is square to its slope', () => {
  const a = maps.find((m) => m.kind === 'forest')!;
  const b = a.boxes.find((o) => o.look === 'cabin')!;
  const { x, z } = middleOf(b);
  const [alongX, rise] = [b.x1 - b.x0 > b.z1 - b.z0, 2.2 / (3 + 0.7)];
  const [px, pz] = alongX ? [x, z + 1.5] : [x + 1.5, z];
  const up = upAt(a, px, pz, floorAt(a, px, pz, 99));
  assert.ok(Math.abs(tiltOf(up) - rise) < 1e-6, `${tiltOf(up)}`);
  assert.ok((alongX ? up[2] : up[0]) > 0, 'and away from the ridge');
  assert.deepEqual(upAt(a, 0, 0, 50), [0, 1, 0]);
});

test('a mushroom bounces you where its cap is drawn, leaning or not', () => {
  const a = maps.find((m) => m.kind === 'forest' && m.seed === 5)!;
  const random = seeded(2);
  let leant = 0;
  for (let i = 0; i < 400; i++) {
    const h = a.hills[i % a.hills.length]!;
    const [way, out] = [random() * Math.PI * 2, Math.sqrt(random()) * h.r];
    const [x, z] = [h.x + Math.sin(way) * out, h.z + Math.cos(way) * out];
    if (steepAt(a, x, z) > 0.4) continue;
    const { y, up } = shroomAt(a, { x, z });
    const cap = { id: 0, x, y: groundAt(a, x, z), z };
    if (tiltOf(up) > 0.2) leant++;
    const [mx, my, mz] = [x + up[0] * CAP_TOP, y + up[1] * CAP_TOP, z + up[2] * CAP_TOP];
    assert.ok(Math.abs(capTopAt(a, cap, mx, mz)! - my) < 1e-9);
    const [ax] = axesOf(up);
    for (const [far, on] of [[CAP_RADIUS - 0.02, true], [CAP_RADIUS + 0.02, false]] as const) assert.equal(capTopAt(a, cap, mx + ax[0] * far, mz + ax[2] * far) !== null, on);
    // Falling onto it, and walking into it from uphill and from downhill.
    const bare = { ...a, boxes: [], trees: [], pads: [] };
    const bounces = (b: Body, dx: number, dz: number) => {
      const f = { gliding: false, rising: false, padReady: 0 };
      for (let n = 0; n < 40; n++) if (stepFlight(bare, b, f, dx, dz, 0.05, 1, true, 1, [cap]) >= 0) return true;
      return false;
    };
    assert.ok(bounces({ x: mx, y: my + 2, z: mz, vy: 0 }, 0, 0));
    for (const side of [1, -1]) {
      const b: Body = { x: x + side * 4, y: groundAt(a, x + side * 4, z), z, vy: 0 };
      assert.ok(bounces(b, -side * 0.5, 0), `${i} from ${side}`);
    }
  }
  assert.ok(leant > 20, `${leant}`);
});

test('vehicles wait on the slope with every corner on the ground', () => {
  for (const a of maps) {
    for (const v of a.vehicles) {
      const still: Seen = { ...v, id: 0, vx: 0, vz: 0, steer: 0, hp: 100, mode: 0, driver: '', passenger: '' };
      const stance = new Rig(v.kind);
      let now = stance.step(a, still, 0, 0);
      for (let i = 0; i < 60; i++) now = stance.step(a, still, 0.05, 0);
      const spec = VEHICLES[v.kind];
      const body = new THREE.Object3D();
      body.rotation.order = 'YXZ';
      body.rotation.set(now.pitch, v.yaw, now.roll);
      body.position.set(v.x, v.y + now.lift, v.z);
      body.updateMatrix();
      const [long, wide] = [spec.along[0]!, spec.radius * 0.8];
      for (const [u, w] of [[wide, long], [-wide, long], [wide, -long], [-wide, -long]] as const) {
        const p = new THREE.Vector3(u, 0, w).applyMatrix4(body.matrix);
        const off = p.y - groundAt(a, p.x, p.z);
        assert.ok(Math.abs(off) < 0.15, `${nameOf(a)}: a ${v.kind}'s wheel is ${off} off the ground`);
      }
    }
  }
});
