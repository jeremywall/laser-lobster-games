import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildArena, groundAt, HALF, PAD_RADIUS, seeded, trunkRadius } from '../src/arena.ts';
import type { Arena } from '../src/arena.ts';
import { ACROSS, BUMP, BUMP_PIXELS, Bumps, FINEST, hillBytes, hillPictures, LEAST, levelFor, MELT, melted, REACH, sunk, TILE } from '../src/bumps.ts';
import type { Fineness, HillKind } from '../src/bumps.ts';
import { setCladding } from '../src/cladding.ts';
import { bumpsAt, claddingAt } from '../src/detail.ts';
import { LADDER, LEVELS } from '../src/quality.ts';
import { createWorld, disposeAll } from '../src/world.ts';

// The older surfaces are painted on canvases, which there are none of here. Nothing looks at what's on them.
const nothing: unknown = new Proxy(() => {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : nothing), apply: () => nothing, set: () => true });
const pen = new Proxy({}, {
  get: (_, key) => (key === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : nothing),
  set: () => true,
});
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };

const KINDS: HillKind[] = ['forest', 'island'];
const maps = KINDS.flatMap((kind) => [5, 77, 1234].map((seed) => buildArena(kind, seed)));
const bumpsOf = new Map<Arena, Bumps>(maps.map((a) => [a, new Bumps(a)]));
const nameOf = (a: Arena) => `${a.kind} ${a.seed}`;
/** Spots all over the big hills. */
const spots = (a: Arena, count: number) => {
  const random = seeded(a.seed + 3);
  const big = a.hills.filter((h) => h.big);
  return Array.from({ length: count }, (_, i) => {
    const { x, z, r } = big[i % big.length]!;
    const [way, out] = [random() * Math.PI * 2, Math.sqrt(random()) * r];
    return [x + Math.sin(way) * out, z + Math.cos(way) * out] as const;
  });
};

test('the ground is never pushed further than its limit, and mostly much less', () => {
  for (const kind of KINDS) {
    const { height } = hillPictures(kind, BUMP_PIXELS.light);
    let mean = 0;
    for (const h of height) {
      assert.ok(h >= 0 && h <= 1, `${kind}: a height of ${h}`);
      mean += h / height.length;
    }
    // As much up as down, so on the whole a hill's no taller for it.
    assert.ok(Math.abs(mean - 0.5) * 2 * BUMP < 0.03, `${kind} is off by ${(mean - 0.5) * 2 * BUMP} on average`);
  }
  assert.ok(BUMP <= 0.2);
  for (const a of maps) {
    const bumps = bumpsOf.get(a)!;
    let [far, small, rough] = [0, 0, 0];
    for (const [x, z] of spots(a, 4000)) {
      const [at, most] = [bumps.at(x, z), bumps.most(x, z)];
      assert.ok(Math.abs(at) <= most + 1e-9 && most <= BUMP, `${nameOf(a)}: ${at} of ${most}`);
      if (most < BUMP * 0.9) continue;
      rough++;
      far = Math.max(far, Math.abs(at));
      if (Math.abs(at) < 0.1) small++;
    }
    assert.ok(rough > 400, `${nameOf(a)}: only ${rough} of 4000 spots are rough`);
    assert.ok(far > 0.13, `${nameOf(a)}: it never goes further than ${far}`);
    assert.ok(small / rough > 0.8, `${nameOf(a)}: only ${small / rough} of it is within 0.1`);
  }
});

