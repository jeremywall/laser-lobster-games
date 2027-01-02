import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bowlAt, PADS } from '../src/arena.ts';
import { Match } from '../src/match.ts';
import type { Car } from '../src/match.ts';
import { HELD } from '../src/shared.ts';
import { BACK_SECONDS, CREDIT_SECONDS, HEALTH, PAD_REFILL, SAFE_SECONDS, TURBO_MAX } from '../src/tuning.ts';
import { BLAST, BOOSTS, isWeapon, MAGNET, MINE, MISSILE, PAD_ITEMS, REPAIR, SLICK, WEAPON_IDS, WEAPONS } from '../src/weapons.ts';
import type { PadItem, WeaponId } from '../src/weapons.ts';
import { warningText } from '../src/words.ts';
import { playing, put, ticks } from './help.ts';

const QUARTER = Math.PI / 2;
/** An open stretch of floor along +x, from -20 to 40 and 7 either side. */
const LANE = 134;
const START = -5;
const D = Math.SQRT1_2;

const hold = (c: Car, weapon: WeaponId, uses = WEAPONS[weapon].uses) => Object.assign(c, { weapon, uses, wait: 0 });
/** Presses the button once. */
function use(m: Match, c: Car) {
  m.drive(c.id, 0, 0, HELD.fire, 1);
  m.drive(c.id, 0, 0, 0, 2);
  m.tick();
}
const lost = (c: Car) => HEALTH - c.health;

/** Car a at the start of the lane facing along it, and everyone else out of the way. */
function setUp(ids = ['a', 'b']) {
  const m = playing(ids);
  // Nothing to pick up by accident.
  for (const p of m.pads) Object.assign(p, { holds: null, wait: 999 });
  m.cars.forEach((c, i) => put(c, -60 + i * 12, -100, 0));
  const a = put(m.car('a')!, START, LANE, QUARTER);
  return { m, a, b: m.car('b')!, c: m.car('c')! };
}

// --- Pads ---

test('pads have every weapon and both boosts on them, at random, and never too many boosts', () => {
  let seed = 5;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const count = Object.fromEntries(PAD_ITEMS.map((i) => [i, 0])) as Record<PadItem, number>;
  for (let g = 0; g < 200; g++) {
    const pads = new Match(['a'], random).view().pads;
    assert.equal(pads.length, PADS.length);
    for (const p of pads) count[p!]++;
    for (const boost of ['repair', 'turbo'] as const) assert.ok(pads.filter((p) => p === boost).length <= BOOSTS[boost].most);
  }
  const each = WEAPON_IDS.map((id) => count[id]);
  assert.ok(Math.min(...each) > Math.max(...each) * 0.85, `the weapons came up ${each} times`);
  assert.ok(count.repair > 500 && count.turbo > 500, `${count.repair} repair kits and ${count.turbo} turbos`);
  // Even when every draw asks for one.
  const all = new Match(['a'], () => PAD_ITEMS.indexOf('repair') / PAD_ITEMS.length).view().pads;
  assert.equal(all.filter((p) => p === 'repair').length, BOOSTS.repair.most);
});

test('each weapon comes off a pad with all its uses', () => {
  for (const id of PAD_ITEMS.filter(isWeapon)) {
    const { m, a } = setUp();
    put(a, PADS[3]!.x, PADS[3]!.z, 0);
    m.pads[3]!.holds = id;
    m.tick();
    assert.deepEqual([a.weapon, a.uses, m.view().pads[3]], [id, WEAPONS[id].uses, null]);
  }
});

test('a repair kit and a turbo refill work at once, even with a weapon in hand, and stay put for somebody who needs them', () => {
  const { m, a } = setUp();
  put(a, PADS[3]!.x, PADS[3]!.z, 0);
  hold(a, 'mine');
  m.pads[3]!.holds = 'repair';
  m.tick();
  assert.equal(m.view().pads[3], 'repair', 'not hurt, so it\'s left');
  a.health = 30;
  m.tick();
  assert.equal(a.health, 30 + REPAIR);
  assert.equal(m.view().pads[3], null);
  assert.equal(a.weapon, 'mine');
  m.pads[3] = { holds: 'repair', wait: 0 };
  m.tick();
  assert.equal(a.health, HEALTH, 'never more than full');
  a.turbo = TURBO_MAX;
  m.pads[3] = { holds: 'turbo', wait: 0 };
  m.tick();
  assert.equal(m.view().pads[3], 'turbo', 'a full meter leaves it too');
  a.turbo = 20;
  m.tick();
  assert.equal(a.turbo, TURBO_MAX);
  assert.equal(a.weapon, 'mine');
  ticks(m, PAD_REFILL + 0.1);
  assert.notEqual(m.view().pads[3], null, 'and then it refills');
});

// --- Missiles ---

