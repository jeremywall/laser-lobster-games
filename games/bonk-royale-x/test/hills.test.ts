import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildArena, canSee, floorAt, groundAt, HALF, HILLS, INLAND, MAP_KINDS, padAt, rayHit, SHORE } from '../src/arena.ts';
import type { Arena, Hill } from '../src/arena.ts';
import { findWay, isGrounded, stepWalk } from '../src/physics.ts';
import type { Body } from '../src/physics.ts';
import { isCaught, TSUNAMI_DEPTH } from '../src/tsunami.ts';

const SEEDS = [1, 77, 1234];

/** An empty map with one hill, `h` high and `r` across, in the middle. */
function oneHill(h = 8, r = 40): Arena {
  const a = buildArena('forest', 5);
  const hill: Hill = { x: 0, z: 0, r, h };
  Object.assign(a, { boxes: [], trees: [], pickups: [], pads: [], hills: [hill], peak: h + 0.5 });
  return a;
}

test('the Island and the Forest have hills, the same every time; the City and the Suburbs stay flat', () => {
  for (const kind of MAP_KINDS) {
    for (const seed of SEEDS) {
      const a = buildArena(kind, seed);
      if (kind === 'city' || kind === 'suburbs') {
        assert.equal(a.hills.length, 0, kind);
        assert.equal(groundAt(a, 10, 10), 0);
        continue;
      }
      assert.equal(a.hills.length, HILLS[kind]!.count, kind);
      assert.deepEqual(buildArena(kind, seed).hills, a.hills, 'built the same from the seed');
      let top = 0;
      for (let x = -HALF; x <= HALF; x += 4) for (let z = -HALF; z <= HALF; z += 4) top = Math.max(top, groundAt(a, x, z));
      assert.ok(top > 4, `${kind} ${seed}: something worth climbing (${top.toFixed(1)})`);
      assert.ok(top < a.peak, 'nothing higher than the peak');
    }
  }
});

test('the beach and the Forest\'s edge stay flat', () => {
  for (const seed of SEEDS) {
    const island = buildArena('island', seed);
    for (let i = 0; i < 360; i++) {
      const angle = (i / 360) * Math.PI * 2;
      for (const out of [INLAND - 7, INLAND, 180, SHORE]) assert.equal(groundAt(island, Math.sin(angle) * out, Math.cos(angle) * out), 0);
    }
    const forest = buildArena('forest', seed);
    for (let at = -HALF; at <= HALF; at += 2) {
      for (const edge of [-HALF + 11, HALF - 11]) {
        assert.equal(groundAt(forest, at, edge), 0);
        assert.equal(groundAt(forest, edge, at), 0);
      }
    }
  }
});

test('everything stands on the ground: boxes, trees, pickups and pads', () => {
  for (const kind of ['island', 'forest'] as const) {
    for (const seed of SEEDS) {
      const a = buildArena(kind, seed);
      let raised = 0;
      for (const b of a.boxes) {
        const y = b.y ?? 0;
        const under = [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]].map(([x, z]) => groundAt(a, x!, z!));
        assert.ok(y <= Math.min(...under) + 1e-9, `${kind} ${b.look} doesn't float`);
        assert.ok(Math.max(...under) - y <= 0.8 + 1e-9, `${kind} ${b.look} isn't too tilted`);
        assert.ok(b.h > y, 'its top is above its bottom');
        if (y > 1) raised++;
      }
      assert.ok(raised > 5, `${kind} ${seed}: some things stand up on the hills (${raised})`);
      for (const t of a.trees) assert.equal(t.y, groundAt(a, t.x, t.z));
      for (const p of a.pickups) assert.equal(p.y, groundAt(a, p.x, p.z));
      assert.ok(a.pads.length >= 8, `${kind} ${seed}: pads still fit (${a.pads.length})`);
      for (const p of a.pads) {
        assert.equal(p.y, groundAt(a, p.x, p.z));
        assert.equal(padAt(a, p.x, p.z, p.y!), a.pads.indexOf(p), 'standing on it works');
        assert.equal(padAt(a, p.x, p.z, p.y! + 1), -1, 'jumping over it doesn\'t');
      }
      assert.ok(a.boxes.filter((b) => b.look === (kind === 'island' ? 'hut' : 'cabin')).length >= 10, 'still plenty of huts or cabins');
    }
  }
});

