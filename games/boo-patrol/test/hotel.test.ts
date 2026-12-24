import assert from 'node:assert/strict';
import { test } from 'node:test';
import { first, floors, second } from '../src/floors.ts';
import { crossing, middle, RADIUS, starts, trapHomes, van, vanDistance } from '../src/hotel.ts';
import type { Floor } from '../src/hotel.ts';
import { stepsTo, walkSteps } from '../src/paths.ts';
import { FRAGILE, PROPS, TRAP_REACH } from '../src/tuning.ts';

/** The same test on every floor. */
function onEveryFloor(name: string, check: (floor: Floor) => void) {
  for (const floor of floors) test(`${floor.name}: ${name}`, () => check(floor));
}
/** Something standing in every nook at once. */
const everyNook = (floor: Floor) => floor.nooks.map((_, nook) => ({ nook, kind: 'lamp' as const }));
/** Whether a spot is inside a room. */
const inside = (r: Floor['rooms'][number], { x, z }: { x: number; z: number }) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;

onEveryFloor('you can walk from the van to every room, every hiding place and both traps', (floor) => {
  const fromVan = stepsTo(floor, starts[0]!.x, starts[0]!.z);
  for (const r of floor.rooms) {
    const spot = { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 };
    floor.pushOut(spot);
    const steps = stepsTo(floor, spot.x, spot.z, 1.5);
    assert.ok(Number.isFinite(walkSteps(starts[0]!, steps)), r.name);
  }
  for (const s of floor.places) {
    const mid = middle(s);
    const reach = Math.hypot(s.x1 - s.x0, s.z1 - s.z0) / 2 + RADIUS + 0.4;
    assert.ok(Number.isFinite(walkSteps(starts[0]!, stepsTo(floor, mid.x, mid.z, reach))), `${s.kind} at ${mid.x}, ${mid.z}`);
  }
  for (const t of trapHomes) {
    assert.ok(Number.isFinite(walkSteps(t, fromVan)));
    assert.ok(vanDistance(t) < 2.5);
  }
});

onEveryFloor('every room has at least two ways in', (floor) => {
  for (const r of floor.rooms) {
    if (r.id === 'drive') continue;
    const ways = floor.doors.filter((d) => (d.across
      ? d.x > r.x0 && d.x < r.x1 && (d.z === r.z0 || d.z === r.z1)
      : d.z > r.z0 && d.z < r.z1 && (d.x === r.x0 || d.x === r.x1)));
    assert.ok(ways.length >= 2, `${r.name} has ${ways.length}`);
  }
});

onEveryFloor('nothing stands in a doorway, and nobody starts inside something', (floor) => {
  for (const d of floor.doors) {
    for (const off of [-d.wide / 2 + 0.6, 0, d.wide / 2 - 0.6]) {
      for (const side of [-1, 0, 1]) {
        const at = d.across ? { x: d.x + off, z: d.z + side } : { x: d.x + side, z: d.z + off };
        const moved = { ...at };
        floor.pushOut(moved, RADIUS, everyNook(floor));
        assert.ok(Math.hypot(moved.x - at.x, moved.z - at.z) < 0.01, `something at ${at.x}, ${at.z}`);
      }
    }
  }
  for (const s of starts) {
    const moved = { ...s };
    floor.pushOut(moved, RADIUS, everyNook(floor));
    assert.deepEqual(moved, s);
  }
});

onEveryFloor('a trap can never slide anywhere out of reach', (floor) => {
  /** Everywhere something this wide fits, on a grid. */
  const spots = (radius: number, props: ReturnType<typeof everyNook>) => {
    const found: { x: number; z: number }[] = [];
    for (let x = -21.6; x <= 21.6; x += 0.3) {
      for (let z = -15.6; z <= 15.6; z += 0.3) {
        if (floor.solids.some((s) => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1)) continue;
        const b = { x, z };
        floor.pushOut(b, radius, props);
        if (Math.hypot(b.x - x, b.z - z) < 0.01) found.push({ x, z });
      }
    }
    return found;
  };
  // Somewhere to stand is no use if you can't walk there.
  const fromVan = stepsTo(floor, starts[0]!.x, starts[0]!.z);
  const steps = [-0.3, 0, 0.3];
  const walkable = (s: { x: number; z: number }) => steps.some((dx) => steps.some((dz) => Number.isFinite(walkSteps({ x: s.x + dx, z: s.z + dz }, fromVan))));
  const standing = spots(RADIUS, everyNook(floor)).filter(walkable);
  for (const props of [everyNook(floor), []]) {
    for (const t of spots(0.35, props)) {
      const near = standing.some((s) => Math.hypot(s.x - t.x, s.z - t.z) < TRAP_REACH - 0.1 && !floor.wallBetween(s.x, s.z, t.x, t.z));
      assert.ok(near, `nobody can reach ${t.x.toFixed(1)}, ${t.z.toFixed(1)}`);
    }
  }
});

