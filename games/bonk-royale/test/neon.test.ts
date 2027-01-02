import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildArena, DISGUISES_ON, floorAt, groundAt, HALF, isFree, MAP_KINDS, neonPlan, slopeAt, trunkRadius, VEHICLES_ON } from '../src/arena.ts';
import type { Arena, MapKind } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { game } from '../src/server.ts';
import { manifest } from '../src/manifest.ts';
import { Match, testPicks } from '../src/match.ts';
import { CROSS_ROAD, facesOf, MAIN_ROAD, MOUNTAINS, TOWN } from '../src/mountains.ts';
import type { Fold } from '../src/mountains.ts';
import { drawNeon, GRID, NEON, NeonFaces, neonGround, neonSigns, rimLight, SIGN_PULSE } from '../src/neon.ts';
import { isGrounded, RADIUS, stepWalk } from '../src/physics.ts';
import { LEVELS } from '../src/quality.ts';
import type { Level } from '../src/quality.ts';
import { CHOICE_NAMES, CHOICES } from '../src/shared.ts';
import { isAboard, stepDrive, VEHICLES } from '../src/vehicles.ts';
import type { VehicleKind } from '../src/vehicles.ts';
import { createWorld } from '../src/world.ts';
import { createPerson } from '../src/models.ts';
import { pretendCanvas } from './canvas.ts';
import { DT, seeded, still } from './drive.ts';

pretendCanvas();

/** Neon's from 20 seeds, built once for all the tests. */
const SEEDS = Array.from({ length: 20 }, (_, i) => i * 7919 + 11);
const towns = SEEDS.map((seed) => buildArena('neon', seed));
const folds = (a: Arena) => a.hills as Fold[];
const gap = (b: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1));
/** How far along the main road and across it something is. */
const along = (a: Arena, x: number, z: number): [number, number] => (neonPlan(a.seed).turned ? [z, x] : [x, z]);

test('it has mountains, a town along one wide road with roads across it, and cover all over, differently every game', () => {
  for (const a of towns) {
    const what = `seed ${a.seed}`;
    assert.ok(a.hills.length >= 5 && a.hills.length <= MOUNTAINS.count, `${what}: ${a.hills.length} mountains`);
    const count = (look: string) => a.boxes.filter((b) => b.look === look).length;
    assert.ok(count('building') >= 32, `${what}: ${count('building')} buildings`);
    for (const [look, least] of [['pyramid', 25], ['cube', 60], ['wall', 40], ['rock', 40], ['crate', 60], ['car', 28]] as const) assert.ok(count(look) >= least, `${what}: ${count(look)} ${look}`);
    assert.ok(a.trees.length > 180 && a.trees.every((t) => t.kind === 'palm'));
    assert.equal(a.pads.length, 10, what);
    assert.equal(a.loot.length, 12, what);
    for (const [kind, n] of Object.entries(VEHICLES_ON.neon)) assert.equal(a.vehicles.filter((v) => v.kind === kind).length, n, `${what}: ${kind}`);
    const roads = a.strips.filter((s) => s.look === 'road');
    assert.equal(roads.length, 6, 'one main road and five across it');
    assert.equal(roads.filter((s) => Math.max(s.x1 - s.x0, s.z1 - s.z0) === HALF * 2).length, 3, 'two of those go all the way out');
    // Nothing but cars, crates and palms is on a road, and there's always a way along it.
    for (const b of a.boxes) {
      const [, v] = along(a, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2);
      if (Math.abs(v) < MAIN_ROAD) assert.equal(b.look, 'car', what);
      if (b.look === 'building') for (const s of roads) assert.ok(b.x1 <= s.x0 || b.x0 >= s.x1 || b.z1 <= s.z0 || b.z0 >= s.z1, `${what}: a building on a road`);
    }
    for (let u = -HALF + 5; u <= HALF - 5; u += 2) {
      const [x, z] = along(a, u, 0);
      assert.ok(isFree(a, x, z, 2), `${what}: the main road is blocked at ${u}`);
    }
    // Low roofs to get up onto, and taller ones.
    const heights = a.boxes.filter((b) => b.look === 'building').map((b) => b.h);
    assert.ok(heights.filter((h) => h < 6).length >= 5 && heights.filter((h) => h > 8).length >= 5, what);
  }
  assert.ok(new Set(towns.map((a) => neonPlan(a.seed).turned)).size === 2, 'the road runs either way');
  assert.equal(new Set(towns.map((a) => JSON.stringify(a.hills))).size, towns.length);
});