test('it is nothing off the big hills and out of the valleys, and under and round everything standing on them', () => {
  for (const a of maps) {
    const bumps = bumpsOf.get(a)!;
    const none = (what: string, x: number, z: number) => {
      assert.equal(bumps.most(x, z), 0, `${nameOf(a)}: bumps at ${what}`);
      assert.equal(bumps.at(x, z), 0);
    };
    /** Round something's edge and in its middle. */
    const round = (what: string, x: number, z: number, r: number) => {
      none(what, x, z);
      for (let i = 0; i < 12; i++) none(what, x + Math.sin(i * 0.524) * r, z + Math.cos(i * 0.524) * r);
    };
    for (const b of a.boxes) for (let t = 0; t <= 1; t += 0.125) {
      for (const [x, z] of [[b.x0 + (b.x1 - b.x0) * t, b.z0], [b.x0 + (b.x1 - b.x0) * t, b.z1], [b.x0, b.z0 + (b.z1 - b.z0) * t], [b.x1, b.z0 + (b.z1 - b.z0) * t]] as const) none(b.look, x, z);
    }
    for (const s of a.strips) for (let x = s.x0; x <= s.x1; x++) for (let z = s.z0; z <= s.z1; z++) none(s.look, x, z);
    for (const p of a.pads) round('a pad', p.x, p.z, PAD_RADIUS + 0.85);
    for (const p of a.pickups) round('a pickup', p.x, p.z, 0.75);
    for (const p of a.loot) round('a loot box', p.x, p.z, 1);
    for (const p of a.vehicles) round('a vehicle', p.x, p.z, 1.5);
    for (const t of a.trees) round('a tree', t.x, t.z, trunkRadius(t));
    // A big hill's edge, and everywhere away from them.
    const big = a.hills.filter((h) => h.big || h.valley);
    for (const h of big) {
      for (let i = 0; i < 90; i++) {
        const [x, z] = [h.x + Math.sin(i * 0.07) * h.r, h.z + Math.cos(i * 0.07) * h.r];
        if (big.every((o) => Math.hypot(o.x - x, o.z - z) >= o.r)) none('the edge of a big hill', x, z);
      }
    }
    for (let x = -HALF; x <= HALF; x += 7) for (let z = -HALF; z <= HALF; z += 7) if (big.every((o) => Math.hypot(o.x - x, o.z - z) >= o.r)) none('ordinary ground', x, z);
  }
});

test('it comes and goes smoothly: no steps in how rough the ground is', () => {
  for (const a of maps) {
    const { rough } = bumpsOf.get(a)!;
    for (let k = 0; k < ACROSS; k++) for (let i = 1; i < ACROSS; i++) {
      const step = Math.max(Math.abs(rough[k * ACROSS + i]! - rough[k * ACROSS + i - 1]!), Math.abs(rough[i * ACROSS + k]! - rough[(i - 1) * ACROSS + k]!));
      assert.ok(step < 0.95, `${nameOf(a)}: from ${rough[k * ACROSS + i - 1]} to ${rough[k * ACROSS + i]}`);
    }
  }
});

test('a finely drawn tile meets a plain one on ground with nothing on it, so there is no gap between them', () => {
  for (const a of maps) {
    const bumps = bumpsOf.get(a)!;
    let fine = 0;
    for (let z = 0; z < HALF * 2; z += TILE) for (let x = 0; x < HALF * 2; x += TILE) {
      if (bumps.tileIsRough(x, z)) { fine++; continue; }
      for (let k = 0; k <= TILE; k++) for (const [i, j] of [[x + k, z], [x + k, z + TILE], [x, z + k], [x + TILE, z + k]] as const) assert.ok(bumps.rough[j * ACROSS + i]! <= LEAST);
    }
    assert.ok(fine > 40 && fine < 900, `${nameOf(a)}: ${fine} tiles`);
  }
});

test('each level has melted into the next before a tile changes to it, and the bumps have sunk before the coarsest', () => {
  for (const fineness of ['fine', 'rough'] as Fineness[]) {
    let last = FINEST;
    for (let away = 0; away < 200; away += 0.1) {
      const level = levelFor(fineness, away);
      assert.ok(level <= last, 'never finer further off');
      if (level < last) for (let l = level + 1; l <= FINEST; l++) assert.equal(melted(fineness, l, away), 1, `level ${l} at ${away}`);
      // One at a time: a level starts to melt only once the one above it is gone.
      for (let l = 1; l < FINEST; l++) if (melted(fineness, l, away) > 0) assert.equal(melted(fineness, l + 1, away), 1);
      if (level === 0) assert.equal(sunk(fineness, away), 0);
      last = level;
    }
    assert.equal(levelFor(fineness, 200), 0);
    assert.equal(sunk(fineness, 0), 1);
  }
  assert.ok(MELT[0] < MELT[1] && MELT[1] < 1);
  // Medium is coarser at its best, and closer in.
  assert.equal(levelFor('fine', 0), 4);
  assert.equal(levelFor('rough', 0), 2);
  REACH.rough.forEach((reach, i) => assert.ok(reach < REACH.fine[i]!));
});

