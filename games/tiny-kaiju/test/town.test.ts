import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyChange, buildingAt, changeFor, groundAt, HALF_X, HALF_Z, heightOf, isTall, lotsFor, newTown, sharePoints, startsFor, strengthOf, toughness, underFall,
} from '../src/town.ts';
import type { Building, BuildingKind } from '../src/town.ts';
import { BUILDINGS, ELBOW_ROOM, FLOOR_HEIGHT, RADIUS, TALL } from '../src/tuning.ts';
import { build, find, place, score, smash, started, until } from './help.ts';
import { run } from './help.ts';

test('a village, then a city, then a bigger city with a skyscraper in the middle', () => {
  assert.deepEqual([1, 2, 3].map((r) => lotsFor(r).length), [25, 29, 37]);
  const worth = [1, 2, 3].map((r) => lotsFor(r).reduce((sum, l) => sum + BUILDINGS[l.kind].points, 0));
  assert.deepEqual(worth, [60, 87, 143]);
  const count = (round: number, kind: BuildingKind) => lotsFor(round).filter((l) => l.kind === kind).length;
  assert.deepEqual([1, 2, 3].map((r) => count(r, 'skyscraper')), [0, 0, 1]);
  assert.deepEqual([count(1, 'office'), count(2, 'bridge'), count(2, 'stadium')], [0, 1, 1]);
  assert.ok(count(2, 'office') >= 4 && count(3, 'office') > count(2, 'office'));
  const { x, z } = lotsFor(3).find((l) => l.kind === 'skyscraper')!;
  assert.ok(Math.hypot(x, z) < 1e-9);
  assert.equal(new Set([1, 2, 3].map((r) => JSON.stringify(lotsFor(r)))).size, 3);
  for (const round of [1, 2, 3]) {
    const lots = lotsFor(round);
    for (const kind of ['house', 'shop', 'hall', 'tower'] as const) assert.ok(lots.some((l) => l.kind === kind), `round ${round} has no ${kind}`);
    assert.ok(lots.every((l) => l.floors >= 1 && l.floors <= 5));
    assert.ok(lots.some((l) => l.floors === 4));
    lots.forEach((a, i) => {
      assert.ok(Math.abs(a.x) + a.w / 2 < HALF_X && Math.abs(a.z) + a.d / 2 < HALF_Z, 'off the table');
      for (const b of lots.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.z - b.z) >= (a.d + b.d) / 2, 'two buildings overlap');
    });
  }
});

test('everyone starts on a road with room around them', () => {
  for (const round of [1, 2, 3]) {
    const starts = startsFor(round, 8);
    assert.equal(starts.length, 8);
    starts.forEach((a, i) => {
      assert.equal(groundAt(newTown(round), a.x, a.z), 0);
      for (const b of starts.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > RADIUS * 4);
    });
  }
});

test('everybody can walk to every building', () => {
  for (const round of [1, 2, 3]) {
    const town = newTown(round);
    const step = 0.2;
    const key = (x: number, z: number) => `${x} ${z}`;
    const [first] = startsFor(round, 1);
    const queue: [number, number][] = [[Math.round(first!.x / step), Math.round(first!.z / step)]];
    const seen = new Set(queue.map((q) => key(...q)));
    const reached = new Set<Building>();
    while (queue.length > 0) {
      const [x, z] = queue.pop()!;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const [nx, nz] = [x + dx, z + dz];
        if (seen.has(key(nx, nz)) || Math.abs(nx * step) > HALF_X || Math.abs(nz * step) > HALF_Z) continue;
        seen.add(key(nx, nz));
        const b = buildingAt(town, nx * step, nz * step);
        if (b) reached.add(b);
        else queue.push([nx, nz]);
      }
    }
    assert.equal(reached.size, town.length, `round ${round}`);
  }
});

