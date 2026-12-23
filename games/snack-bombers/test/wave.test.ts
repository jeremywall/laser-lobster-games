import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isHere, KID, PEOPLE, personAt, PIER, spotAt, SPOTS } from '../src/beach.ts';
import { Match } from '../src/match.ts';
import { stepGull, STILL } from '../src/physics.ts';
import { FRIES, ICE_CREAM } from '../src/snacks.ts';
import { GRAB_HIGH, RUSH_SECONDS, SKIM } from '../src/tuning.ts';
import { crestAt, reaches, SHORE_Z, surfaceAt, WARN_SECONDS, WASH_Z, waterline, WAVE_SECONDS } from '../src/wave.ts';
import { dice, DT, lying, noMore, playing, put, run } from './help.ts';

const washed = PEOPLE.flatMap((p, i) => (p.sea ? [i] : []));

/** A round where the horn's just gone. */
function horn() {
  const match = playing(['a', 'b']);
  put(match, 'a', 60, 20, 55);
  put(match, 'b', -60, 20, 55);
  match.waveIn = 0;
  match.tick();
  return match;
}

test('the sea pulls back first, and it is five seconds before the wave is anywhere near', () => {
  assert.ok(waterline(4) > SHORE_Z + 15);
  for (let sea = 0; sea < WARN_SECONDS; sea += 0.1) assert.ok(surfaceAt(50, sea) < 0.1, `${sea}`);
  assert.ok(reaches(SHORE_Z) > WARN_SECONDS && reaches(SHORE_Z) < WARN_SECONDS + 2);
  assert.ok(reaches(-10) > reaches(10));
  assert.ok(Math.abs(crestAt(reaches(0))) < 0.01);
  assert.equal(reaches(WASH_Z - 1), Infinity, 'it stops short of the tables');
  assert.ok(waterline(8.5) < WASH_Z + 1);
  // And it's all back to normal.
  for (const sea of [-1, WAVE_SECONDS, 60]) {
    assert.equal(waterline(sea), SHORE_Z);
    assert.equal(surfaceAt(20, sea), 0);
  }
});

test('at most one a round, with a horn before it, and over before the double points', () => {
  let waves = 0;
  for (let seed = 1; seed < 16; seed++) {
    const match = new Match(['a'], 3, dice(seed));
    const horns = [0, 0, 0];
    let last = 0;
    run(match, 400, () => false, () => {
      for (const h of match.news) {
        if (h.n <= last) continue;
        last = h.n;
        if (h.what === 'horn') horns[match.round]!++;
      }
      if (match.rush) assert.ok(match.sea < 0 || match.sea >= WAVE_SECONDS, `${match.clock}`);
    });
    assert.ok(RUSH_SECONDS > 0 && horns.every((n) => n <= 1), horns.join());
    waves += horns[0]! + horns[1]! + horns[2]!;
  }
  assert.ok(waves > 20 && waves < 45, `${waves} in 45 rounds`);
});

