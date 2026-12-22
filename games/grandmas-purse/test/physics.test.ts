import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KINDS } from '../src/items.ts';
import type { ItemKind } from '../src/items.ts';
import { Match } from '../src/match.ts';
import { hop, onGround, step } from '../src/physics.ts';
import type { Body } from '../src/physics.ts';
import { groundAt, HALF_X, HALF_Z, HAND_SPOTS, outside, POCKETS, STARTS } from '../src/purse.ts';
import { ITEM_RADIUS } from '../src/tuning.ts';
import { seeded, untilPhase } from './help.ts';

const DT = 0.05;
const at = (x: number, z: number): Body => ({ x, z, y: groundAt(x, z), vx: 0, vy: 0, vz: 0, yaw: 0, gone: 0 });

test('nobody can get out, however they run, hop and shove', () => {
  const random = seeded(5);
  const match = new Match(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], { random });
  untilPhase(match, 'play');
  while (match.phase === 'play') {
    for (const p of match.players) {
      if (random() < 0.1) match.steer(p.id, random() * 2 - 1, random() * 2 - 1, 1);
      if (random() < 0.1) match.hop(p.id);
      if (random() < 0.1) match.shove(p.id);
    }
    match.tick();
    for (const p of match.players) {
      if (p.status !== 'in') continue;
      assert.ok(Math.abs(p.x) <= HALF_X && Math.abs(p.z) <= HALF_Z, `${p.x}, ${p.z}`);
      assert.ok((outside(p.x, p.z, ITEM_RADIUS)?.far ?? 0) < 0.25);
      assert.ok(p.y >= groundAt(p.x, p.z) - 1e-6 && p.y < 5);
    }
  }
});

test('every item can hop onto both pockets, and none can walk straight up', () => {
  for (const kind of KINDS) {
    for (const [i, pocket] of POCKETS.entries()) {
      const [dx, dz] = i === 0 ? [0, -1] : [1, 0];
      const from = i === 0 ? at((pocket.x0 + pocket.x1) / 2, pocket.z1 + 1) : at(pocket.x0 - 1, (pocket.z0 + pocket.z1) / 2);
      const walking = { ...from };
      for (let t = 0; t < 20; t++) step(walking, dx!, dz!, DT, kind, false);
      assert.ok(walking.y < pocket.top - 0.2, `${kind} walked up`);
      hop(walking, kind);
      for (let t = 0; t < 14; t++) step(walking, dx!, dz!, DT, kind, false);
      assert.ok(Math.abs(walking.y - pocket.top) < 0.25, `${kind} is at ${walking.y}, not on the pocket`);
    }
  }
});

test('each item moves in its own way, but they all get across the purse in about the same time', () => {
  const cross = (kind: ItemKind) => {
    const b = at(-4, 1);
    let t = 0;
    while (b.x < 4 && t < 10) { step(b, 1, 0, DT, kind, false); t += DT; }
    return t;
  };
  const roll = (kind: ItemKind) => {
    const b = at(-2, 1);
    for (let t = 0; t < 1; t += DT) step(b, 1, 0, DT, kind, false);
    const { x } = b;
    for (let t = 0; t < 1; t += DT) step(b, 0, 0, DT, kind, false);
    return b.x - x;
  };
  const times = KINDS.map(cross);
  assert.ok(Math.max(...times) / Math.min(...times) < 1.35, times.map((t) => t.toFixed(2)).join());
  assert.ok(roll('coin') > roll('gum') + 1, 'coins roll on and gum stops dead');
});

test('items settle toward the middle on a steep slope, and fall off ledges', () => {
  const b = at(-6.4, 0);
  for (let t = 0; t < 40; t++) step(b, 0, 0, DT, 'coin', false);
  assert.ok(b.x > -6);
  const [pocket] = POCKETS;
  const c = at((pocket!.x0 + pocket!.x1) / 2, pocket!.z1 - 0.1);
  step(c, 0, 1, 0.1, 'mint', false);
  while (c.z < pocket!.z1 + 0.05) step(c, 0, 1, DT, 'mint', false);
  assert.ok(!onGround(c));
  for (let t = 0; t < 20; t++) step(c, 0, 0, DT, 'mint', false);
  assert.ok(onGround(c));
});

test('starts and hand spots are inside', () => {
  for (const s of [...STARTS, ...HAND_SPOTS]) assert.equal(outside(s.x, s.z, ITEM_RADIUS), null);
  assert.equal(STARTS.length, 8);
});