test('a smash cracks a floor, then it pops apart and what’s above drops down', () => {
  const match = started(['a', 'b']);
  const [shop] = build(match, [{ kind: 'shop', floors: 3 }]);
  place(match.find('a')!, 0, 1.1, Math.PI);
  smash(match, 'a');
  assert.deepEqual(shop!.floors.map((f) => f.hurt), [1, 0, 0]);
  assert.equal(heightOf(shop!), FLOOR_HEIGHT * 3);
  smash(match, 'a', strengthOf('shop', match.tough) - 1);
  assert.deepEqual(shop!.floors, [{ was: 1, hurt: 0 }, { was: 2, hurt: 0 }]);
  assert.equal(heightOf(shop!), FLOOR_HEIGHT * 2);
  assert.equal(score(match, 'a'), 0);
  smash(match, 'a', strengthOf('shop', match.tough) * 2);
  assert.equal(heightOf(shop!), 0);
  assert.equal(score(match, 'a'), 2);
  assert.equal(groundAt(match.town, 0, 0), 0);
});

test('someone standing on a building drops as it comes down, and smashes the floor they’re on', () => {
  const match = started(['a', 'b']);
  const [house] = build(match, [{ floors: 2 }]);
  const a = match.find('a')!;
  place(a, 0, 0, 0, match);
  assert.equal(a.y, FLOOR_HEIGHT * 2);
  smash(match, 'a', strengthOf('house', match.tough));
  assert.deepEqual(house!.floors.map((f) => f.was), [0]);
  run(match, 0.5);
  assert.equal(a.y, FLOOR_HEIGHT);
});

test('a smash only hits what’s in front, and has to wait before the next', () => {
  const match = started(['a', 'b']);
  const [house] = build(match, [{}]);
  const a = match.find('a')!;
  place(a, 0, 1.2, 0);
  smash(match, 'a');
  assert.equal(house!.floors[0]!.hurt, 0, 'hit something behind them');
  place(a, 0, 2.5, Math.PI);
  smash(match, 'a');
  assert.equal(house!.floors[0]!.hurt, 0, 'hit something too far away');
  place(a, 0, 1.2, Math.PI);
  for (let i = 0; i < 4; i++) {
    match.smash('a');
    match.tick();
  }
  assert.equal(house!.floors[0]!.hurt, 1);
});

test('the water tower topples the way it was hit, and flattens what it lands on', () => {
  const match = started(['a', 'b']);
  const [tower, near, , behind] = build(match, [
    { kind: 'tower', w: 1.2, d: 1.2 }, { z: -2.4 }, { x: 3 }, { z: 3 },
  ]);
  place(match.find('a')!, 0, 1.1, Math.PI);
  smash(match, 'a', strengthOf('tower', match.tough) - 1);
  assert.equal(tower!.fall, null);
  match.smash('a');
  match.tick();
  assert.ok(Math.abs(Math.cos(match.town[0]!.fall?.yaw ?? 0) + 1) < 1e-6);
  assert.equal(score(match, 'a'), 10);
  assert.equal(near!.floors.length, 1, 'it hasn’t landed yet');
  until(match, () => !tower!.fall);
  assert.equal(near!.floors.length, 0);
  assert.equal(behind!.floors.length, 1);
  assert.equal(match.town[2]!.floors.length, 1);
  assert.equal(score(match, 'a'), 11);
});

test('one tall building can fell another, all to the credit of whoever felled the first', () => {
  const match = started(['a', 'b']);
  const [tower, steeple, house] = build(match, [
    { kind: 'tower', w: 1.2, d: 1.2, x: -5 }, { kind: 'steeple', w: 1.1, d: 1.1, x: -2.2 }, { x: 1 },
  ]);
  place(match.find('a')!, -6.1, 0, Math.PI / 2);
  place(match.find('b')!, 6, 6);
  smash(match, 'a', strengthOf('tower', match.tough));
  until(match, () => !tower!.fall);
  assert.ok(steeple!.fall);
  assert.equal(house!.floors.length, 1);
  until(match, () => !steeple!.fall);
  assert.equal(house!.floors.length, 0);
  assert.equal(score(match, 'a'), 21);
  assert.equal(score(match, 'b'), 0);
});