test('its pictures repeat without a seam, and the light on them goes with their shape', () => {
  for (const kind of KINDS) {
    const size = BUMP_PIXELS.light;
    const { tint, relief, height } = hillPictures(kind, size);
    const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)]!;
    const steps = (x: number) => Array.from({ length: size }, (_, y) => Math.abs(at(x, y) - at(x + 1, y)) + Math.abs(at(y, x) - at(y, x + 1))).reduce((a, b) => a + b, 0) / size;
    const biggest = Math.max(...Array.from({ length: size - 1 }, (_, x) => steps(x)));
    assert.ok(steps(size - 1) <= biggest * 1.3, `${kind} has a seam`);
    let bare = 0;
    for (let i = 0; i < size * size; i++) {
      const [x, y] = [i % size, Math.floor(i / size)];
      assert.equal(relief[i * 4 + 3], Math.round(255 * height[i]!), 'the height that moves the ground is the one it was drawn with');
      const across = relief[i * 4]! - 128, up = relief[i * 4 + 1]! - 128;
      assert.ok(Math.abs(across) <= 1 || across * (at(x - 1, y) - at(x + 1, y)) > 0, `${kind} leans the wrong way at ${x}, ${y}`);
      assert.ok(Math.abs(up) <= 1 || up * (at(x, y - 1) - at(x, y + 1)) > 0);
      bare += relief[i * 4 + 2]! / 255 / (size * size);
    }
    assert.ok(bare > 0.08 && bare < 0.4, `${kind} is ${bare} stone and root`);
    assert.ok(new Set(tint.filter((_, i) => i % 4 === 3)).size > 40, 'it has creases');
  }
});

test('each quality level draws its own version: none at Low, a coarse one at Medium and a fine one at High', () => {
  assert.equal(bumpsAt(LEVELS.low), null);
  assert.equal(bumpsAt(LEVELS.medium), 'rough');
  assert.equal(bumpsAt(LEVELS.high), 'fine');
  // A slow device can drop either by itself, and never has them without the materials they're drawn with.
  assert.equal(bumpsAt(LADDER.indexOf('fineHills')), 'rough');
  assert.equal(bumpsAt(LADDER.indexOf('roughHills')), null);
  for (let rung = 0; rung <= LADDER.length; rung++) if (bumpsAt(rung)) assert.notEqual(claddingAt(rung), 'none');
  assert.ok(hillBytes('full') < 12e6 && hillBytes('light') < 3e6);

  for (const kind of KINDS) {
    const a = buildArena(kind, 5);
    const top = a.hills.find((h) => h.big)!;
    const at = [top.x, top.z, groundAt(a, top.x, top.z)] as const;
    const world = createWorld(a, LEVELS.low);
    const finest = () => {
      const levels = world.group.getObjectsByProperty('receiveShadow', true).filter((m) => /^ground \d$/.test(m.name) && m.visible && m.parent!.visible);
      return Math.max(-1, ...levels.map((m) => Number(m.name.slice(7))));
    };
    const plain = () => world.group.children.filter((c) => c instanceof THREE.Mesh && c.material.customProgramCacheKey().endsWith('/hill') && c.visible).length;
    /** Somewhere rough. */
    const [x, z] = spots(a, 500).find(([px, pz]) => Math.abs(bumpsOf.get(maps.find((m) => m.kind === kind && m.seed === 5)!)!.at(px, pz)) > 0.05)!;
    const y = groundAt(a, x, z);
    world.follow(...at);
    assert.equal(finest(), -1, 'Low has only the plain ground');
    assert.equal(plain(), 1);
    assert.equal(world.bump(x, z), 0);
    for (const [level, best] of [['medium', 2], ['high', 4], ['medium', 2], ['low', -1], ['high', 4]] as const) {
      setCladding(claddingAt(LEVELS[level]));
      world.setRung(LEVELS[level]);
      world.follow(x, z, y);
      assert.equal(finest(), best, `${kind} at ${level}`);
      assert.equal(plain(), best < 0 ? 1 : 0, 'one or the other');
      assert.equal(world.bump(x, z) !== 0, best >= 0);
      assert.ok(Math.abs(world.bump(x, z)) <= world.bumpMost(x, z) + 1e-9);
    }
    // From up on the giant pigeon it's all as coarse as can be, and flat.
    world.follow(x, z, y + 120);
    assert.equal(finest(), 0);
    assert.equal(world.bump(x, z), 0);
    disposeAll(world.group);
    setCladding('none');
  }
  const flat = createWorld(buildArena('city', 5), LEVELS.high);
  flat.follow(0, 0, 0);
  assert.equal(flat.bump(0, 0), 0);
  assert.equal(flat.group.getObjectByName('ground 0'), undefined, 'maps with no big hills have none of it');
  disposeAll(flat.group);
});