test('the server and every browser build the same one from the kind and the seed', () => {
  for (const a of towns.slice(0, 5)) {
    const sent = JSON.parse(JSON.stringify({ kind: a.kind, seed: a.seed })) as { kind: MapKind; seed: number };
    assert.deepEqual(buildArena(sent.kind, sent.seed), a);
  }
  // The height of the ground needs no sines, which can come out differently from browser to browser, and where corners are is rounded.
  const own = Object.fromEntries((['sin', 'cos', 'tan', 'hypot', 'pow', 'exp', 'atan2'] as const).map((k) => [k, Math[k]]));
  const spots = Array.from({ length: 2000 }, (_, i) => [((i * 37) % 400) - 200, ((i * 91) % 400) - 200] as const);
  const a = towns[0]!;
  try {
    for (const k of Object.keys(own)) (Math as unknown as Record<string, unknown>)[k] = () => assert.fail(`used Math.${k}`);
    for (const [x, z] of spots) groundAt(a, x, z);
  } finally {
    Object.assign(Math, own);
  }
  for (const m of towns.flatMap(folds)) for (const c of m.corners) for (const n of [c.x, c.z, c.f, c.y, m.h, m.x, m.z]) assert.equal(n * 64, Math.round(n * 64));
});

test('the other four maps are exactly as they were before Neon came', () => {
  // Made from Bonk Royale 1.61.0. Changing one of those maps on purpose changes these.
  const before: Partial<Record<MapKind, string>> = { city: '7dfbdbd5b08ab782', island: 'bef51812dac20b69', suburbs: '98952f5507cd01c3', forest: '0ebb05b3787ab440' };
  for (const kind of MAP_KINDS.filter((k) => k !== 'neon')) {
    const hash = createHash('sha256');
    for (let i = 0; i < 20; i++) hash.update(JSON.stringify(buildArena(kind, i * 7919 + 3, i % 2 === 0), (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 1e4) || 0 : v)));
    assert.equal(hash.digest('hex').slice(0, 16), before[kind], kind);
  }
});

test('mountains are made of flat faces, drawn just where the ground is, and about as big and steep as the Forest\'s hills', () => {
  let heights = 0;
  for (const a of towns) {
    for (const m of folds(a)) {
      heights += m.h;
      assert.ok(m.h > 4.5 && m.h < 13, `${a.seed}: ${m.h} high`);
      assert.ok(m.h < a.peak);
      assert.equal(groundAt(a, m.x, m.z), m.h);
      const [, v] = along(a, m.x, m.z);
      assert.ok(Math.abs(v) - m.r > TOWN.wide, 'clear of the town');
      for (const s of a.strips) assert.ok(gap(s, m.x, m.z) > m.r, 'and of the roads');
      assert.ok(Math.abs(m.x) + m.r <= HALF - 11.9 && Math.abs(m.z) + m.r <= HALF - 11.9, 'flat at the edge');
      for (const face of facesOf(m)) {
        for (const [wa, wb] of [[1 / 3, 1 / 3], [0.6, 0.3], [0.1, 0.15], [0.02, 0.9]] as const) {
          const wc = 1 - wa - wb;
          const [x, y, z] = [0, 1, 2].map((k) => face[0][k]! * wa + face[1][k]! * wb + face[2][k]! * wc) as [number, number, number];
          assert.ok(Math.abs(groundAt(a, x, z) - y) < 1e-6, `${a.seed}: the ground is at ${groundAt(a, x, z)}, not ${y}`);
          const [sx, sz] = slopeAt(a, x, z);
          assert.ok(Math.hypot(sx, sz) <= MOUNTAINS.steep[1] + 0.02, `${Math.hypot(sx, sz)} steep`);
          assert.ok(Math.abs(groundAt(a, x + 1e-4, z + 1e-4) - y - (sx + sz) * 1e-4) < 1e-6);
        }
      }
    }
    // No sudden steps anywhere.
    for (let x = -HALF; x < HALF; x += 3.1) for (let z = -HALF; z < HALF; z += 3.1) assert.ok(Math.abs(groundAt(a, x + 0.05, z) - groundAt(a, x, z)) < 0.03);
  }
  const forest = SEEDS.slice(0, 6).flatMap((seed) => buildArena('forest', seed).hills.map((h) => h.h));
  const usual = forest.reduce((sum, h) => sum + h, 0) / forest.length;
  const here = heights / towns.reduce((sum, a) => sum + a.hills.length, 0);
  assert.ok(here > usual * 0.9 && here < usual * 1.7, `${here} high on average, against ${usual}`);
});

