import assert from 'node:assert/strict';
import { test } from 'node:test';
import { INLAND, MAP_KINDS, SHORE } from '../src/arena.ts';
import { Bot } from '../src/bot.ts';
import { cuesFor } from '../src/cues.ts';
import { manifest } from '../src/manifest.ts';
import { Match, TEST_SOON, testPicks } from '../src/match.ts';
import {
  CANNON_BLAST, CANNON_DAMAGE, CANNON_FLIGHT, CANNON_MISS, cannonDamage, CHEST_ARMOR, CHEST_WEAPONS, chestWeapon, PIRATE_WINDOW,
  pirateMoment, SHIP_ARRIVE, SHIP_LEAVE, SHIP_ORBIT, SHIP_STAYS,
} from '../src/pirates.ts';
import { MAX_HP, WEAPONS } from '../src/shared.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) match.tick();
}

/** An empty Island match, playing, with no surprises unless a test asks. */
function island(...ids: string[]) {
  const match = new Match(ids, seeded(1));
  match.useMap('island', 7);
  match.ufoAt = Infinity;
  match.pirateAt = Infinity;
  match.arena!.boxes = [];
  match.arena!.trees = [];
  match.arena!.pickups = [];
  match.arena!.pads = [];
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  return match;
}
function put(match: Match, i: number, x: number, z: number) {
  Object.assign(match.players[i]!, { x, z, y: 0, vy: 0, gliding: false, past: [], shove: [0, 0] });
}
/** Holds everyone still for a while, as the game goes on. */
function hold(match: Match, seconds: number, each?: () => void) {
  const spots = match.players.map((p) => ({ x: p.x, y: p.y, z: p.z }));
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    match.tick();
    match.players.forEach((p, n) => Object.assign(p, spots[n], { vy: 0 }));
    each?.();
  }
}
/** Brings the ship in now and lets it reach its circle. */
function anchor(match: Match) {
  match.pirateAt = match.playTime;
  hold(match, SHIP_ARRIVE + 0.2);
  const ship = match.ship!;
  assert.ok(ship, 'the ship never came');
  assert.equal(ship.stage, 1);
  return ship;
}

test('only Island games have a pirate ship, about one in three, never in the first 30 seconds', () => {
  const random = seeded(12);
  for (const kind of MAP_KINDS.filter((k) => k !== 'island')) {
    for (let i = 0; i < 200; i++) assert.equal(pirateMoment(kind, random), Infinity, kind);
  }
  let some = 0;
  for (let i = 0; i < 1500; i++) {
    const at = pirateMoment('island', random);
    if (at === Infinity) continue;
    some++;
    assert.ok(at >= PIRATE_WINDOW[0] && at <= PIRATE_WINDOW[1], `at ${at}`);
  }
  assert.ok(some > 400 && some < 600, `${some} in 1500`);
  for (const kind of MAP_KINDS.filter((k) => k !== 'island')) {
    for (let seed = 0; seed < 20; seed++) {
      const match = new Match(['a', 'b'], seeded(seed));
      match.useMap(kind, seed);
      assert.equal(match.pirateAt, Infinity, kind);
    }
  }
});

test('the beta test option can force the pirates soon on the Island, or keep them away', () => {
  assert.deepEqual(testPicks({ pirates: 'always' }), { pirates: true });
  assert.deepEqual(testPicks({ pirates: 'never' }), { pirates: false });
  assert.deepEqual(testPicks({ pirates: 'random' }), {});
  assert.deepEqual(testPicks({ pirates: 'arr' }), {});
  const option = manifest.testOptions!.find((o) => o.key === 'pirates')!;
  assert.deepEqual(option.choices.map((c) => c.value), ['random', 'never', 'always']);
  assert.deepEqual(option.needs?.values, ['island']);

  const match = new Match(['a'], seeded(5), { map: 'island', pirates: true });
  assert.equal(match.pirateAt, TEST_SOON);
  while (match.phase !== 'play') match.tick();
  run(match, TEST_SOON - 0.5);
  assert.equal(match.ship, null);
  run(match, 1);
  assert.ok(match.ship);
  assert.equal(match.view().test, true);

  assert.equal(new Match(['a'], seeded(6), { map: 'city', pirates: true }).pirateAt, Infinity);
  for (let seed = 0; seed < 20; seed++) {
    assert.equal(new Match(['a'], seeded(seed), { map: 'island', pirates: false }).pirateAt, Infinity);
  }
});

