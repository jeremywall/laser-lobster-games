import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AMMO_COUNT, buildArena, BUSH_COUNT, DISGUISE_COUNT, DISGUISES_ON, groundAt, HALF, isFree, isInside, LOOT_COUNT, MAP_KINDS, nearestFree, SHORE, TRASHCAN_COUNT, trunkRadius, VEHICLES_ON } from '../src/arena.ts';
import type { Arena, MapKind } from '../src/arena.ts';
import { DISGUISES, isDisguise } from '../src/disguise.ts';
import type { DisguiseKind } from '../src/disguise.ts';
import { PICKUPS, WEAPONS } from '../src/shared.ts';
import { VEHICLE_KINDS } from '../src/vehicles.ts';
import { drive, DT, near, still } from './drive.ts';
import { mapOf } from './maps.ts';

/** What lies about on every map, and where: all looked at on the same few maps, so they're only built once. */
const SEEDS = [1, 5, 99];
/** And a few more, for what's only true on the whole. */
const MORE = [...SEEDS, 101, 202, 303, 404, 505];

const endless = new Map<string, Arena>();
/** The same map for a game with endless ammo, which has no ammo boxes. */
function endlessOf(kind: MapKind, seed: number): Arena {
  const key = `${kind} ${seed}`;
  if (!endless.has(key)) endless.set(key, buildArena(kind, seed, false));
  return endless.get(key)!;
}

test('every map builds the same way from the same seed, with pickups in the open', () => {
  for (const kind of MAP_KINDS) {
    for (const seed of SEEDS) {
      const a = mapOf(kind, seed);
      assert.deepEqual(buildArena(kind, seed), a, `${kind} ${seed}`);
      assert.ok(a.pickups.length >= 30, `${kind} has ${a.pickups.length} pickups`);
      for (const p of a.pickups) assert.ok(isFree(a, p.x, p.z, 1), `${kind} pickup at ${p.x},${p.z}`);
      assert.ok(a.boxes.length > 20, `${kind} has ${a.boxes.length} boxes`);
    }
    // And another way from another seed.
    for (const list of ['loot', 'vehicles', 'pads'] as const) assert.notDeepEqual(mapOf(kind, 1)[list], mapOf(kind, 5)[list], `${kind}'s ${list}`);
  }
});

test('ammo boxes are all around every map, but not with endless ammo, and nothing else moves', () => {
  for (const kind of MAP_KINDS) {
    const [limited, endless] = [mapOf(kind, 5), endlessOf(kind, 5)];
    const boxes = limited.pickups.filter((p) => p.kind === 'ammo');
    assert.equal(boxes.length, AMMO_COUNT, kind);
    assert.deepEqual(limited.pickups.filter((p) => p.kind !== 'ammo'), endless.pickups);
    assert.deepEqual(limited.boxes, endless.boxes);
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const here = boxes.filter((b) => b.x * sx > 0 && b.z * sz > 0).length;
      assert.ok(here >= 4, `${kind}: ${here} in one quarter`);
    }
  }
});

test('every map has 12 loot boxes, in the open, spread out', () => {
  assert.equal(LOOT_COUNT, 12);
  for (const kind of MAP_KINDS) {
    for (const seed of SEEDS) {
      const arena = mapOf(kind, seed);
      assert.equal(arena.loot.length, 12, `${kind} ${seed}`);
      assert.deepEqual(endlessOf(kind, seed).loot, arena.loot, 'ammo boxes or not');
      for (const box of arena.loot) {
        assert.ok(isInside(arena, box.x, box.z, 5) && isFree(arena, box.x, box.z, 2.5), kind);
        for (const o of [...arena.loot.filter((l) => l !== box), ...arena.pickups, ...arena.pads]) {
          assert.ok(Math.hypot(o.x - box.x, o.z - box.z) > 2.9, `${kind}: too close to something`);
        }
      }
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
        assert.ok(arena.loot.some((b) => b.x * sx > 0 && b.z * sz > 0), `${kind} ${seed}: none in one quarter`);
      }
    }
  }
});

test('every map has 16 vehicles in the open, spread out, facing somewhere they can drive', () => {
  for (const map of MAP_KINDS) {
    for (const seed of SEEDS) {
      const arena = mapOf(map, seed);
      const { vehicles } = arena;
      assert.equal(vehicles.length, 16, `${map} ${seed}`);
      for (const kind of VEHICLE_KINDS) assert.equal(vehicles.filter((v) => v.kind === kind).length, VEHICLES_ON[map][kind], `${map} ${kind}`);
      for (const v of vehicles) {
        assert.ok(isInside(arena, v.x, v.z, 5) && isFree(arena, v.x, v.z, 2), map);
        near(v.y, groundAt(arena, v.x, v.z), 1e-9);
        for (const o of [...vehicles.filter((l) => l !== v), ...arena.pickups, ...arena.pads, ...arena.loot]) assert.ok(Math.hypot(o.x - v.x, o.z - v.z) > 3.4, `${map}: too close to something`);
        // Straight ahead with the gas down, it gets away without a scratch.
        const d = still(v.x, v.z, v.yaw, v.y);
        drive({ ...arena, pads: [] }, v.kind, d, 1.2, 0, 1, DT, (crash) => assert.ok(crash < 9, `${map} ${seed}: crashed at ${crash}`));
        assert.ok(Math.hypot(d.x - v.x, d.z - v.z) > 4, `${map} ${seed} ${v.kind} got nowhere`);
        // Cars are out on the road.
        if (v.kind === 'car') assert.ok(arena.strips.some((s) => s.look === 'road' && v.x > s.x0 && v.x < s.x1 && v.z > s.z0 && v.z < s.z1));
      }
    }
  }
  assert.equal(VEHICLES_ON.forest.car + VEHICLES_ON.island.car, 0, 'regular cars are only in the City and the Suburbs');
  for (const map of MAP_KINDS) {
    assert.ok(VEHICLES_ON[map].car <= 4, `${map}: only a few regular cars`);
    for (const kind of VEHICLE_KINDS) if (kind !== 'car') assert.ok(VEHICLES_ON[map][kind] >= 2, `${map} has no ${kind}`);
  }
});

