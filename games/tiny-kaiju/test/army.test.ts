import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Match } from '../src/match.ts';
import { isRoad, COLUMNS, CELL, ROWS } from '../src/town.ts';
import { ARMY_AFTER, ARMY_BACK, PARACHUTE_SECONDS, TANKS, TOY_POINTS } from '../src/tuning.ts';
import { dadComes, place, power, run, score, smash, started, until } from './help.ts';

/** The second round (or another), with nothing in the way of the army but the town. */
function marched(round = 2, ids = ['a', 'b']): Match {
  const match = started(ids);
  match.round = round;
  match.army.start(match);
  return match;
}
const landed = (match: Match) => {
  run(match, ARMY_AFTER + PARACHUTE_SECONDS + 3);
  return match.army.units;
};

test('there’s no army in the first round, and one more tank in the third and with a crowd', () => {
  const count = (round: number, players = 2) => {
    const units = landed(marched(round, ['a', 'b', 'c', 'd', 'e'].slice(0, players)));
    return [units.filter((u) => u.kind === 'tank').length, units.filter((u) => u.kind === 'heli').length];
  };
  assert.deepEqual(count(1), [0, 0]);
  assert.deepEqual(count(2), [TANKS, 1]);
  assert.deepEqual(count(3), [TANKS + 1, 1]);
  assert.deepEqual(count(2, 5), [TANKS + 1, 1]);
});

test('they come down by parachute, and tanks keep to the roads', () => {
  const match = marched();
  until(match, () => match.army.units.length > 0);
  assert.ok(match.army.units[0]!.y > 3 && match.view().army[0]!.landing);
  landed(match);
  for (let i = 0; i < 400; i++) {
    match.tick();
    for (const u of match.army.units.filter((one) => one.kind === 'tank' && one.landing === 0)) {
      assert.ok(isRoad(2, Math.floor(u.x / CELL + COLUMNS / 2), Math.floor(u.z / CELL + ROWS / 2)), `a tank at ${u.x}, ${u.z}`);
    }
  }
});

test('a dart pushes you back a bit without knocking you over', () => {
  const match = marched();
  const [tank] = landed(match).filter((u) => u.kind === 'tank');
  match.army.units = [tank!];
  match.town = [];
  const a = match.find('a')!;
  place(match.find('b')!, -tank!.x, -tank!.z);
  // Closer than it needs to be, in toward the middle.
  const long = Math.hypot(tank!.x, tank!.z) || 1;
  place(a, tank!.x - (tank!.x / long) * 2.5, tank!.z - (tank!.z / long) * 2.5);
  match.flat = true;
  match.phaseEnds = Infinity;
  Object.assign(tank!, { nextFire: match.now, target: 'a' });
  match.find('b')!.safeUntil = Infinity;
  until(match, () => match.army.darts.length > 0);
  assert.equal(match.view().flying[0]!.what, 'dart');
  const { x, z } = a;
  until(match, () => a.flung === 1);
  assert.equal(match.view().players[0]!.slip, true);
  run(match, 0.8);
  const moved = Math.hypot(a.x - x, a.z - z);
  assert.ok(moved > 0.4 && moved < 2, `moved ${moved}`);
  assert.equal(a.knocks, 0);
});

test('they go for whoever’s in the lead a little more often', () => {
  const match = marched();
  landed(match);
  const [tank] = match.army.units;
  match.find('b')!.score = 9;
  const choose = (match.army as unknown as { choose(m: Match, u: unknown, reach: number): { id: string } }).choose.bind(match.army);
  let lead = 0;
  for (let i = 0; i < 2000; i++) if (choose(match, tank, Infinity).id === 'b') lead++;
  assert.ok(lead > 1100 && lead < 1500, `${lead} of 2000`);
});

test('one smash finishes a tank, for a point, and another comes along later', () => {
  const match = marched();
  const [tank] = landed(match).filter((u) => u.kind === 'tank');
  match.army.units = [tank!];
  match.army.coming = [];
  tank!.nextFire = Infinity;
  const a = match.find('a')!;
  place(a, tank!.x + 1.2, tank!.z, -Math.PI / 2);
  smash(match, 'a');
  assert.equal(match.army.units.length, 0);
  assert.equal(score(match, 'a'), TOY_POINTS);
  assert.equal(a.gained, TOY_POINTS);
  run(match, ARMY_BACK - 1.5);
  assert.equal(match.army.units.length, 0);
  run(match, 1.5);
  assert.equal(match.army.units.length, 1);
});

test('the helicopter takes a hop to reach, and a crab can throw a tank', () => {
  const match = marched();
  landed(match);
  const heli = match.army.units.find((u) => u.kind === 'heli')!;
  const tank = match.army.units.find((u) => u.kind === 'tank')!;
  match.army.units = [heli];
  match.army.coming = [];
  const a = match.find('a')!;
  heli.nextFire = tank.nextFire = Infinity;
  heli.target = 'a';
  place(a, heli.x, heli.z);
  a.y = 0;
  match.town = [];
  match.flat = true;
  match.phaseEnds = Infinity;
  smash(match, 'a');
  assert.equal(match.army.units.length, 1, 'reached it from the ground');
  match.hop('a');
  run(match, 0.3);
  match.smash('a');
  match.tick();
  assert.equal(match.army.units.length, 0);
  run(match, 1);
  match.army.units = [tank];
  place(a, tank.x + 1, tank.z);
  power(match, 'a', 'crab');
  assert.equal(match.view().players[0]!.holding, 'tank');
  assert.equal(match.army.units.length, 0);
  assert.equal(score(match, 'a'), TOY_POINTS * 2);
});

test('the army freezes for Dad: nothing moves, fires or pushes, and there’s a moment’s peace afterward', () => {
  const match = marched();
  landed(match);
  dadComes(match);
  for (const u of match.army.units) Object.assign(u, { nextFire: 0 });
  until(match, () => match.dad()?.stage === 'look');
  match.tick();
  const where = () => JSON.stringify(match.army.units.map((u) => [u.x, u.y, u.z, u.yaw, u.aim]));
  const before = where();
  const flung = match.players.map((p) => p.flung);
  until(match, () => {
    if (match.dad() === null) return true;
    assert.equal(match.army.darts.length, 0);
    assert.equal(where(), before);
    return false;
  });
  assert.notEqual(where(), before);
  assert.deepEqual(match.players.map((p) => p.flung), flung);
  run(match, 0.9);
  assert.equal(match.army.darts.length, 0);
});

test('they’re gone when the round is over', () => {
  const match = marched();
  landed(match);
  match.phaseEnds = match.now;
  match.tick();
  assert.equal(match.phase, 'scores');
  assert.deepEqual([match.view().army, match.view().flying], [[], []]);
});