test('a water tower fells a steeple however many are playing', () => {
  for (let n = 2; n <= 8; n++) {
    const match = started(Array.from({ length: n }, (_, i) => `p${i}`));
    const [tower, steeple] = build(match, [{ kind: 'tower', w: 1.2, d: 1.2, x: -5 }, { kind: 'steeple', w: 1.1, d: 1.1, x: -2.2 }]);
    match.hurt(tower!, 99, 'p0', Math.PI / 2);
    until(match, () => !tower!.fall);
    assert.ok(steeple!.fall, `not with ${n} players`);
  }
});

test('a chain reaction still shares with whoever had already hurt the second building', () => {
  const match = started(['a', 'b']);
  const [tower, steeple] = build(match, [{ kind: 'tower', w: 1.2, d: 1.2, x: -5 }, { kind: 'steeple', w: 1.1, d: 1.1, x: -2.2 }]);
  match.hurt(steeple!, 2, 'b', 0);
  match.hurt(tower!, 99, 'a', Math.PI / 2);
  until(match, () => !steeple!.fall && steeple!.floors.length === 0);
  assert.equal(score(match, 'a'), 17);
  assert.equal(score(match, 'b'), 3);
});

test('a toppling building knocks over whoever’s under it, and a building they fall into goes to whoever felled it', () => {
  const match = started(['a', 'b']);
  const [tower, house] = build(match, [{ kind: 'tower', w: 1.2, d: 1.2 }, { x: 2.6, z: -2.4, w: 1.3, d: 3 }]);
  place(match.find('a')!, 0, 1.1, Math.PI);
  const b = match.find('b')!;
  place(b, 0.3, -2);
  match.hurt(tower!, 99, 'a', Math.PI);
  until(match, () => !tower!.fall);
  assert.ok(match.isDown(b));
  assert.equal(b.knocks, 1);
  assert.equal(match.find('a')!.knocks, 0);
  run(match, 0.6);
  assert.ok(house!.floors[0] === undefined || house!.floors[0].hurt > 0);
  assert.ok(house!.helpers.has('a') && !house!.helpers.has('b'));
});

test('in every town, every tall building can reach another building', () => {
  for (const round of [1, 2, 3]) {
    const town = newTown(round);
    for (const b of town.filter((t) => isTall(t.lot.kind))) {
      const best = Math.max(...Array.from({ length: 16 }, (_, i) => underFall(town, b, (i * Math.PI) / 8).length));
      assert.ok(best >= 2, `round ${round}: the ${b.lot.kind} only reaches ${best}`);
      assert.ok(TALL[b.lot.kind as 'tower'].high > 3);
    }
  }
});

test('points are shared in whole points that always add up', () => {
  const share = (points: number, last: string, helpers: [string, number][]) => Object.fromEntries(sharePoints(points, last, new Map(helpers)));
  // One player alone gets the lot.
  for (const points of [1, 2, 5, 10]) assert.deepEqual(share(points, 'a', [['a', 3]]), { a: points });
  assert.deepEqual(share(1, 'a', [['b', 2], ['a', 1]]), { a: 1, b: 0 });
  assert.deepEqual(share(2, 'a', [['b', 2], ['a', 1]]), { a: 1, b: 1 });
  assert.deepEqual(share(5, 'a', [['b', 2], ['a', 1]]), { a: 3, b: 2 });
  // Four who all helped: seven for the last blow, and one each.
  assert.deepEqual(share(10, 'd', [['a', 4], ['b', 1], ['c', 3], ['d', 1]]), { d: 7, a: 1, b: 1, c: 1 });
  // Odd points go to whoever hurt it most.
  assert.deepEqual(share(5, 'd', [['a', 1], ['b', 3], ['c', 2], ['d', 1]]), { d: 3, a: 0, b: 1, c: 1 });
  for (const points of [1, 2, 5, 10]) {
    for (let n = 0; n < 8; n++) {
      const shares = [...sharePoints(points, 'x', new Map(Array.from({ length: n }, (_, i) => [`p${i}`, i + 1]))).values()];
      assert.equal(shares.reduce((a, b) => a + b, 0), points);
      assert.ok(shares.every((s) => Number.isInteger(s) && s >= 0));
    }
  }
});