test('everything stands on the ground', () => {
  for (const a of towns) {
    let raised = 0;
    for (const b of a.boxes) {
      const y = b.y ?? 0;
      for (let i = 0; i <= 6; i++) {
        for (let k = 0; k <= 6; k++) {
          const ground = groundAt(a, b.x0 + ((b.x1 - b.x0) * i) / 6, b.z0 + ((b.z1 - b.z0) * k) / 6);
          assert.ok(y <= ground + 0.1, `${a.seed}: a ${b.look} floats ${y - ground}`);
          assert.ok(ground - y <= 0.9, `${a.seed}: a ${b.look} is sunk ${ground - y}`);
        }
      }
      assert.ok(b.h > y + 0.8);
      if (y > 1) raised++;
    }
    assert.ok(raised >= 8, `${a.seed}: ${raised} things up on the mountains to hide behind`);
    for (const o of [...a.trees, ...a.pickups, ...a.pads, ...a.loot, ...a.vehicles]) assert.equal(o.y, groundAt(a, o.x, o.z));
    for (const o of [...a.pickups, ...a.loot, ...a.vehicles]) assert.ok(isFree(a, o.x, o.z, 0.8));
    for (const [i, p] of a.boxes.entries()) for (const q of a.boxes.slice(i + 1)) assert.ok(p.x1 <= q.x0 || q.x1 <= p.x0 || p.z1 <= q.z0 || q.z1 <= p.z0, `${a.seed}: a ${p.look} in a ${q.look}`);
  }
});

test('wherever you land there is something to hide behind, and a gun as near as on the other maps', () => {
  const guns = new Set(['smg', 'shotgun', 'sniper', 'rpg', 'bubble']);
  const nearestGuns = (a: Arena) => {
    const list = a.pickups.filter((p) => guns.has(p.kind));
    const far: number[] = [];
    for (let x = -195; x <= 195; x += 9) for (let z = -195; z <= 195; z += 9) if (isFree(a, x, z, RADIUS)) far.push(Math.min(...list.map((p) => Math.hypot(p.x - x, p.z - z))));
    return far.sort((p, q) => p - q);
  };
  const share = (list: number[], k: number) => list[Math.floor(list.length * k)]!;
  for (const [i, a] of towns.entries()) {
    const here = nearestGuns(a);
    assert.ok(share(here, 0.5) < 20 && share(here, 0.95) < 38, `${a.seed}: ${share(here, 0.5)}, ${share(here, 0.95)}`);
    if (i < 5) {
      const city = nearestGuns(buildArena('city', a.seed));
      assert.ok(share(here, 0.95) < share(city, 0.95) * 1.35);
    }
    assert.equal(a.pickups.length, buildArena('forest', a.seed).pickups.length);
    for (const kind of DISGUISES_ON.neon) assert.ok(a.pickups.some((p) => p.kind === kind));
    for (let x = -198; x <= 198; x += 4) {
      for (let z = -198; z <= 198; z += 4) {
        const near = Math.min(...a.boxes.map((b) => gap(b, x, z)), ...a.trees.map((t) => Math.hypot(t.x - x, t.z - z) - trunkRadius(t)));
        assert.ok(near < 19, `${a.seed}: nothing within ${near} of ${x}, ${z}`);
      }
    }
  }
});