onEveryFloor('nothing overlaps, apart from walls meeting', (floor) => {
  const things = [...floor.solids, ...floor.nooks].filter((s) => s.kind !== 'wall' && s.kind !== 'hedge');
  for (const [i, a] of things.entries()) {
    for (const b of [...things.slice(i + 1), ...floor.solids.filter((s) => s.kind === 'wall')]) {
      const over = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.02 && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 0.02;
      assert.ok(!over, `${a.kind} at ${middle(a).x}, ${middle(a).z} overlaps a ${b.kind}`);
    }
  }
});

onEveryFloor('hiding places are spread over the hotel, with some in every room', (floor) => {
  for (const r of floor.rooms) {
    if (r.id === 'drive') continue;
    const count = floor.hides.filter((s) => inside(r, middle(s))).length;
    assert.ok(count >= 3, `${r.name} has ${count}`);
  }
});

test('walls stop a beam, and furniture only catches one that points at it', () => {
  assert.equal(first.wallBetween(-6, -12, -10, -13), true);
  assert.equal(first.wallBetween(-15, -13, -15, -5), false, 'over the sofa');
  const west = first.shine(-6, -12.5, -Math.PI / 2);
  assert.ok(west.x > -8 && west.hide === null);
  const sofa = first.hides.findIndex((s) => s.kind === 'sofa');
  assert.equal(first.shine(-15, -13, 0).hide, sofa);
  assert.equal(first.shine(-15, -13, Math.PI).hide, null);
  assert.equal(first.shine(van.x1 + 3, -20, 0).hide, null, 'too far from the plant');
});

test('crossing finds where two lines cross, but not where they only meet at an end', () => {
  const at = crossing({ x: 0, z: 0 }, { x: 2, z: 2 }, { x: 2, z: 0 }, { x: 0, z: 2 })!;
  assert.ok(Math.abs(at.x - 1) < 1e-9 && Math.abs(at.z - 1) < 1e-9);
  assert.equal(crossing({ x: 0, z: 0 }, { x: 1, z: 1 }, { x: 2, z: 0 }, { x: 1, z: 1 }), null);
  assert.equal(crossing({ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 0, z: 1 }, { x: 1, z: 1 }), null);
});

onEveryFloor('everything breakable is indoors, and there is something of every kind', (floor) => {
  for (const kind of Object.keys(FRAGILE)) assert.ok(floor.fragiles.some((f) => f.kind === kind), kind);
  assert.equal(floor.fragiles.filter((f) => f.kind === 'chandelier').length, 1);
  for (const f of floor.fragiles) assert.notEqual(floor.roomAt(f.x, f.z).id, 'drive');
});

test('the second floor has a kitchen to raid, and enough nooks for the pretenders to move between', () => {
  assert.equal(second.roomAt(second.larder!.x, second.larder!.z).id, 'kitchen');
  assert.ok(second.nooks.length >= PROPS + 6);
  assert.deepEqual(['restaurant', 'ballroom'].filter((id) => !second.rooms.some((r) => r.id === id)), []);
});

test('a lamp, chair or plant is in the way and catches a beam, but only while it is there', () => {
  const there = [{ nook: 0, kind: 'chair' as const }];
  const { x, z } = middle(second.nooks[0]!);
  const walker = { x: x + 0.3, z };
  second.pushOut(walker);
  assert.deepEqual(walker, { x: x + 0.3, z });
  second.pushOut(walker, RADIUS, there);
  assert.ok(Math.hypot(walker.x - x, walker.z - z) > RADIUS);
  assert.equal(second.shine(x, z + 4, Math.PI).hide, null);
  assert.equal(second.shine(x, z + 4, Math.PI, there).hide, second.hides.length);
});