test('a missile turns gently to hit a car that isn\'t straight ahead, and gets the wreck', () => {
  const { m, a, b } = setUp();
  put(b, 34, LANE - 7, 0);
  hold(a, 'missile');
  use(m, a);
  assert.equal(m.view().missiles[0]![7], 'b');
  ticks(m, 1.5);
  assert.equal(lost(b), MISSILE.damage);
  assert.equal(lost(a), 0);
  assert.equal(a.uses, 2);
  put(b, 30, LANE, 0);
  b.health = 5;
  use(m, a);
  ticks(m, 1.5);
  assert.equal(a.score, 1);
  assert.deepEqual(m.wrecks.map(({ who, by, how }) => [who, by, how]), [['b', 'a', 'missile']]);
});

test('a missile chases a car driving across, but can\'t turn sharply, go through a pillar, or hit who fired it', () => {
  const fire = (x: number, z: number, yaw: number, speed = 0, from: [number, number, number] = [START, LANE, QUARTER]) => {
    const { m, a, b } = setUp();
    put(a, ...from);
    put(b, x, z, yaw, speed);
    hold(a, 'missile', 1);
    use(m, a);
    a.drive = { ...a.drive, gas: 1, turbo: true };
    ticks(m, MISSILE.life + 0.2);
    assert.equal(m.view().missiles.length, 0, 'it never lasts');
    assert.equal(lost(a), 0);
    return lost(b);
  };
  assert.equal(fire(30, LANE - 7, 0, 12), MISSILE.damage);
  // Close, and way off to the side.
  assert.equal(fire(START + 4, LANE - 12, QUARTER), 0);
  // Behind a pillar at (57, 16).
  assert.equal(fire(57, 30, 0, 0, [57, 2, 0]), 0);
});

// --- Mines ---

test('a mine waits behind you and blasts the next car over it, and everyone close by', () => {
  const { m, a, b, c } = setUp(['a', 'b', 'c']);
  hold(a, 'mine');
  use(m, a);
  const mine = m.mines[0]!;
  assert.ok(mine.x < a.x - 3, 'it\'s dropped behind');
  put(a, 60, 30, 0);
  ticks(m, MINE.arm + 0.5);
  assert.equal(m.mines.length, 1);
  put(c, mine.x, mine.z + 7.5, 0);
  put(b, mine.x - 12, mine.z, QUARTER, 30);
  ticks(m, 0.5);
  assert.equal(m.mines.length, 0);
  assert.ok(lost(b) > MINE.damage - 3, `it took ${lost(b)}`);
  assert.ok(lost(c) >= MINE.edge && lost(c) < lost(b) / 2, `further off it took ${lost(c)}`);
  assert.ok(c.z > mine.z + 7.5, 'and throws them');
  assert.equal(lost(a), 0);
  assert.equal(m.booms.at(-1)!.what, 'mine');
});

test('your own mine gets you too, and wrecks you if nobody else hurt you lately', () => {
  const { m, a, b } = setUp();
  hold(a, 'mine');
  use(m, a);
  // Dropping it is safe if you drive off.
  a.drive = { ...a.drive, gas: 1 };
  ticks(m, 1.2);
  assert.equal(lost(a), 0);
  a.score = 3;
  a.health = 10;
  put(a, m.mines[0]!.x, m.mines[0]!.z, 0);
  m.tick();
  assert.ok(a.wrecked > 0);
  assert.equal(a.score, 2);
  assert.deepEqual(m.wrecks.map(({ who, by, how }) => [who, by, how]), [['a', null, 'mine']]);
  // Unless somebody had just hurt you: then it's theirs, for what they did it with.
  ticks(m, BACK_SECONDS + SAFE_SECONDS + 0.2);
  put(a, START, LANE, QUARTER);
  m.hurt(a, 95, b, 'laser');
  hold(a, 'mine');
  use(m, a);
  ticks(m, 1);
  put(a, m.mines[0]!.x, m.mines[0]!.z, 0);
  m.tick();
  assert.deepEqual(m.wrecks.slice(1).map(({ who, by, how }) => [who, by, how]), [['a', 'b', 'laser']]);
  assert.equal(b.score, 1);
});

test('mines don\'t last for ever, you can only have a few down, and a car that\'s safe doesn\'t set them off', () => {
  const { m, a, b } = setUp();
  for (let i = 0; i < MINE.most + 2; i++) {
    put(a, START + i * 8, LANE, QUARTER);
    hold(a, 'mine');
    use(m, a);
  }
  assert.equal(m.mines.length, MINE.most);
  put(a, 60, 30, 0);
  ticks(m, 1);
  put(b, m.mines[0]!.x, m.mines[0]!.z, 0);
  b.safe = SAFE_SECONDS;
  ticks(m, SAFE_SECONDS - 0.2);
  assert.equal(m.mines.length, MINE.most);
  assert.equal(lost(b), 0);
  put(b, -60, -100, 0);
  ticks(m, MINE.life);
  assert.equal(m.mines.length, 0);
});