/** Every spot someone this big could be, on a grid `step` apart, and the ones they can get to from the middle of the main road. */
function reach(a: Arena, radius: number, step: number) {
  const n = Math.floor((HALF - 2) * 2 / step);
  const at = (i: number) => -HALF + 2 + i * step;
  const blocked = new Uint8Array((n + 1) * (n + 1));
  const block = (x0: number, x1: number, z0: number, z1: number, hit: (x: number, z: number) => boolean) => {
    const cells = (lo: number, hi: number) => [Math.max(0, Math.ceil((lo + HALF - 2) / step)), Math.min(n, Math.floor((hi + HALF - 2) / step))] as const;
    const [i0, i1] = cells(x0 - radius, x1 + radius);
    const [k0, k1] = cells(z0 - radius, z1 + radius);
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) if (hit(at(i), at(k))) blocked[i * (n + 1) + k] = 1;
  };
  for (const b of a.boxes) block(b.x0, b.x1, b.z0, b.z1, (x, z) => gap(b, x, z) < radius);
  for (const t of a.trees) block(t.x - trunkRadius(t), t.x + trunkRadius(t), t.z - trunkRadius(t), t.z + trunkRadius(t), (x, z) => Math.hypot(x - t.x, z - t.z) < trunkRadius(t) + radius);
  const middle = Math.round(n / 2);
  const seen = new Uint8Array(blocked.length);
  const todo = [middle * (n + 1) + middle];
  seen[todo[0]!] = 1;
  while (todo.length) {
    const c = todo.pop()!;
    const [i, k] = [Math.floor(c / (n + 1)), c % (n + 1)];
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [p, q] = [i + di, k + dk];
      const id = p * (n + 1) + q;
      if (p < 0 || q < 0 || p > n || q > n || blocked[id] || seen[id]) continue;
      seen[id] = 1;
      todo.push(id);
    }
  }
  return { can: (x: number, z: number) => seen[Math.round((x + HALF - 2) / step) * (n + 1) + Math.round((z + HALF - 2) / step)] === 1, blocked, seen };
}

test('nobody can be shut in: you can walk out from anywhere, and drive every vehicle from where it stands to the main road', () => {
  for (const a of towns) {
    const walk = reach(a, RADIUS, 0.5);
    let shut = 0;
    for (let i = 0; i < walk.seen.length; i++) if (!walk.blocked[i] && !walk.seen[i]) shut++;
    // A cell or two in a corner is only the grid being coarser than the gaps are.
    assert.ok(shut < 12, `${a.seed}: ${shut} half-unit squares you can't walk to`);
    for (const p of [...a.pickups, ...a.loot, ...a.pads]) assert.ok(walk.can(p.x, p.z), `${a.seed}: can't walk to ${p.x}, ${p.z}`);
    for (const kind of Object.keys(VEHICLES) as VehicleKind[]) {
      const roll = reach(a, VEHICLES[kind].radius + 0.1, 0.7);
      for (const v of a.vehicles.filter((o) => o.kind === kind)) assert.ok(roll.can(v.x, v.z), `${a.seed}: the ${kind} at ${v.x}, ${v.z} can't get out`);
    }
  }
});

test('you can walk and drive over any mountain, and never end up under it', () => {
  for (const a of towns.slice(0, 8)) {
    const bare = { ...a, boxes: [], trees: [], pads: [] };
    for (const m of folds(a)) {
      for (let way = 0; way < 6; way++) {
        const yaw = way + m.h;
        const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
        const start = { x: m.x - sin * m.r, z: m.z - cos * m.r };
        const b = { ...start, y: groundAt(a, start.x, start.z), vy: 0 };
        let top = 0;
        for (let t = 0; t < 30 && (b.x - m.x) * sin + (b.z - m.z) * cos < m.r; t += DT) {
          stepWalk(bare, b, sin, cos, DT, false);
          assert.ok(isGrounded(bare, b) && Math.abs(b.y - groundAt(a, b.x, b.z)) < 1e-6, `${a.seed}: feet on the ground`);
          top = Math.max(top, b.y);
        }
        assert.ok((b.x - m.x) * sin + (b.z - m.z) * cos >= m.r && top > m.h * 0.9, `${a.seed}: walked over the top`);
        for (const kind of Object.keys(VEHICLES) as VehicleKind[]) {
          const d = still(start.x, start.z, yaw, groundAt(a, start.x, start.z));
          let t = 0;
          for (; t < 40 && (d.x - m.x) * sin + (d.z - m.z) * cos < m.r * 0.9; t += DT) {
            stepDrive(bare, d, kind, 0, 1, DT);
            assert.ok(d.y >= groundAt(a, d.x, d.z) - 1e-6);
          }
          assert.ok(t < 40, `${a.seed}: the ${kind} never got over`);
        }
      }
    }
  }
});

