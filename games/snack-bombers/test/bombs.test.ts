import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GRANNY, KID, PEOPLE, personAt, spotAt, SPOTS, UMBRELLAS } from '../src/beach.ts';
import { HOPS, landing } from '../src/bombs.ts';
import type { Match } from '../src/match.ts';
import { angleTo } from '../src/physics.ts';
import { FRIES, HOT_DOG, ICE_CREAM, PIZZA, SNACKS, SODA, WATERMELON } from '../src/snacks.ts';
import { CROSS_SECONDS, LOOSE_WAIT, PATCH_SECONDS, STICKY_SECONDS, TUMBLE_SECONDS } from '../src/tuning.ts';
import { DT, noMore, playing, put, run } from './help.ts';

const near = (a: number, b: number, by = 0.15) => assert.ok(Math.abs(a - b) <= by, `${a} is not about ${b}`);
const news = (match: Match, what: string) => match.news.filter((h) => h.what === what);

/** An empty bit of sand, with nobody in reach. */
const EMPTY = { x: -30, z: -37 };
/** Someone standing about on their own. */
const STANDER = PEOPLE.findIndex((p) => p.stance === 'stand' && p.x === 25);

function start(ids = ['a', 'b']): Match {
  const match = playing(ids);
  noMore(match);
  match.snacks = [];
  for (const id of ids) put(match, id, 60, 20, 50 - ids.indexOf(id) * 5);
  return match;
}

/** Lets one fall straight down from above somewhere, and waits for the mess. */
function dropOn(match: Match, kind: number, x: number, z: number, y = 8): void {
  put(match, 'a', x, y, z, { held: kind, speed: 0 });
  match.drop('a');
  const bomb = match.bombs[0]!;
  // A pizza flies off by itself, so start it further back.
  if (kind === PIZZA) bomb.vx = bomb.vz = 0;
  put(match, 'a', 60, 20, 50);
  run(match, 6, () => match.bombs.length === 0);
}

test('a dropped snack lands where the ring said it would, for every kind', () => {
  for (const kind of SNACKS.keys()) {
    const match = start();
    const a = put(match, 'a', -20, 9, -30, { held: kind, yaw: 0.4, vy: -3 });
    const { touches } = landing(a, kind);
    match.drop('a');
    assert.equal(a.held, null);
    put(match, 'a', 60, 20, 50);
    const [bomb] = match.bombs;
    run(match, 6, () => match.bombs.length === 0);
    near(bomb!.x, touches.at(-1)!.x, 0.01);
    near(bomb!.z, touches.at(-1)!.z, 0.01);
    assert.ok(!match.snacks.some((s) => s.kind === kind && s.spot < 0), 'nobody gets it back');
  }
});

test('hot dogs bounce along and pizzas fly furthest', () => {
  const body = { x: 0, y: 8, z: -36, yaw: 1.5, speed: 14, vy: 0 };
  const far = (kind: number) => Math.hypot(landing(body, kind).touches.at(-1)!.x, landing(body, kind).touches.at(-1)!.z + 36);
  assert.equal(landing(body, HOT_DOG).touches.length, HOPS + 1);
  assert.equal(landing(body, FRIES).touches.length, 1);
  assert.ok(far(HOT_DOG) > far(FRIES) + 5);
  assert.ok(far(PIZZA) > far(FRIES) + 15);
});

test('hitting somebody is a point, once until they have calmed down', () => {
  const at = PEOPLE[STANDER]!;
  for (const kind of SNACKS.keys()) {
    const match = start();
    dropOn(match, kind, at.x, at.z);
    assert.equal(match.gull('a')!.round, 1, SNACKS[kind]!.name);
    const hit = news(match, 'splat').flatMap((h) => h.people!);
    assert.deepEqual(hit, [STANDER]);
    dropOn(match, kind, at.x, at.z);
    assert.equal(match.gull('a')!.round, 1);
    run(match, CROSS_SECONDS);
    dropOn(match, kind, at.x, at.z);
    assert.equal(match.gull('a')!.round, 2);
  }
});

test('nobody there is no points', () => {
  for (const kind of SNACKS.keys()) {
    const match = start();
    dropOn(match, kind, EMPTY.x, EMPTY.z);
    assert.equal(match.gull('a')!.round, 0);
    assert.equal(news(match, 'splat').at(-1)!.num, 0);
  }
});

test('an umbrella is a point, and keeps whoever is under it clean', () => {
  const u = UMBRELLAS[0]!;
  const match = start();
  dropOn(match, FRIES, u.x, u.z, 9);
  assert.equal(match.gull('a')!.round, 1);
  assert.equal(news(match, 'splat')[0]!.umbrella, 0);
  assert.deepEqual(news(match, 'splat')[0]!.people, []);
  dropOn(match, FRIES, u.x, u.z, 9);
  assert.equal(match.gull('a')!.round, 1, 'not twice running');
});

test('a splatted person drops their own snack, and anyone can grab it', () => {
  const match = start();
  const spot = SPOTS.findIndex((s) => s.owner === STANDER);
  match.snacks = [{ id: 1, kind: SODA, spot, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, by: '' }];
  const at = spotAt(SPOTS[spot]!, match.time);
  dropOn(match, ICE_CREAM, PEOPLE[STANDER]!.x, PEOPLE[STANDER]!.z);
  const [snack] = match.snacks;
  assert.equal(snack!.spot, -1);
  assert.ok(Math.hypot(snack!.x - at.x, snack!.z - at.z) < 4);
  run(match, LOOSE_WAIT + 1);
  put(match, 'b', snack!.x, 1, snack!.z);
  match.tick();
  assert.equal(match.gull('b')!.held, SODA);
});