test('whatever\'s dropped lies on what\'s under it: a raised road, a slope, or the foot of the steep part', () => {
  const { m, a } = setUp();
  const at = (x: number, z: number, y?: number) => {
    put(a, x, z, 0);
    if (y !== undefined) a.y = y;
    hold(a, 'slick');
    use(m, a);
    return m.puddles.at(-1)!;
  };
  assert.equal(at(40 * D, 40 * D).y, 6);
  assert.equal(at(40 * D, 40 * D, 0).y, 0);
  const up = at(182 * D, 182 * D);
  const r = Math.hypot(up.x, up.z);
  assert.ok(r < 174 && Math.abs(up.y - bowlAt(r)) < 0.01);
});

// --- The boombox ---

test('the boombox shoves everyone near away after a moment, but not you', () => {
  const { m, a, b, c } = setUp(['a', 'b', 'c']);
  put(a, 0, LANE, QUARTER);
  put(b, 8, LANE, 0);
  put(c, 0, LANE + BLAST.radius + 6, 0);
  hold(a, 'blast');
  use(m, a);
  assert.ok(m.view().cars[0]!.charge > 0);
  assert.equal(lost(b), 0, 'there\'s a moment to get clear');
  ticks(m, 1);
  assert.ok(lost(b) > BLAST.damage * BLAST.edge && lost(b) <= BLAST.damage, `it took ${lost(b)}`);
  assert.ok(b.x > 20, `it only got to ${b.x}`);
  assert.equal(lost(c), 0);
  assert.equal(lost(a), 0);
  assert.ok(Math.hypot(a.vx, a.vz) < 1);
  b.health = 1;
  put(b, 8, LANE, 0);
  hold(a, 'blast');
  use(m, a);
  ticks(m, 1);
  assert.deepEqual(m.wrecks.map(({ who, by, how }) => [who, by, how]), [['b', 'a', 'blast']]);
});

test('wrecking somebody before their boombox goes off stops it', () => {
  const { m, a, b } = setUp();
  put(b, 3, LANE, 0);
  hold(a, 'blast');
  use(m, a);
  m.hurt(a, 200, b, 'laser');
  ticks(m, 1);
  assert.equal(lost(b), 0);
});

// --- Hairspray ---

test('a slick makes a car slide past a corner it would have made, hurts a little, and gets the credit', () => {
  const turn = (sprayed: boolean) => {
    const { m, a, b } = setUp();
    hold(a, 'slick');
    if (sprayed) use(m, a);
    put(a, 60, 30, 0);
    ticks(m, SLICK.arm + 0.2);
    put(b, -29, LANE, QUARTER, 30);
    let slid = 0;
    ticks(m, 1.2, () => {
      m.drive('b', b.x > -12 ? -1 : 0, 1, 0, 1);
      slid = Math.max(slid, b.slip);
    });
    return { m, a, b, slid };
  };
  const dry = turn(false);
  const wet = turn(true);
  assert.equal(dry.slid, 0);
  assert.ok(wet.slid > 1);
  assert.ok(wet.b.z > dry.b.z + 4, `turned to ${wet.b.z} on the puddle and ${dry.b.z} off it`);
  assert.equal(lost(wet.b), SLICK.damage);
  // It can't slip again straight away, even sitting in it.
  wet.m.drive('b', 0, 0, 0, 2);
  put(wet.b, wet.m.puddles[0]!.x, wet.m.puddles[0]!.z, 0);
  ticks(wet.m, 1);
  assert.equal(lost(wet.b), SLICK.damage);
  wet.b.health = 5;
  ticks(wet.m, SLICK.slip + SLICK.rest);
  assert.deepEqual(wet.m.wrecks.map(({ who, by, how }) => [who, by, how]), [['b', 'a', 'slick']]);
});

test('you slip on your own hairspray, but not as you drop it, nor flying over it, and it dries up', () => {
  const { m, a } = setUp();
  hold(a, 'slick');
  a.drive = { ...a.drive, gas: 1 };
  use(m, a);
  a.drive = { ...a.drive, gas: 1 };
  ticks(m, 1);
  assert.equal(lost(a), 0);
  const { x, z } = m.puddles[0]!;
  put(a, x, z, 0);
  Object.assign(a, { y: 1.5, vy: 10, air: 0.1, drive: { ...a.drive, gas: 0 } });
  m.tick();
  assert.equal(a.slip, 0);
  put(a, x, z, 0);
  m.tick();
  assert.ok(a.slip > 0);
  assert.equal(lost(a), SLICK.damage);
  put(a, 60, 30, 0);
  ticks(m, SLICK.life);
  assert.equal(m.puddles.length, 0);
});