test('the steps in the alleys take you up onto low roofs', () => {
  let roofs = 0;
  for (const a of towns.slice(0, 10)) {
    const firsts = a.boxes.filter((b) => b.look === 'cube' && Math.abs(b.h - 1.45) < 1e-9 && Math.abs(b.x1 - b.x0 - 1.7) < 1e-9);
    for (const first of firsts) {
      const middle = (b: { x0: number; x1: number; z0: number; z1: number }) => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 });
      // Each is right beside the last, and the roof beside them all.
      const steps = [first];
      for (let h = 2; ; h++) {
        const last = middle(steps.at(-1)!);
        const next = a.boxes.find((b) => b.look === 'cube' && Math.abs(b.h - 1.45 * h) < 1e-9 && Math.hypot(middle(b).x - last.x, middle(b).z - last.z) < 1.8);
        if (!next) break;
        steps.push(next);
      }
      const end = middle(steps.at(-1)!);
      const roof = a.boxes.find((b) => b.look === 'building' && gap(b, end.x, end.z) < 1);
      assert.ok(roof && steps.length >= 2, `${a.seed}: steps go up to a roof`);
      assert.ok(Math.abs(roof.h - 1.45 * (steps.length + 1)) < 1e-9);
      const b = { ...middle(first), y: first.h, vy: 0 };
      for (const to of [...steps.slice(1), roof]) {
        const goal = to === roof ? { x: Math.max(roof.x0 + 1, Math.min(roof.x1 - 1, end.x)), z: Math.max(roof.z0 + 1, Math.min(roof.z1 - 1, end.z)) } : middle(to);
        b.vy = 8.8;
        for (let t = 0; t < 2 && !(b.vy === 0 && Math.abs(b.y - to.h) < 1e-6); t += DT) {
          const far = Math.hypot(goal.x - b.x, goal.z - b.z);
          stepWalk(a, b, far > 0.2 ? (goal.x - b.x) / far : 0, far > 0.2 ? (goal.z - b.z) / far : 0, DT, false);
        }
        assert.ok(Math.abs(b.y - to.h) < 1e-6, `${a.seed}: jumped to ${b.y}, not up to ${to.h}`);
        Object.assign(b, { ...goal, y: to.h, vy: 0 });
      }
      roofs++;
    }
  }
  assert.ok(roofs >= 60, `${roofs} roofs`);
});

test('you can climb a pyramid: onto its foot, up any side, and down the other', () => {
  const a = towns[0]!;
  for (const p of a.boxes.filter((b) => b.look === 'pyramid').slice(0, 10)) {
    const [x, z] = [(p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2];
    const only = { ...a, boxes: [p], trees: [], pads: [] };
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const b = { x: x - dx * 6, z: z - dz * 6, y: 0, vy: 0 };
      b.y = groundAt(a, b.x, b.z);
      let top = -Infinity;
      for (let t = 0; t < 4; t += DT) {
        if (isGrounded(only, b) && gap(p, b.x, b.z) > 0 && gap(p, b.x, b.z) < 1.5 && top < p.h) b.vy = 8.8;
        stepWalk(only, b, dx, dz, DT, false);
        top = Math.max(top, b.y);
      }
      assert.ok(top > p.roof!.top - 1, `up to ${top}, of ${p.roof!.top}`);
      assert.ok((b.x - x) * dx + (b.z - z) * dz > 3, 'and over');
      assert.ok(floorAt(only, b.x, b.z, b.y) <= b.y + 1e-6);
    }
  }
});

