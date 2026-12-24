import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromString, KITES, nestAt, PEOPLE, SPOTS, spotAt, stringOf } from '../src/beach.ts';
import { FRIES, PIZZA } from '../src/snacks.ts';
import { SAFE_SECONDS, TANGLE_REACH, TANGLE_SECONDS } from '../src/tuning.ts';
import { noMore, playing, put, run } from './help.ts';

function start() {
  const match = playing(['a'], 3, 7, true);
  noMore(match);
  match.snacks = [];
  Object.assign(match.trouble.kid, { left: 999 });
  Object.assign(match.trouble.granny, { rest: 999, left: 999 });
  Object.assign(match.trouble.dog, { mode: 'rest', left: 999 });
  return match;
}
/** Halfway up a kite's string right now, and 8 to one side of it, on the way to it. */
function beside(match: ReturnType<typeof start>, kite = KITES[0]!) {
  const mid = stringOf(kite, match.time + 0.5)[4]!;
  return { x: mid.x - 8, y: mid.y, z: mid.z };
}

test('flying through a string tangles you for a second, and you keep your snack', () => {
  const match = start();
  const { x, y, z } = beside(match);
  const a = put(match, 'a', x, y + 0.6, z, { yaw: Math.PI / 2, held: PIZZA });
  a.held = FRIES;
  run(match, 1.5, () => a.tangle > 0);
  assert.ok(a.tangle > 0);
  assert.deepEqual(match.news.map((h) => [h.what, h.whom]), [['tangle', 'a']]);
  // No control, and going nowhere.
  a.fly = { steer: 1, push: 1, flap: true, dive: false };
  const from = { ...a };
  match.drop('a');
  const took = run(match, 5, () => a.tangle === 0);
  assert.ok(Math.abs(took - TANGLE_SECONDS) < 0.11, `${took}`);
  assert.ok(Math.hypot(a.x - from.x, a.z - from.z) < 5 && Math.abs(a.yaw - from.yaw) < 0.2);
  assert.equal(a.held, FRIES);
  assert.equal(a.tally.tangled, 1);
  // Free to go, without being caught again straight away.
  run(match, SAFE_SECONDS - 0.2);
  assert.equal(a.tangle, 0);
  assert.ok(a.speed > 10);
});

test('going round it or over it is fine', () => {
  for (const [up, along] of [[0, 9], [6, 0]] as const) {
    const match = start();
    const { x, y, z } = beside(match);
    const a = put(match, 'a', x, y + up, z + along, { yaw: Math.PI / 2 });
    run(match, 1.2, () => a.tangle > 0);
    assert.equal(a.tangle, 0);
  }
});

test('no string is in the way of a snack or a nest, and they are all up out of a skimming gull’s way but at the bottom', () => {
  for (const kite of KITES) {
    for (let time = 0; time < 90; time += 1) {
      const line = stringOf(kite, time);
      assert.ok(line.at(-1)!.y > 14 && line.at(-1)!.y < 21);
      for (const s of SPOTS) assert.ok(fromString(line, { ...spotAt(s, time), y: 0.9 }) > TANGLE_REACH + 0.3, `${s.x}, ${s.z}`);
      for (let n = 0; n < 8; n++) assert.ok(fromString(line, { ...nestAt(n), y: 7 }) > 8);
      // Skimming, only right by whoever's flying it.
      const at = PEOPLE[kite.who]!;
      for (const p of line) if (Math.hypot(p.x - at.x, p.z - at.z) > 3) assert.ok(p.y > 2.2, `${p.y}`);
    }
  }
});

test('there are more kites as the day goes on, and none come loose in the big wave', () => {
  const match = playing(['a']);
  const up = () => KITES.filter((k) => match.here(k.who)).length;
  assert.equal(up(), 2);
  run(match, 400, () => match.round === 1);
  assert.equal(up(), 3);
  run(match, 400, () => match.round === 2);
  assert.equal(up(), 4);
  // Whoever's flying one still has it when they're bobbing about.
  for (const kite of KITES) {
    const line = stringOf(kite, 60, 20);
    assert.ok(line[0]!.z > 15 && line.at(-1)!.y > 14);
  }
});