test('hitting a gull makes them tumble for a second and drop what they have', () => {
  for (const kind of SNACKS.keys()) {
    const match = start();
    const b = put(match, 'b', EMPTY.x, 4, EMPTY.z, { held: PIZZA, speed: 0 });
    put(match, 'a', EMPTY.x, 7, EMPTY.z, { held: kind, speed: 0 });
    match.drop('a');
    if (kind === PIZZA) match.bombs[0]!.vx = match.bombs[0]!.vz = 0;
    run(match, 2, () => {
      // Keep them where they are.
      if (b.tumble <= 0) Object.assign(b, { x: EMPTY.x, y: 4, z: EMPTY.z });
      return b.tumble > 0;
    });
    assert.ok(b.tumble > 0, SNACKS[kind]!.name);
    assert.equal(b.held, null);
    assert.ok(match.snacks.some((s) => s.kind === PIZZA && s.spot < 0), 'it’s there for anybody');
    assert.deepEqual(news(match, 'bonk').map((h) => [h.who, h.whom, h.bomb, h.kind]), [['a', 'b', kind, PIZZA]]);
    assert.equal(match.gull('a')!.tumble, 0, 'never your own');
    near(run(match, 5, () => b.tumble === 0), TUMBLE_SECONDS, 0.11);
  }
});

test('soda spins you round, ice cream slows you down and a watermelon throws you up', () => {
  const after = (kind: number) => {
    const match = start();
    const b = put(match, 'b', EMPTY.x, 1, EMPTY.z, { yaw: 0 });
    put(match, 'a', EMPTY.x, 3, EMPTY.z, { held: kind, speed: 0 });
    match.drop('a');
    b.speed = 0;
    run(match, 1, () => b.tumble > 0);
    let high = b.y;
    run(match, 2, () => b.tumble === 0, () => { high = Math.max(high, b.y); });
    const turned = Math.abs(angleTo(0, b.yaw));
    run(match, 1);
    return { turned, high, speed: b.speed, sticky: b.sticky };
  };
  assert.ok(after(SODA).turned > 2);
  assert.ok(after(FRIES).turned < 0.5);
  assert.ok(after(WATERMELON).high > after(FRIES).high + 2);
  assert.ok(after(ICE_CREAM).speed < after(FRIES).speed - 4);
  near(after(ICE_CREAM).sticky, STICKY_SECONDS - 1, 0.2);
});

test('fries and soda get more than one at once', () => {
  const match = start(['a', 'b', 'c']);
  for (const [id, side] of [['b', -1.4], ['c', 1.4]] as const) put(match, id, EMPTY.x + side, 1, EMPTY.z, { speed: 0 });
  put(match, 'a', EMPTY.x, 6, EMPTY.z, { held: FRIES, speed: 0 });
  match.drop('a');
  run(match, 2, () => match.bombs.length === 0, () => { for (const id of ['b', 'c']) match.gull(id)!.speed = 0; });
  assert.deepEqual(news(match, 'bonk').map((h) => h.whom).sort(), ['b', 'c']);
});

test('ice cream leaves a sticky patch that slows low gulls and not high ones, for a while', () => {
  const match = start();
  dropOn(match, ICE_CREAM, EMPTY.x, EMPTY.z);
  assert.equal(match.patches.length, 1);
  const b = put(match, 'b', EMPTY.x, 6, EMPTY.z - 1);
  match.tick();
  assert.equal(b.sticky, 0);
  put(match, 'b', EMPTY.x, 1, EMPTY.z - 1);
  match.tick();
  assert.ok(b.sticky > 0);
  run(match, 0.8);
  assert.ok(b.speed < 11);
  run(match, PATCH_SECONDS);
  assert.equal(match.patches.length, 0);
});

test('nobody is hit while they are safe, and bombs do not stay over to the next round', () => {
  const match = start();
  put(match, 'b', EMPTY.x, 1, EMPTY.z, { safe: 5, speed: 0 });
  dropOn(match, WATERMELON, EMPTY.x, EMPTY.z, 5);
  assert.equal(match.gull('b')!.tumble, 0);
  put(match, 'a', 0, 20, 30, { held: ICE_CREAM });
  match.drop('a');
  match.clock = DT / 2;
  run(match, 20, () => match.phase === 'play' && match.round === 1);
  assert.equal(match.bombs.length + match.patches.length, 0);
});

test('splatting the kid or granny keeps them busy', () => {
  for (const who of [KID, GRANNY]) {
    const match = start();
    const at = personAt(PEOPLE[who]!, 0);
    dropOn(match, FRIES, at.x, at.z);
    assert.ok(match.isCross(who));
    match.trouble.off = false;
    match.trouble.kid.left = 0;
    put(match, 'b', at.x + 2, 1, at.z + 2, { held: PIZZA, speed: 0 });
    run(match, 1.5, () => false, () => Object.assign(match.gull('b')!, { x: at.x + 2, y: 1, z: at.z + 2, speed: 0 }));
    assert.equal(match.gull('b')!.held, PIZZA);
    assert.equal(match.trouble.kid.target, '');
  }
});
