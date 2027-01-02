import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aimFrom, along, angleBetween, gap, Gun, leadSpot, meet, muzzleOf, shotLasts, spotOf } from '../src/guns.ts';
import { noseOf } from '../src/flight.ts';
import { AIM_HELP, HEAT, HIT_SIZE, SHOT } from '../src/tuning.ts';
import { BUSY, EMPTY, plane } from './help.ts';

/** Holds the button for a while, and says when each shot went. */
function hold(gun: Gun, seconds: number, dt: number): number[] {
  const times: number[] = [];
  for (let t = 0; t < seconds; t += dt) {
    gun.pass(dt);
    while (gun.fire()) times.push(t);
  }
  return times;
}

test('the guns are as quick at any frame rate', () => {
  for (const dt of [1 / 144, 1 / 60, 1 / 20]) {
    const shots = hold(new Gun(), 2, dt).length;
    assert.ok(Math.abs(shots - 2 / SHOT.each) <= 1, `${shots} shots at ${1 / dt} frames a second`);
  }
});

test('held for long they overheat, and shoot again once they\'ve cooled', () => {
  const gun = new Gun();
  const times = hold(gun, 12, 1 / 60);
  const stop = times.findIndex((t, i) => times[i + 1]! - t > 1);
  assert.ok(times[stop]! > 3 && times[stop]! < 4, `too hot after ${times[stop]} s`);
  const wait = times[stop + 1]! - times[stop]!;
  assert.ok(wait > 2.5 && wait < 3.5, `cool again after ${wait} s`);
  // Short bursts never do.
  const bursts = new Gun();
  for (let i = 0; i < 20; i++) {
    hold(bursts, 1, 1 / 60);
    assert.ok(!bursts.hot);
    for (let t = 0; t < 1.5; t += 1 / 60) bursts.pass(1 / 60);
  }
  assert.ok(bursts.heat < HEAT.most / 2);
});

test('nothing slips past between two moments, however fast', () => {
  assert.ok(meet([0, 0, 0], [0, 0, 1000], [-500, 0, 500], [500, 0, 500], 1), 'both are in the middle at once');
  assert.ok(!meet([0, 0, 0], [0, 0, 1000], [-500, 0, 100], [500, 0, 100], 1), 'the same place at different times');
  assert.ok(meet([0, 0, 0], [0, 0, 11], [HIT_SIZE - 0.1, 0, 5], [HIT_SIZE - 0.1, 0, 5], HIT_SIZE));
  assert.ok(!meet([0, 0, 0], [0, 0, 11], [HIT_SIZE + 0.1, 0, 5], [HIT_SIZE + 0.1, 0, 5], HIT_SIZE));
});

test('a shot at the mark and somebody flying straight arrive together', () => {
  for (const [yaw, speed] of [[Math.PI / 2, 42], [0, 72], [Math.PI, 72], [2, 27]] as const) {
    const it = { ...plane(20, 100, 90, yaw), speed };
    const spot = leadSpot([0, 90, 0], spotOf(it), noseOf(it), speed)!;
    const t = gap([0, 90, 0], spot) / SHOT.speed;
    assert.ok(gap(along(spotOf(it), noseOf(it), speed * t), spot) < 0.01);
  }
  assert.equal(leadSpot([0, 0, 0], [0, 0, 190], [0, 0, 1], 72), null, 'flying out of reach');
});

test('aiming helps when you\'re nearly on, a bit more on touch, and never otherwise', () => {
  const me = plane(0, 90, 0);
  const at = (off: number) => {
    const it = { ...plane(Math.sin(off) * 103, 90, Math.cos(off) * 103), speed: 0, id: 'b' };
    return (help: number) => ({ ...aimFrom(me, [it], help), to: spotOf(it) });
  };
  const misses = ({ from, way, to }: ReturnType<ReturnType<typeof at>>) => angleBetween(way, [to[0] - from[0], to[1] - from[1], to[2] - from[2]].map((v) => v / gap(to, from)) as unknown as [number, number, number]) * gap(to, from);
  assert.ok(misses(at(0.04)(AIM_HELP.other)) < 0.1, 'right on it');
  assert.ok(misses(at(0.06)(AIM_HELP.other)) < HIT_SIZE, 'just enough to hit');
  assert.ok(!at(0.1)(AIM_HELP.other).mark!.on);
  assert.ok(at(0.1)(AIM_HELP.touch).mark!.on);
  assert.deepEqual(at(0.2)(AIM_HELP.touch).way, noseOf(me), 'a wide miss goes straight on');
  assert.equal(at(1)(AIM_HELP.touch).mark, null);
});

test('shots stop at the ground and at obstacles', () => {
  const post = shotLasts(BUSY, [0, 50, 100], [0, 0, 1]) * SHOT.speed;
  assert.ok(Math.abs(post - 41) < 3, `it stopped after ${post}`);
  const sea = shotLasts(EMPTY, [0, 50, 0], [0, -1, 0]) * SHOT.speed;
  assert.ok(Math.abs(sea - 50) < 3);
  assert.equal(shotLasts(EMPTY, muzzleOf(plane()), [0, 0, 1]), SHOT.range / SHOT.speed);
});