test('it carries people and their snacks out to sea, smoothly, and leaves everyone further up alone', () => {
  assert.ok(washed.length > 20 && washed.includes(KID));
  const taken = washed.map((i) => PEOPLE[i]!.sea!);
  for (const [n, a] of taken.entries()) {
    assert.ok(a.z > SHORE_Z + 4 && !PIER.some((d) => Math.abs(a.x - d.x) < d.halfX + 2 && Math.abs(a.z - d.z) < d.halfZ + 2), `${a.x}, ${a.z}`);
    for (const b of taken.slice(n + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 3);
  }
  for (const [i, p] of PEOPLE.entries()) {
    let was = personAt(p, 10, 10);
    for (let t = 10; t < 26; t += DT) {
      const now = personAt(p, t, 10);
      assert.ok(Math.hypot(now.x - was.x, now.z - was.z) < 1.6 && Math.abs(now.y - was.y) < 1.7, `${i} jumped at ${t}`);
      was = now;
    }
    if (p.sea) assert.ok(was.afloat === 1 && Math.hypot(was.x - p.sea.x, was.z - p.sea.z) < 0.01);
    else assert.equal(was.y, 0);
  }
  for (const s of SPOTS) {
    const at = spotAt(s, 40, 10);
    assert.equal(at.z > SHORE_Z, PEOPLE[s.owner]!.sea !== undefined || PEOPLE[s.owner]!.stance === 'swim');
    assert.ok(Math.abs(at.y - SKIM) < GRAB_HIGH, 'still in reach');
  }
});

test('a gull can grab a snack that has floated out, and hit people out there', () => {
  const match = horn();
  noMore(match);
  const spot = SPOTS.findIndex((s) => !s.held && PEOPLE[s.owner]!.sea && isHere(PEOPLE[s.owner]!, 0));
  match.snacks = [{ id: 1, kind: FRIES, spot, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, by: '' }];
  run(match, WAVE_SECONDS);
  assert.deepEqual(match.news.map((h) => h.what), []);
  const at = match.whereIs(match.snacks[0]!);
  assert.ok(at.z > SHORE_Z);
  const a = put(match, 'a', at.x, 1, at.z);
  match.tick();
  assert.equal(a.held, FRIES);
  assert.equal(a.tally.fished, 1);
  // Now drop them on somebody else who's bobbing about.
  const other = washed.find((i) => i !== SPOTS[spot]!.owner && match.here(i))!;
  const { sea } = PEOPLE[other]!;
  put(match, 'a', sea!.x, 6, sea!.z, { speed: 0 });
  match.drop('a');
  put(match, 'a', 60, 20, 0);
  run(match, 2);
  assert.equal(a.round, 1);
});

test('loose snacks float out too, and are still there a while later', () => {
  const match = horn();
  noMore(match);
  const s = lying(match, FRIES, 25, 0.35, -5);
  run(match, WAVE_SECONDS);
  assert.ok(s.z > SHORE_Z + 3, `${s.z}`);
  assert.ok(match.snacks.includes(s));
  // Up by the tables nothing moves.
  const dry = playing(['a']);
  noMore(dry);
  dry.waveIn = 0;
  put(dry, 'a', 60, 20, 55);
  const t = lying(dry, FRIES, 25, 0.35, -28);
  run(dry, 11);
  assert.equal(t.z, -28);
});

test('the wave lifts you over it, washes ice cream away, and the kid stops squirting', () => {
  const match = horn();
  match.patches = [{ id: 1, x: 30, y: 0, z: 2, left: 60 }, { id: 2, x: 30, y: 0, z: -30, left: 60 }];
  match.trouble.off = false;
  let [high, news] = [0, ''];
  run(match, WAVE_SECONDS + 10, () => false, () => {
    const a = put(match, 'a', -9, Math.max(1, match.gull('a')!.y), 5, { speed: 0 });
    high = Math.max(high, a.y);
    news += match.news.map((h) => h.what).join();
    if (match.sea > 9) assert.equal(match.trouble.kid.target, '');
  });
  assert.ok(high > 2.5, `${high}`);
  assert.ok(news.includes('wave'));
  assert.deepEqual(match.patches.map((p) => p.id), [2]);
  assert.equal(match.gull('a')!.tumble, 0);
});

test('nothing stops you while it comes in, wherever you are', () => {
  for (const [x, z] of [[0, 43], [14, 1], [-14, -36], [20, 30], [0, 20]] as const) {
    const b = { ...match0().gulls[0]!, x, z, y: 0.9, yaw: 1 };
    for (let sea = 0; sea < WAVE_SECONDS; sea += DT) {
      const was = b.y;
      stepGull(b, STILL, DT, sea);
      assert.ok(Math.abs(b.y - was) < 1.2 && b.y >= SKIM - 0.01 && b.speed > 5);
    }
  }
});
const match0 = () => playing(['a']);

test('the next round starts with a dry beach', () => {
  const match = horn();
  run(match, 200, () => match.round === 1);
  assert.equal(match.wave, -1);
  assert.equal(personAt(PEOPLE[KID]!, match.time, match.view().wave).afloat, 0);
});

test('the beach is busier every round, and there is more to eat, with three rounds or five', () => {
  for (const rounds of [3, 5]) {
    const match = new Match(['a', 'b'], rounds, dice(3));
    const seen: [day: number, people: number, snacks: number][] = [];
    for (let round = 0; round < rounds; round++) {
      run(match, 200, () => match.phase === 'play' && match.round === round);
      seen.push([match.day, PEOPLE.filter((_, i) => match.here(i)).length, match.snacks.length]);
      for (const s of match.snacks) if (s.spot >= 0) assert.ok(match.here(SPOTS[s.spot]!.owner));
    }
    assert.equal(seen[0]![0], 0);
    assert.equal(seen.at(-1)![0], 1);
    for (let i = 1; i < rounds; i++) assert.ok(seen[i]![0] > seen[i - 1]![0] && seen[i]![1] > seen[i - 1]![1] && seen[i]![2] >= seen[i - 1]![2], JSON.stringify(seen));
    assert.ok(seen.at(-1)![2] > seen[0]![2]);
  }
  assert.ok(ICE_CREAM > 0);
});
