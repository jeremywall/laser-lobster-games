import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crossing, doors, hides, middle, pushOut, RADIUS, rooms, shine, solids, starts, trapHomes, van, vanDistance, wallBetween } from '../src/hotel.ts';
import { stepsTo, walkSteps } from '../src/paths.ts';

const fromVan = stepsTo(starts[0]!.x, starts[0]!.z);

test('you can walk from the van to every room, every hiding place and both traps', () => {
  for (const r of rooms) {
    const spot = { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 };
    pushOut(spot);
    const steps = stepsTo(spot.x, spot.z, 1.5);
    assert.ok(Number.isFinite(walkSteps(starts[0]!, steps)), r.name);
  }
  for (const s of hides) {
    const mid = middle(s);
    const reach = Math.hypot(s.x1 - s.x0, s.z1 - s.z0) / 2 + RADIUS + 0.4;
    assert.ok(Number.isFinite(walkSteps(starts[0]!, stepsTo(mid.x, mid.z, reach))), `${s.kind} at ${mid.x}, ${mid.z}`);
  }
  for (const t of trapHomes) {
    assert.ok(Number.isFinite(walkSteps(t, fromVan)));
    assert.ok(vanDistance(t) < 2.5);
  }
});

test('every room has at least two ways in', () => {
  for (const r of rooms) {
    if (r.id === 'drive') continue;
    const ways = doors.filter((d) => (d.across
      ? d.x > r.x0 && d.x < r.x1 && (d.z === r.z0 || d.z === r.z1)
      : d.z > r.z0 && d.z < r.z1 && (d.x === r.x0 || d.x === r.x1)));
    assert.ok(ways.length >= 2, `${r.name} has ${ways.length}`);
  }
});

test('nothing stands in a doorway, and nobody starts inside something', () => {
  for (const d of doors) {
    for (const off of [-d.wide / 2 + 0.6, 0, d.wide / 2 - 0.6]) {
      for (const side of [-1, 0, 1]) {
        const at = d.across ? { x: d.x + off, z: d.z + side } : { x: d.x + side, z: d.z + off };
        const moved = { ...at };
        pushOut(moved);
        assert.ok(Math.hypot(moved.x - at.x, moved.z - at.z) < 0.01, `something at ${at.x}, ${at.z}`);
      }
    }
  }
  for (const s of starts) {
    const moved = { ...s };
    pushOut(moved);
    assert.deepEqual(moved, s);
  }
});

test('nothing overlaps, apart from walls meeting', () => {
  const things = solids.filter((s) => s.kind !== 'wall' && s.kind !== 'hedge');
  for (const [i, a] of things.entries()) {
    for (const b of [...things.slice(i + 1), ...solids.filter((s) => s.kind === 'wall')]) {
      const over = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.02 && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 0.02;
      assert.ok(!over, `${a.kind} at ${middle(a).x}, ${middle(a).z} overlaps a ${b.kind}`);
    }
  }
});

test('hiding places are spread over the hotel, with some in every room', () => {
  for (const r of rooms) {
    if (r.id === 'drive') continue;
    const inside = hides.filter((s) => {
      const { x, z } = middle(s);
      return x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
    });
    assert.ok(inside.length >= 3, `${r.name} has ${inside.length}`);
  }
});

test('walls stop a beam, and furniture only catches one that points at it', () => {
  assert.equal(wallBetween(-6, -12, -10, -13), true);
  assert.equal(wallBetween(-15, -13, -15, -5), false, 'over the sofa');
  const west = shine(-6, -12.5, -Math.PI / 2);
  assert.ok(west.x > -8 && west.hide === null);
  const sofa = hides.findIndex((s) => s.kind === 'sofa');
  assert.equal(shine(-15, -13, 0).hide, sofa);
  assert.equal(shine(-15, -13, Math.PI).hide, null);
  assert.equal(shine(van.x1 + 3, -20, 0).hide, null, 'too far from the plant');
});

test('crossing finds where two lines cross, but not where they only meet at an end', () => {
  const at = crossing({ x: 0, z: 0 }, { x: 2, z: 2 }, { x: 2, z: 0 }, { x: 0, z: 2 })!;
  assert.ok(Math.abs(at.x - 1) < 1e-9 && Math.abs(at.z - 1) < 1e-9);
  assert.equal(crossing({ x: 0, z: 0 }, { x: 1, z: 1 }, { x: 2, z: 0 }, { x: 1, z: 1 }), null);
  assert.equal(crossing({ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 0, z: 1 }, { x: 1, z: 1 }), null);
});