test('each map has its own two disguises to find, and real ones to blend in with', () => {
  for (const kind of MAP_KINDS) {
    for (const seed of SEEDS) {
      const arena = mapOf(kind, seed);
      const found = arena.pickups.filter((p) => isDisguise(p.kind)).map((p) => p.kind);
      assert.deepEqual([...new Set(found)].sort(), [...DISGUISES_ON[kind]].sort());
      assert.equal(found.length, DISGUISE_COUNT);
      const real: Record<DisguiseKind, number> = {
        bush: arena.bushes.length, trashcan: arena.trashcans.length, gnome: arena.gnomes.length,
        crate: arena.boxes.filter((b) => b.look === 'crate').length,
        tree: arena.trees.filter((t) => t.kind === 'pine').length, palm: arena.trees.filter((t) => t.kind === 'palm').length,
      };
      for (const d of DISGUISES_ON[kind]) assert.ok(real[d] >= 30, `${real[d]} of ${d} in the ${kind}`);
      for (const o of [...arena.bushes, ...arena.trashcans]) assert.ok(isFree(arena, o.x, o.z, 0.4));
      assert.ok(arena.bushes.length <= BUSH_COUNT * 2 && arena.trashcans.length <= TRASHCAN_COUNT);
      // They come last, and aren't solid, so the same map is the same map with or without ammo boxes.
      const endless = endlessOf(kind, seed);
      assert.deepEqual(endless.pickups, arena.pickups.filter((p) => p.kind !== 'ammo'));
    }
  }
  for (const d of DISGUISES) assert.ok(PICKUPS.includes(d));
});

test('every map has bounce pads, in the open, spread out, away from walls and trees', () => {
  for (const kind of MAP_KINDS) {
    for (const seed of SEEDS) {
      const a = mapOf(kind, seed);
      assert.ok(a.pads.length >= 6, `${kind} ${seed} has ${a.pads.length} pads`);
      for (const p of a.pads) {
        assert.ok(isFree(a, p.x, p.z, 5), `${kind} pad at ${p.x},${p.z} is crowded`);
        for (const t of a.trees) assert.ok(Math.hypot(t.x - p.x, t.z - p.z) > 6 + trunkRadius(t), `${kind} pad under a tree`);
        for (const o of a.pads) if (o !== p) assert.ok(Math.hypot(o.x - p.x, o.z - p.z) >= 40, `${kind} pads too close`);
      }
    }
  }
});

test('the SMG is the most common gun on every map, and there is nearly always a gun near where you land', () => {
  for (const kind of MAP_KINDS) {
    const walks: number[] = [];
    for (const seed of MORE) {
      const arena = mapOf(kind, seed);
      const count = (gun: string) => arena.pickups.filter((p) => p.kind === gun).length;
      for (const gun of ['shotgun', 'sniper', 'rpg']) assert.ok(count('smg') > count(gun), `${kind} ${seed}: ${count('smg')} SMGs, ${count(gun)} ${gun}s`);
      assert.equal(count('flame'), 0, 'the flamethrower is archived');
      const guns = arena.pickups.filter((p) => (WEAPONS as string[]).includes(p.kind));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const ring = (arena.round ? SHORE : HALF) * 0.62;
        const spot = nearestFree(arena, Math.sin(a) * ring, Math.cos(a) * ring, 1);
        walks.push(Math.min(...guns.map((g) => Math.hypot(g.x - spot.x, g.z - spot.z))));
      }
    }
    walks.sort((a, b) => a - b);
    // Walking is 9 units a second, so most are within 3 seconds, and nearly all within 5.
    assert.ok(walks[Math.floor(walks.length * 0.6)]! < 27, `${kind}: ${walks[Math.floor(walks.length * 0.6)]}`);
    assert.ok(walks[Math.floor(walks.length * 0.95)]! < 45, `${kind}: ${walks[Math.floor(walks.length * 0.95)]}`);
  }
});

test('bubble guns are on every map, a bit rarer than the shotgun', () => {
  for (const kind of MAP_KINDS) {
    let [bubbles, shotguns] = [0, 0];
    for (const seed of MORE) {
      const arena = mapOf(kind, seed);
      bubbles += arena.pickups.filter((p) => p.kind === 'bubble').length;
      shotguns += arena.pickups.filter((p) => p.kind === 'shotgun').length;
    }
    // In the same places with endless ammo.
    const spots = (a: Arena) => a.pickups.filter((p) => p.kind === 'bubble');
    for (const seed of SEEDS) assert.deepEqual(spots(endlessOf(kind, seed)), spots(mapOf(kind, seed)));
    assert.ok(bubbles < shotguns && bubbles > shotguns * 0.5, `${kind}: ${bubbles} bubble guns, ${shotguns} shotguns`);
  }
});
