import assert from 'node:assert/strict';
import { test } from 'node:test';
import { strength } from '../src/air.ts';
import { AREAS, BAY, cartSpot, inside, officeFor, pickOrders } from '../src/office.ts';
import type { Office } from '../src/office.ts';
import { ahead } from '../src/place.ts';
import { BODY } from '../src/tuning.ts';
import { dice, HOME, ORDERS } from './help.ts';

const inRoom = (o: Office, x: number, y: number, z: number) => o.rooms.some((r) => inside(r, x, y, z, BODY));
const inSolid = (o: Office, x: number, y: number, z: number, room = BODY) => o.solids.some((s) => inside(s, x, y, z, -room));
/** Runs it for the office in every order there is. */
const everywhere = (check: (o: Office) => void) => { for (const order of ORDERS) check(officeFor(order)); };

test('the way through is clear along the floor from the cart to the window, so a ball can always roll it', () => {
  everywhere((o) => {
    for (let along = 6; along < o.finish; along += 1) {
      const { x, z } = o.routeAt(along);
      assert.ok(inRoom(o, x, 1, z), `outside at ${along} in ${o.order}`);
      assert.ok(!o.solidsNear(x, z).some((s) => inside(s, x, 1, z, -1.5)), `blocked at ${along} in ${o.order}: ${x.toFixed(0)}, ${z.toFixed(0)}`);
    }
  });
});

test('progress goes up steadily along the way, and ends at the window', () => {
  everywhere((o) => {
    for (let along = 0; along < o.finish; along += 3) {
      const { x, z } = o.routeAt(along);
      assert.ok(Math.abs(o.progressAt(x, 5, z) - along) < 6, `${along} came out as ${o.progressAt(x, 5, z)} in ${o.order}`);
    }
    const out = ahead(o.window, BAY.out);
    assert.ok(Math.abs(o.progressAt(out.x, 5, out.z) - o.finish) < 1);
    assert.ok(Math.abs(o.outBy(out)) < 1e-6);
    assert.ok(o.outBy(o.routeAt(10)) < 0);
  });
});

test('only the window is out: nowhere else in the building counts, however the way through bends', () => {
  everywhere((o) => {
    for (const r of o.rooms) {
      if (r.name === 'bay' || r.name === 'outside') continue;
      for (let x = r.x0 + 1; x < r.x1; x += 2) for (let z = r.z0 + 1; z < r.z1; z += 2) assert.ok(o.outBy({ x, z }) <= 0, `${r.name} at ${x}, ${z} is out in ${o.order}`);
    }
    for (const past of [0.1, 3, 10]) assert.ok(o.outBy(ahead(o.window, BAY.out + past)) > 0, `out of the window isn't out in ${o.order}`);
  });
});

test('every order fits: no two areas share any floor, and you can see the night out of the window', () => {
  everywhere((o) => {
    o.sections.forEach((a, i) => o.sections.slice(i + 1).forEach((b) => {
      for (const p of a.rooms) for (const q of b.rooms) assert.ok(p.x1 < q.x0 || q.x1 < p.x0 || p.z1 < q.z0 || q.z1 < p.z0, `${a.plan.name} and ${b.plan.name} in ${o.order}`);
    }));
    for (let far = BAY.out + 8; far < 240; far += 20) for (let across = -50; across <= 50; across += 20) {
      const { x, z } = ahead(o.window, far, across);
      assert.ok(o.rooms.every((r) => r.name === 'outside' || !inside(r, x, 5, z)), `something's outside in ${o.order}`);
    }
  });
});

test('every order has all five areas, a printer and a cord in each, and ends somewhere', () => {
  const exits = new Set<string>();
  everywhere((o) => {
    assert.deepEqual(o.sections.map((s) => s.plan.name), ['mail', ...o.order.map((n) => AREAS[n])]);
    assert.equal(o.checkpoints.length, 12);
    assert.equal(o.switches.length, 5);
    assert.equal(o.ducts.length, 3);
    exits.add(`${o.window.x},${o.window.z},${o.window.turn}`);
    assert.ok(Math.abs(o.finish - HOME.finish) < 1, 'all the same length');
  });
  assert.ok(exits.size > 40, `${exits.size} ways out`);
});

test('the races of a game never start or finish with the same area twice, and every order turns up', () => {
  const random = dice(4);
  const seen = new Set<string>();
  for (let n = 0; n < 400; n++) {
    const orders = pickOrders(5, random);
    assert.equal(new Set(orders.map((o) => o[0])).size, 5);
    assert.equal(new Set(orders.map((o) => o[4])).size, 5);
    for (const o of orders) {
      assert.deepEqual([...o].sort(), [0, 1, 2, 3, 4]);
      seen.add(o.join());
    }
  }
  assert.equal(seen.size, 120);
});