test('it has its place in the vote before Random, which can pick it, and in the beta Map option', () => {
  assert.deepEqual(CHOICES, ['city', 'island', 'suburbs', 'forest', 'neon', 'random']);
  assert.equal(CHOICE_NAMES.neon, 'Neon');
  assert.deepEqual(manifest.testOptions![0]!.choices.map((c) => c.value), ['vote', ...MAP_KINDS]);
  assert.deepEqual(testPicks({ map: 'neon' }), { map: 'neon' });
  const vote = (seed: number, choice: number) => {
    const match = new Match(['a'], seeded(seed));
    match.vote('a', choice);
    while (match.phase === 'pick') match.tick();
    return match.arena!.kind;
  };
  MAP_KINDS.forEach((kind, i) => assert.equal(vote(3, i), kind));
  assert.deepEqual(new Set(Array.from({ length: 60 }, (_, seed) => vote(seed + 1, 5))), new Set(MAP_KINDS));
  // A number past the end is no vote at all.
  const match = new Match(['a', 'b'], seeded(1));
  match.vote('a', 6);
  assert.equal(match.votes.size, 0);
  // Bots vote for it too, and the server takes it from a browser.
  const votes = new Set<number>();
  for (let seed = 0; seed < 60; seed++) {
    const m = new Match(['x', 'y'], seeded(seed * 31 + 1));
    const bot = new Bot('x', seeded(seed * 17 + 5));
    for (let i = 0; i < 20 * 5; i++) [bot.think(m), m.tick()];
    votes.add(m.votes.get('x')!);
  }
  assert.deepEqual([...votes].sort(), [0, 1, 2, 3, 4, 5]);
  const made = game.create({ players: [{ id: 'a', name: 'a', isBot: false }, { id: 'b', name: 'b', isBot: false }], options: {}, testOptions: {}, every() {}, sync() {}, finish() {} } as never);
  made.onAction('a', { vote: 4 });
  assert.deepEqual((made.view('a') as { votes: unknown }).votes, { a: 4 });
});

const ANY_MAP = ['ufoAt', 'chickenAt', 'discoAt', 'lowGravityAt'] as const;
const ONE_MAP = ['squatchAt', 'pigeonAt', 'pirateAt', 'gnomeAt', 'tsunamiAt', 'krakenAt', 'zooAt', 'nightAt', 'mushroomAt'] as const;

test('only the events that come on any map come here', () => {
  const came = new Set<string>();
  for (let seed = 0; seed < 60; seed++) {
    const match = new Match(['a'], seeded(seed * 13 + 1));
    match.useMap('neon', seed);
    for (const at of ONE_MAP) assert.equal(match[at], Infinity, at);
    for (const at of ANY_MAP) if (match[at] < Infinity) came.add(at);
  }
  assert.deepEqual(came, new Set(ANY_MAP));
  // Not even when they're asked for.
  const match = new Match(['a'], seeded(1), { map: 'neon', sasquatch: true, pigeon: true, pirates: true, gnomes: true, tsunami: true, kraken: true, zoo: true, night: true, mushrooms: true });
  while (match.phase === 'pick') match.tick();
  for (const at of ONE_MAP) assert.equal(match[at], Infinity, at);
});