test('it sails in, circles the island out at sea for a minute, then sails away', () => {
  const match = island('a');
  put(match, 0, 0, 0);
  match.pirateAt = match.playTime;
  match.tick();
  const ship = match.ship!;
  assert.equal(ship.stage, 0);
  assert.ok(Math.hypot(ship.x, ship.z) > SHIP_ORBIT + 50, 'it starts far out');
  let closest = Infinity;
  let turned = 0;
  let last = Math.atan2(ship.x, ship.z);
  hold(match, SHIP_ARRIVE + SHIP_STAYS + 0.5, () => {
    if (!match.ship) return;
    closest = Math.min(closest, Math.hypot(match.ship.x, match.ship.z));
    const now = Math.atan2(match.ship.x, match.ship.z);
    turned += Math.atan2(Math.sin(now - last), Math.cos(now - last));
    last = now;
  });
  assert.ok(closest > SHORE + 20, `always out at sea: ${closest}`);
  assert.ok(Math.abs(closest - SHIP_ORBIT) < 1);
  assert.ok(Math.abs(turned) > 2, `it went round: ${turned}`);
  assert.equal(match.ship?.stage, 2, 'sailing away');
  hold(match, SHIP_LEAVE + 0.2);
  assert.equal(match.ship, null);
  // It never ends the game, never counts as standing, and leaves a lone survivor be.
  assert.equal(match.phase, 'play');
  assert.equal(match.players.length, 1);
  assert.ok(match.players[0]!.alive);
});