test('walking up a hill and back down keeps your feet on the ground the whole way', () => {
  const a = oneHill();
  const b: Body = { x: 0, y: 0, z: -45, vy: 0 };
  b.y = floorAt(a, b.x, b.z, 0);
  for (let i = 0; i < 20 * 10; i++) {
    stepWalk(a, b, 0, 1, 0.05, false);
    assert.ok(isGrounded(a, b), `up, step ${i}`);
    assert.ok(Math.abs(b.y - groundAt(a, b.x, b.z)) < 1e-9);
  }
  assert.ok(b.z > 40, 'went all the way over');
  for (let i = 0; i < 20 * 10; i++) {
    stepWalk(a, b, 0, -1, 0.05, false);
    assert.ok(isGrounded(a, b), `back, step ${i}`);
  }
  // Jumping still works, and you land back on the slope.
  b.x = 10;
  b.z = 10;
  b.y = groundAt(a, b.x, b.z);
  b.vy = 8.8;
  let landed = false;
  for (let i = 0; i < 40 && !landed; i++) landed = stepWalk(a, b, 1, 0, 0.05, false);
  assert.ok(landed);
  assert.ok(Math.abs(b.y - groundAt(a, b.x, b.z)) < 1e-9);
});

test('hills stop shots and hide people behind them, but shots over the top get through', () => {
  const a = oneHill(8, 40);
  // Two people either side of the hill, on flat ground, can't see each other.
  assert.ok(!canSee(a, 0, 1.55, -45, 0, 1, 45));
  const reach = rayHit(a, 0, 1.55, -45, 0, 0, 1, 90);
  assert.ok(reach > 5 && reach < 45, `${reach}`);
  assert.ok(Math.abs(1.55 - groundAt(a, 0, -45 + reach)) < 0.05, 'stops where the ray meets the slope');
  // From the top you can see down both sides.
  const top = groundAt(a, 0, 0) + 1.55;
  assert.ok(canSee(a, 0, top, 0, 0, 1, 45));
  assert.ok(canSee(a, 0, top, 0, 0, 1, -45));
  // High enough, a shot goes right over.
  assert.equal(rayHit(a, 0, 12, -45, 0, 0, 1, 90), 90);
  // A shot into the slope stops there.
  const down = rayHit(a, 0, top, 0, 0, -Math.SQRT1_2, Math.SQRT1_2, 100);
  assert.ok(Math.abs(top - down * Math.SQRT1_2 - groundAt(a, 0, down * Math.SQRT1_2)) < 0.05);
  // On flat ground away from the hill, it's the same as ever.
  assert.ok(Math.abs(rayHit(a, 100, 2, 100, 0, -1, 0, 50) - 2) < 1e-9);
});

test('walking round finds the way up a hill rather than around it', () => {
  const a = oneHill(10, 30);
  const b: Body = { x: 0, y: 0, z: -25, vy: 0 };
  b.y = groundAt(a, b.x, b.z);
  const way = findWay(a, b, 0);
  assert.equal(way.heading, 0);
  assert.equal(way.hop, false);
});

test('the tsunami can\'t catch anyone high up a hill', () => {
  const a = oneHill(8, 40);
  const high = { x: 0, y: groundAt(a, 0, 20), z: 20 };
  assert.ok(high.y >= TSUNAMI_DEPTH);
  assert.ok(!isCaught(0, 20, high));
  const low = { x: 0, y: groundAt(a, 0, 39), z: 39 };
  assert.ok(isCaught(0, 39, low));
});