// --- The magnet ---

test('the magnet drags the car in front to you, and the ram is all yours', () => {
  const { m, a, b } = setUp();
  put(b, 28, LANE - 3, 0);
  hold(a, 'magnet');
  use(m, a);
  assert.equal(m.view().cars[0]!.pulls, 'b');
  ticks(m, 0.6);
  assert.ok(b.x < 22, `it's only come to ${b.x}`);
  // Even though b did all the moving, it's a that gets the credit and b that gets hurt.
  ticks(m, MAGNET.seconds);
  assert.ok(lost(b) > 8, `it took ${lost(b)}`);
  assert.ok(lost(a) < lost(b) * 0.3);
  assert.equal(a.pulls, null);
  assert.equal(b.pullX, 0);
  put(a, START, LANE, QUARTER);
  put(b, 28, LANE, 0);
  b.health = 5;
  hold(a, 'magnet');
  use(m, a);
  m.drive('a', 0, 1, HELD.turbo, 3);
  ticks(m, 1.5);
  assert.deepEqual(m.wrecks.map(({ who, by, how }) => [who, by, how]), [['b', 'a', 'magnet']]);
});

test('the magnet isn\'t used up with nobody in front, and lets go in the end', () => {
  const { m, a, b } = setUp();
  put(b, -19, LANE, 0);
  hold(a, 'magnet');
  use(m, a);
  assert.equal(a.weapon, 'magnet');
  assert.equal(a.pulls, null);
  put(b, 25, LANE, QUARTER, 32);
  b.drive = { ...b.drive, gas: 1, turbo: true };
  use(m, a);
  assert.equal(a.pulls, 'b');
  assert.equal(a.weapon, null);
  ticks(m, MAGNET.seconds + 0.1);
  assert.equal(a.pulls, null);
  assert.equal(b.pullX, 0);
});

// --- For all of them ---

test('nothing touches a car that\'s just come back, and using anything ends your own safe time', () => {
  for (const id of WEAPON_IDS) {
    const { m, a, b } = setUp();
    a.safe = b.safe = SAFE_SECONDS;
    put(b, START + (id === 'mine' || id === 'slick' ? -4 : 12), LANE, 0);
    b.safe = 30;
    const at = b.x;
    hold(a, id);
    use(m, a);
    if (id !== 'magnet') assert.equal(a.safe, 0, id);
    ticks(m, 1.5);
    assert.equal(lost(b), 0, id);
    assert.ok(Math.abs(b.x - at) < 0.5, `${id} moved it to ${b.x}`);
    assert.equal(b.slip, 0);
  }
});

test('when somebody leaves, all they left about goes too', () => {
  const { m, a, b } = setUp();
  put(b, 30, LANE, 0);
  for (const id of ['mine', 'slick', 'missile'] as const) {
    hold(a, id);
    use(m, a);
  }
  hold(a, 'magnet');
  use(m, a);
  const before = m.view();
  assert.deepEqual([before.mines.length, before.puddles.length, before.missiles.length], [1, 1, 1]);
  m.leave('a');
  m.tick();
  const { mines, puddles, missiles } = m.view();
  assert.deepEqual([mines.length, puddles.length, missiles.length, b.pullX], [0, 0, 0, 0]);
});

test('wrecks are for whoever hurt them last, whatever with, within 8 s', () => {
  const { m, a, b, c } = setUp(['a', 'b', 'c']);
  m.hurt(b, 10, a, 'missile');
  m.hurt(b, 10, c, 'slick');
  ticks(m, CREDIT_SECONDS - 0.5);
  m.hurt(b, 100, null);
  assert.deepEqual(m.wrecks.map(({ who, by, how }) => [who, by, how]), [['b', 'c', 'slick']]);
});

test('whoever a weapon\'s aimed at is warned, and nobody else', () => {
  const nameOf = (id: string) => id.toUpperCase();
  const check = (id: WeaponId, bx: number, says: RegExp, facing = -QUARTER, speed = 0) => {
    const { m, a, b } = setUp(['a', 'b', 'c']);
    put(b, bx, LANE, facing, speed);
    hold(a, id);
    use(m, a);
    if (id === 'mine' || id === 'slick') ticks(m, 0.5);
    assert.match(warningText(m.view(), 'b', nameOf), says, id);
    assert.equal(warningText(m.view(), 'a', nameOf), '', id);
    assert.equal(warningText(m.view(), 'c', nameOf), '', id);
  };
  check('missile', 20, /Missile coming/);
  check('magnet', 15, /A is pulling you in/);
  check('blast', 8, /Get clear of A/);
  check('mine', -30, /Mine ahead/, QUARTER, 25);
  check('slick', -31, /Slippery ahead/, QUARTER, 25);
});
