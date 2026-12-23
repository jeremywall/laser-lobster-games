import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GOOD_AIR, strength } from '../src/air.ts';
import { AIR, cartSpot, CHECKPOINTS, DUCTS, FINISH, inside, progressAt, ROOMS, routeAt, SHREDDERS, SOLIDS, WINDOW_Z } from '../src/office.ts';
import { solidsNear } from '../src/physics.ts';
import { BODY } from '../src/tuning.ts';

const inRoom = (x: number, y: number, z: number) => ROOMS.some((r) => inside(r, x, y, z, BODY));
const inSolid = (x: number, y: number, z: number, room = BODY) => SOLIDS.some((s) => inside(s, x, y, z, -room));

test('the way through is clear along the floor from the cart to the window, so a ball can always roll it', () => {
  for (let along = 6; along < FINISH; along += 1) {
    const { x, z } = routeAt(along);
    assert.ok(inRoom(x, 1, z), `outside at ${along}`);
    assert.ok(!inSolid(x, 1, z, 1.5), `blocked at ${along}: ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
});

test('progress goes up steadily along the way, and ends at the window', () => {
  for (let along = 0; along < FINISH; along += 3) {
    const { x, z } = routeAt(along);
    assert.ok(Math.abs(progressAt(x, 5, z) - along) < 6, `${along} came out as ${progressAt(x, 5, z)}`);
  }
  assert.ok(Math.abs(progressAt(300, 5, WINDOW_Z) - FINISH) < 1);
});

test('checkpoints go up in order, never more than about 12 seconds apart, and each printer has room to throw you', () => {
  CHECKPOINTS.forEach((c, i) => {
    const next = CHECKPOINTS[i + 1]?.along ?? FINISH;
    assert.ok(next > c.along + 40 && next - c.along < 150, `${i}: ${c.along} to ${next}`);
    for (let far = 0; far < 14; far += 0.5) {
      const [x, z] = [c.x + Math.sin(c.yaw) * far, c.z + Math.cos(c.yaw) * far];
      assert.ok(inRoom(x, c.y, z) && !inSolid(x, c.y, z), `printer ${i} throws you into something`);
    }
    // Never put somewhere further along than you'd got to.
    assert.ok(progressAt(c.x, c.y, c.z) < c.along + 16, `printer ${i} is too far on`);
  });
});

test('there are two ducts, and each one is a good bit shorter than the way round', () => {
  assert.equal(DUCTS.length, 2);
  for (const { from, to, long } of DUCTS) assert.ok(to - from > long.at(-1)! + 15, `${long.at(-1)} against ${to - from}`);
});

test('going through a duct, you get steadily further along', () => {
  for (const { line, from, to } of DUCTS) {
    let last = from - 1;
    for (let i = 1; i < line.length; i++) {
      for (let t = 0; t <= 1; t += 0.05) {
        const [a, b] = [line[i - 1]!, line[i]!];
        const along = progressAt(a.x + (b.x - a.x) * t, 19, a.z + (b.z - a.z) * t);
        assert.ok(along > last - 8 && along > from - 8 && along < to + 8, `${along} after ${last}`);
        last = along;
      }
    }
  }
});

test('there is rising air every little way, and nothing solid standing in a vent', () => {
  const alongs = GOOD_AIR.filter((a) => a.off < 10).map((a) => a.along).sort((a, b) => a - b);
  for (let i = 1; i < alongs.length; i++) assert.ok(alongs[i]! - alongs[i - 1]! < 62, `nothing between ${alongs[i - 1]} and ${alongs[i]}`);
  assert.ok(alongs[0]! < 60 && alongs.at(-1)! > FINISH - 70);
  for (const a of AIR) if (a.kind === 'vent') assert.ok(!inSolid(a.x, 1, a.z, 2), `vent at ${a.x}, ${a.z}`);
});

test('air is strongest in the middle and gone at the edges', () => {
  for (const a of AIR) {
    if (a.kind !== 'vent') continue;
    assert.equal(strength(a, a.x, 5, a.z), 1);
    assert.equal(strength(a, a.x + a.radius, 5, a.z), 0);
    assert.equal(strength(a, a.x, a.reach, a.z), 0);
  }
});

test('shredders and the cart are out of the way of printers, and everyone fits on the cart', () => {
  for (const s of SHREDDERS) for (const c of CHECKPOINTS) assert.ok(Math.hypot(s.x - c.x, s.z - c.z) > 20);
  for (let i = 0; i < 8; i++) {
    const { x, y, z } = cartSpot(i, 8);
    assert.ok(inRoom(x, y, z) && !inSolid(x, y, z), `slot ${i}`);
  }
});

test('nobody has to check everything in the building to see what is near', () => {
  for (const s of SOLIDS) assert.ok(solidsNear((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2).includes(s));
  assert.ok(solidsNear(0, 300).length < 12);
});