test('four players who bring a building down together all get their share', () => {
  const match = started(['a', 'b', 'c', 'd']);
  const [steeple] = build(match, [{ kind: 'steeple', w: 1.1, d: 1.1 }]);
  for (const [i, id] of ['a', 'b', 'c'].entries()) match.hurt(steeple!, i + 1, id, 0);
  match.hurt(steeple!, 99, 'd', 0);
  assert.deepEqual(['a', 'b', 'c', 'd'].map((id) => score(match, id)), [1, 1, 1, 7]);
});

test('buildings get tougher with more players', () => {
  assert.equal(toughness(2), 1);
  assert.ok(strengthOf('house', toughness(8)) > strengthOf('house', toughness(4)));
  assert.ok(strengthOf('house', toughness(4)) > strengthOf('house', toughness(2)));
});

test('only what’s changed is sent, until the browser has it, and a browser that starts again gets it all', () => {
  const match = started(['a', 'b']);
  const mine: Building[] = newTown(1);
  assert.deepEqual(match.view('a').town, { from: 0, rev: 0, changed: [] });
  match.hurt(match.town[3]!, 1, 'a', 0);
  match.hurt(find(match, 'tower'), 99, 'a', 1);
  const first = match.view('a').town;
  assert.equal(first.changed.length, 2);
  const events = first.changed.flatMap((c) => applyChange(mine, c));
  assert.deepEqual(events.map((e) => e.type).sort(), ['crack', 'flat', 'topple']);
  // Hearing it twice does nothing.
  assert.deepEqual(match.view('a').town.changed.flatMap((c) => applyChange(mine, c)), []);
  match.has('a', first.rev);
  assert.equal(match.view('a').town.changed.length, 0);
  assert.equal(match.view('b').town.changed.length, 2);
  match.hurt(match.town[3]!, 99, 'a', 0);
  assert.deepEqual(match.view('a').town.changed.map((c) => c.i), [3]);
  match.has('a', 999);
  match.has('a', -1);
  match.has('a', 0.5);
  assert.equal(match.view('a').town.from, first.rev);
  match.has('a', 0);
  const whole = newTown(1);
  match.view('a').town.changed.forEach((c) => applyChange(whole, c));
  assert.deepEqual(whole.map((b) => b.floors), match.town.map((b) => b.floors));
});

test('a browser sees each floor pop, and the tall ones land', () => {
  const match = started(['a', 'b']);
  const [hall, tower] = build(match, [{ kind: 'hall', floors: 4 }, { kind: 'tower', x: 6, w: 1.2, d: 1.2 }]);
  const mine: Building[] = match.town.map((b) => ({ lot: b.lot, floors: b.floors.map((f) => ({ ...f })), fall: null }));
  match.hurt(hall!, 99, 'a', 0, 1);
  assert.deepEqual(applyChange(mine, changeFor(hall!, 0)), [{ type: 'pop', i: 0, level: 1, was: 1 }]);
  match.hurt(tower!, 99, 'a', 0);
  assert.deepEqual(applyChange(mine, changeFor(tower!, 1)).map((e) => e.type), ['topple', 'flat']);
  until(match, () => !tower!.fall);
  assert.deepEqual(applyChange(mine, changeFor(tower!, 1)).map((e) => e.type), ['land']);
});

test('walls stop you a little way out', () => {
  const match = started(['a', 'b']);
  build(match, [{ floors: 2 }]);
  const a = match.find('a')!;
  place(a, 0, 3);
  match.steer('a', 0, -1, 1);
  run(match, 0.9);
  assert.ok(a.z >= 0.6 + ELBOW_ROOM && a.z < 0.6 + ELBOW_ROOM + 0.4, `stopped at ${a.z}`);
});