test('bots finish whole games, with each any-map event, and nobody is left stuck or under the ground', () => {
  const events = [{}, { ufos: 2 }, { chickens: true }, { disco: true }, { gravity: true }, { ufos: 1, chickens: true, disco: true, gravity: true }];
  let [knockouts, trips, aliens, eggs] = [0, 0, 0, 0];
  const quiet = { ufos: 0, chickens: false, disco: false, gravity: false };
  for (const [n, event] of [...events, ...events].entries()) {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const match = new Match(ids, seeded(n * 29 + 4), { ...quiet, ...event, map: 'neon' }, 'limited', 'none', ids);
    const bots = ids.map((id, i) => new Bot(id, seeded(n * 60 + i)));
    const since = new Map<string, { x: number; z: number; t: number }>();
    let [disco, low] = [false, false];
    for (let t = 0; t < 500 && match.phase !== 'done'; t += DT) {
      for (const bot of bots) bot.think(match);
      match.tick();
      aliens = Math.max(aliens, match.aliens.length);
      eggs += match.eggs.length;
      disco ||= match.discoLeft() > 0;
      low ||= match.gravity() < 0.9;
      for (const p of match.players) {
        if (!p.alive || p.riding || p.gliding) {
          since.delete(p.id);
          continue;
        }
        if (isAboard(p)) trips++;
        else assert.ok(p.y >= groundAt(match.arena!, p.x, p.z) - 0.3, `${n}: ${p.id} is under the ground`);
        // Hiding or waiting is fine for a while, but nobody stays in one place for the whole fight.
        const was = since.get(p.id);
        if (!was || Math.hypot(was.x - p.x, was.z - p.z) > 3) since.set(p.id, { x: p.x, z: p.z, t });
        else assert.ok(t - was.t < 60, `${n}: ${p.id} has been at ${p.x}, ${p.z} since ${was.t}`);
      }
    }
    assert.equal(match.phase, 'done', `game ${n} ended`);
    knockouts += match.players.reduce((sum, p) => sum + p.kills, 0);
    if ('disco' in event) assert.ok(disco, 'the disco came');
    if ('gravity' in event) assert.ok(low, 'gravity dropped');
  }
  assert.ok(knockouts > 20, `${knockouts} knockouts`);
  assert.ok(trips > 0 && aliens > 0 && eggs > 0, `${trips} ${aliens} ${eggs}`);
});

const attribute = (g: THREE.BufferGeometry, name: string) => g.getAttribute(name) as THREE.BufferAttribute;

test('the ground that is drawn is the ground you walk on, in one piece, with the grid and the roads on it', () => {
  for (const a of towns.slice(0, 6)) {
    const g = neonGround(a, 700);
    const [at, more] = [attribute(g, 'position'), attribute(g, 'aMore')];
    let roads = 0;
    for (let i = 0; i < at.count; i += 3) {
      const corner = (k: number) => [at.getX(i + k), at.getY(i + k), at.getZ(i + k)] as const;
      const [x, y, z] = [0, 1, 2].map((n) => (corner(0)[n]! + corner(1)[n]! + corner(2)[n]!) / 3) as [number, number, number];
      // The flat land goes on underneath the mountains.
      const ground = groundAt(a, x, z);
      assert.ok(Math.abs(y - ground) < 1e-3 || y === 0, `${a.seed}: ${y}, not ${ground}`);
      const half = more.getY(i);
      if (half > 0) {
        roads++;
        assert.ok(half === MAIN_ROAD || half === CROSS_ROAD);
        for (let k = 0; k < 3; k++) assert.ok(Math.abs(Math.abs(more.getX(i + k)) - half) < 1e-3 && more.getY(i + k) === half, 'it knows how far across the road it is');
      }
    }
    assert.ok(roads > 10);
  }
  assert.ok(GRID > 2);
});

test('it takes fewer draws than the City, with no more lights and no textures it doesn\'t use, and only High glows', () => {
  const count = (kind: MapKind, level: Level) => {
    const world = createWorld(buildArena(kind, 7), LEVELS[level]);
    world.follow(0, 0);
    let [draws, triangles, lights] = [0, 0, 0];
    const materials = new Set<THREE.Material>();
    world.group.traverseVisible((node) => {
      if (node instanceof THREE.Light) lights++;
      if (!(node instanceof THREE.Mesh)) return;
      draws++;
      materials.add(node.material as THREE.Material);
      const shape = node.geometry as THREE.BufferGeometry;
      triangles += ((shape.index ?? attribute(shape, 'position')).count / 3) * (node instanceof THREE.InstancedMesh ? node.count : 1);
    });
    return { draws, triangles, lights, materials, world };
  };
  for (const level of ['low', 'medium', 'high'] as const) {
    const [neon, city] = [count('neon', level), count('city', level)];
    assert.ok(neon.draws < city.draws * 0.6, `${level}: ${neon.draws} draws against ${city.draws}`);
    assert.ok(neon.triangles < city.triangles * 1.05, `${level}: ${neon.triangles} triangles against ${city.triangles}`);
    assert.equal(neon.lights, city.lights);
    assert.ok([...neon.materials].filter((m) => (m as THREE.MeshStandardMaterial).map).length <= 1, 'only the signs are a picture');
    // The glow is a number the shaders are given, and it follows the level straight away.
    const shader = { vertexShader: '', fragmentShader: '#include <opaque_fragment>', uniforms: {} as Record<string, { value: number }> };
    [...neon.materials].find((m) => m.customProgramCacheKey().includes('neon-ground'))!.onBeforeCompile(shader as never, null as never);
    const glow = () => shader.uniforms.uGlow!.value;
    assert.equal(glow() > 1, level === 'high');
    neon.world.setRung(LEVELS.high);
    assert.ok(glow() > 1);
    neon.world.setRung(LEVELS.low);
    assert.equal(glow(), 1);
  }
});