test('checkpoints go up in order, never more than about 12 seconds apart, and each printer has room to throw you', () => {
  everywhere((o) => o.checkpoints.forEach((c, i) => {
    const next = o.checkpoints[i + 1]?.along ?? o.finish;
    assert.ok(next > c.along + 40 && next - c.along < 170, `${i}: ${c.along} to ${next} in ${o.order}`);
    for (let far = 0; far < 14; far += 0.5) {
      const [x, z] = [c.x + Math.sin(c.yaw) * far, c.z + Math.cos(c.yaw) * far];
      assert.ok(inRoom(o, x, c.y, z) && !inSolid(o, x, c.y, z), `printer ${i} throws you into something in ${o.order}`);
    }
    // Never put somewhere further along than you'd got to.
    assert.ok(o.progressAt(c.x, c.y, c.z) < c.along + 16, `printer ${i} is too far on in ${o.order}`);
  }));
});

test('there are three ducts, and each one is a good bit shorter than the way round', () => {
  everywhere((o) => { for (const { from, to, long } of o.ducts) assert.ok(to - from > long.at(-1)! + 15, `${long.at(-1)} against ${to - from} in ${o.order}`); });
});

test('going through a duct, you get steadily further along', () => {
  everywhere((o) => {
    for (const { line, from, to } of o.ducts) {
      let last = from - 1;
      for (let i = 1; i < line.length; i++) {
        for (let t = 0; t <= 1; t += 0.05) {
          const [a, b] = [line[i - 1]!, line[i]!];
          const along = o.progressAt(a.x + (b.x - a.x) * t, 19, a.z + (b.z - a.z) * t);
          assert.ok(along > last - 12 && along > from - 12 && along < to + 12, `${along} after ${last} in ${o.order}, from ${from} to ${to}`);
          last = along;
        }
      }
    }
  });
});

test('there is rising air every little way, and nothing solid standing in a vent', () => {
  everywhere((o) => {
    const alongs = o.goodAir.filter((a) => a.off < 10).map((a) => a.along).sort((a, b) => a - b);
    for (let i = 1; i < alongs.length; i++) assert.ok(alongs[i]! - alongs[i - 1]! < 62, `nothing between ${alongs[i - 1]} and ${alongs[i]} in ${o.order}`);
    assert.ok(alongs[0]! < 60 && alongs.at(-1)! > o.finish - 75, `${alongs.at(-1)} of ${o.finish} in ${o.order}`);
  });
  for (const a of HOME.air) if (a.kind === 'vent' && !a.ceiling) assert.ok(!inSolid(HOME, a.x, 1, a.z, 2), `vent at ${a.x}, ${a.z}`);
});

test('air is strongest in the middle and gone at the edges', () => {
  for (const a of HOME.air) {
    if (a.kind !== 'vent') continue;
    assert.equal(strength(a, a.x, 5, a.z), 1);
    assert.equal(strength(a, a.x + a.radius, 5, a.z), 0);
    assert.equal(strength(a, a.x, a.reach, a.z), 0);
  }
});

test('shredders and the cart are out of the way of printers, and everyone fits on the cart', () => {
  everywhere((o) => { for (const s of o.shredders) for (const c of o.checkpoints) assert.ok(Math.hypot(s.x - c.x, s.z - c.z) > 20); });
  for (let i = 0; i < 8; i++) {
    const { x, y, z } = cartSpot(i, 8);
    assert.ok(inRoom(HOME, x, y, z) && !inSolid(HOME, x, y, z), `slot ${i}`);
  }
});

test('nobody has to check everything in the building to see what is near, solid or blowing', () => {
  for (const s of HOME.solids) assert.ok(HOME.solidsNear((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2).includes(s));
  for (const a of HOME.air) assert.ok(HOME.airNear(a.x, a.z).includes(a) && HOME.airNear(a.x + Math.sin(a.yaw) * a.reach * 0.9, a.z + (a.kind === 'fan' || a.kind === 'duct' ? Math.cos(a.yaw) * a.reach * 0.9 : 0)).includes(a) );
  for (const s of HOME.sections) assert.ok(HOME.solidsNear(s.place.spot(s.plan.exit).x, s.place.spot(s.plan.exit).z).length < 12);
});