test('it leaves a treasure chest on the beach that gives a good weapon and full armor', () => {
  for (let seed = 0; seed < 10; seed++) {
    const match = new Match(['a', 'b'], seeded(seed), { map: 'island', pirates: true });
    while (match.phase !== 'play') match.tick();
    run(match, TEST_SOON + 0.1);
    assert.equal(match.chest, null, 'not until it arrives');
    run(match, SHIP_ARRIVE + 0.1);
    const chest = match.chest!;
    assert.ok(chest, 'a chest');
    const out = Math.hypot(chest.x, chest.z);
    assert.ok(out > INLAND && out < SHORE, `on the sand: ${out}`);
    const ship = match.ship!;
    assert.ok(Math.hypot(ship.x - chest.x, ship.z - chest.z) < 80, 'just off the beach from the ship');
  }

  const match = island('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, -50, 0);
  anchor(match);
  const chest = match.chest!;
  const a = match.players[0]!;
  a.armor = 10;
  put(match, 0, chest.x, chest.z);
  match.tick();
  assert.equal(match.chest, null);
  assert.ok(CHEST_WEAPONS.includes(WEAPONS[a.weapon]!), WEAPONS[a.weapon]);
  assert.ok((a.owned & (1 << a.weapon)) !== 0);
  assert.equal(a.armor, CHEST_ARMOR);
  assert.deepEqual(match.view().looted, ['a', a.weapon]);
  assert.equal(match.view().chest, null);

  // It gives a weapon you haven't got, if there is one.
  const random = seeded(2);
  const sniper = WEAPONS.indexOf('sniper');
  const rpg = WEAPONS.indexOf('rpg');
  const flame = WEAPONS.indexOf('flame');
  for (let i = 0; i < 30; i++) {
    assert.equal(chestWeapon(1 | (1 << sniper) | (1 << rpg), random), flame);
    assert.ok([sniper, rpg, flame].includes(chestWeapon(0b11111, random)));
  }
});

test('its cannons fire at people near the shore, and land where the marker shows', () => {
  const match = island('shore', 'inland');
  put(match, 0, 0, 0);
  put(match, 1, 0, 0);
  const ship = anchor(match);
  // One on the beach right by the ship, one safe in the middle.
  const angle = Math.atan2(ship.x, ship.z);
  const beach = { x: Math.sin(angle) * 185, z: Math.cos(angle) * 185 };
  put(match, 0, beach.x, beach.z);
  put(match, 1, 0, 0);
  match.players[0]!.hp = 1e9;
  ship.nextShot = match.now;
  const landings: { x: number; z: number }[] = [];
  hold(match, 6, () => {
    // Keep the ship where it is, so the beach stays close.
    Object.assign(match.ship!, { angle });
    for (const [x, , z, by] of match.view().booms) if (by === 'pirates') landings.push({ x, z });
  });
  assert.ok(landings.length >= 1, 'it fired');
  for (const l of landings) {
    assert.ok(Math.hypot(l.x - beach.x, l.z - beach.z) <= CANNON_MISS + 0.01, 'near the one on the shore');
  }
  assert.equal(match.players[1]!.hp, MAX_HP, 'nobody fires at the middle');

  // A cannonball in the air shows where it will land, and lands there.
  ship.nextShot = match.now;
  match.tick();
  const ball = match.view().cannonballs.at(-1);
  assert.ok(ball, 'a cannonball');
  const [, , y, , tx, , tz, left] = ball;
  assert.ok(left > CANNON_FLIGHT - 0.2 && left <= CANNON_FLIGHT);
  assert.ok(y > 0);
  let boom: [number, number, number, string] | undefined;
  for (let i = 0; i < 80 && !boom; i++) {
    match.tick();
    boom = match.view().booms.find(([x, , z, by]) => by === 'pirates' && x === tx && z === tz);
  }
  assert.ok(boom);
  assert.deepEqual([boom[0], boom[2]], [tx, tz]);
});

test('a cannonball blast hurts people near where it lands, less further out, and knocks out for nobody', () => {
  assert.equal(cannonDamage(0), CANNON_DAMAGE);
  assert.ok(cannonDamage(2) > cannonDamage(4));
  assert.equal(cannonDamage(CANNON_BLAST + 0.1), 0);

  const match = island('a', 'b', 'c', 'd');
  put(match, 0, 0, 0);
  const ship = anchor(match);
  ship.nextShot = Infinity;
  const at = { x: 100, y: 0, z: 0 };
  put(match, 0, 100, 0);
  put(match, 1, 103, 0);
  put(match, 2, 120, 0);
  put(match, 3, -60, 0);
  match.players[0]!.hp = 20;
  match.cannonballs.push({ id: 999, ...at, from: { x: 300, y: 3, z: 0 }, to: at, firedAt: match.now - CANNON_FLIGHT + 0.01 });
  match.tick();
  const [a, b, c] = match.players;
  assert.ok(!a!.alive, 'right underneath');
  assert.equal(a!.by, 'pirates');
  assert.ok(b!.hp < MAX_HP && b!.hp > MAX_HP - CANNON_DAMAGE, `${b!.hp}`);
  assert.equal(c!.hp, MAX_HP);
  assert.ok(match.players.every((p) => p.kills === 0));
  assert.deepEqual(match.view().outs, [['pirates', 'a', -1]]);
  assert.equal(match.phase, 'play');
});

test('bots run from where a cannonball will land, and go for the treasure', () => {
  const match = island('bot');
  put(match, 0, 0, 0);
  const ship = anchor(match);
  ship.nextShot = Infinity;
  match.chest = null;
  const bot = new Bot('bot', seeded(4));
  put(match, 0, 50, 0);
  const at = { x: 51, y: 0, z: 0 };
  match.cannonballs.push({ id: 999, ...at, from: { x: 300, y: 3, z: 0 }, to: at, firedAt: match.now });
  for (let i = 0; i < 20 * 2; i++) {
    bot.think(match);
    match.tick();
  }
  const me = match.players[0]!;
  assert.ok(Math.hypot(me.x - at.x, me.z - at.z) > CANNON_BLAST, 'it got clear');
  run(match, 1);

  // With a chest in reach it heads over and opens it.
  match.chest = { x: me.x + 40, z: me.z };
  for (let i = 0; i < 20 * 12 && match.chest; i++) {
    bot.think(match);
    match.tick();
  }
  assert.equal(match.chest, null, 'it grabbed the chest');
  assert.ok(CHEST_WEAPONS.includes(WEAPONS[me.weapon]!));
});

test('cues: a sea shanty for everyone when it comes, cannons, a whistle near where it lands, a bell as it goes', () => {
  const match = island('a', 'b');
  put(match, 0, 0, 0);
  put(match, 1, 0, 0);
  let before = match.view();
  match.pirateAt = match.playTime;
  match.tick();
  assert.ok(cuesFor(before, match.view(), 'b').includes('shanty'));
  const ship = anchor(match);
  const angle = Math.atan2(ship.x, ship.z);
  put(match, 0, Math.sin(angle) * 185, Math.cos(angle) * 185);
  put(match, 1, 0, 0);
  ship.nextShot = match.now;
  before = match.view();
  match.tick();
  const shoreCues = cuesFor(before, match.view(), 'a');
  const middleCues = cuesFor(before, match.view(), 'b');
  assert.ok(shoreCues.includes('cannon') && shoreCues.includes('whistle'));
  assert.ok(!middleCues.includes('whistle') && !middleCues.includes('cannon'));
  ship.since = match.now - SHIP_STAYS;
  ship.nextShot = Infinity;
  before = match.view();
  match.tick();
  assert.ok(cuesFor(before, match.view(), 'b').includes('bell'));
});