test('nothing flashes: signs breathe slower than once every 2 seconds, and only a little', () => {
  assert.ok(SIGN_PULSE >= 2);
  for (const a of towns) {
    const signs = neonSigns(a, { value: 1 })!;
    const { color } = signs.mesh.material as THREE.MeshBasicMaterial;
    let [low, high, turns, was, up] = [Infinity, -Infinity, 0, 1, true];
    for (let t = 0; t < 60; t += 1 / 30) {
      signs.update(t);
      [low, high] = [Math.min(low, color.r), Math.max(high, color.r)];
      if (color.r > was !== up) [up, turns] = [!up, turns + 1];
      was = color.r;
    }
    assert.ok(turns / 2 <= 60 / 2, `${turns / 2} times a minute`);
    assert.ok(low > 0.8 && high <= 1);
    // The arcade, the roller rink, the diner and the video store are always there.
    assert.ok(attribute(signs.mesh.geometry, 'position').count / 6 >= 4, `${a.seed} has signs`);
  }
});

test('big things keep off the colors that mean something: health\'s green, loot\'s gold and the red of being hit', () => {
  const hue = new THREE.Color();
  const hsl = { h: 0, s: 0, l: 0 };
  for (const color of [NEON.grid, NEON.townGrid, NEON.roadLine, NEON.mountainEdge, NEON.crateEdge, NEON.rockEdge, ...NEON.edges, ...NEON.leaves]) {
    hue.set(color).getHSL(hsl);
    const turn = hsl.h * 360;
    assert.ok(turn > 12 && turn < 30 || turn > 180 && turn < 335, `#${color.toString(16)} is at ${turn}`);
  }
  for (const dark of [NEON.ground, NEON.pavement, NEON.road, NEON.mountain, NEON.cover, ...NEON.walls]) assert.ok(hue.set(dark).getHSL(hsl).l < 0.3);
});

test('each thing is drawn where it stops you, and people get a light edge without changing anyone else\'s', () => {
  const a = towns[1]!;
  for (const look of ['building', 'pyramid', 'cube', 'wall', 'crate', 'car', 'rock'] as const) {
    for (const b of a.boxes.filter((o) => o.look === look).slice(0, 12)) {
      const faces = new NeonFaces();
      drawNeon(faces, b, a);
      const g = faces.geometries()[0]!;
      g.computeBoundingBox();
      const { min, max } = g.boundingBox!;
      const slack = 0.15;
      for (const [p, q] of [[min.x, b.x0], [max.x, b.x1], [min.z, b.z0], [max.z, b.z1], [max.y, b.roof?.top ?? b.h]] as const) assert.ok(Math.abs(p - q) < slack, `${look}: ${p} against ${q}`);
      for (const name of ['position', 'normal', 'aEdge', 'aLine', 'aMore']) assert.ok([...attribute(g, name).array].every(Number.isFinite), `${look} ${name}`);
    }
  }
  const [lit, plain] = [createPerson('#ff5a5a', 1).group, createPerson('#ff5a5a', 1).group];
  const looks = (root: THREE.Object3D) => {
    const all: THREE.Material[] = [];
    root.traverse((node) => node instanceof THREE.Mesh && all.push(node.material as THREE.Material));
    return all;
  };
  const before = looks(plain);
  rimLight(lit);
  const after = looks(lit);
  rimLight(lit);
  assert.deepEqual(looks(lit).map((m) => m.uuid), after.map((m) => m.uuid), 'only once');
  assert.ok(after.filter((m, i) => m !== before[i]).length > 20);
  assert.ok(looks(plain).every((m, i) => m === before[i] && !m.customProgramCacheKey().includes('neon')));
});
