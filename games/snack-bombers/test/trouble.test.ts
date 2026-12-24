import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOG_RUNS, GRANNY, KID, PEOPLE } from '../src/beach.ts';
import type { Gull, Match } from '../src/match.ts';
import type { Fly } from '../src/physics.ts';
import { PIZZA } from '../src/snacks.ts';
import { AIM_SECONDS, GRANNY_REACH, SOAK_SECONDS } from '../src/tuning.ts';
import { noMore, playing, put, run } from './help.ts';

const kid = PEOPLE[KID]!;
const granny = PEOPLE[GRANNY]!;
const fly = (more: Partial<Fly>): Fly => ({ steer: 0, push: 0, flap: false, dive: false, ...more });
const count = (match: Match, what: string) => match.news.filter((h) => h.what === what).length;

function start(ids = ['a']): Match {
  const match = playing(ids, 3, 7, true);
  noMore(match);
  match.snacks = [];
  match.trouble.noStrings = true;
  for (const id of ids) put(match, id, 60, 20, 55);
  // One thing at a time: the others are far away or asleep.
  match.trouble.kid.left = match.trouble.granny.rest = match.trouble.granny.left = 999;
  Object.assign(match.trouble.dog, { mode: 'rest', left: 999, x: -40 });
  return match;
}

/** Flies past the kid, who aims, and says if the water got them. */
function squirtedAt(steer: number): { soaked: boolean; warned: number; a: Gull; match: Match } {
  const match = start();
  match.trouble.kid.left = 0;
  const a = put(match, 'a', kid.x - 16, 6, kid.z - 4, { yaw: Math.PI / 2 });
  let warned = 0;
  let squirted = false;
  run(match, 4, () => a.soak > 0 || (squirted && match.trouble.water === null), () => {
    a.y = 6;
    if (!squirted && match.trouble.kid.target) warned += 0.05;
    // Turns when it sees the glint, after a moment to think.
    a.fly = fly(warned > 0.5 ? { steer, push: steer ? -1 : 0 } : {});
    squirted ||= match.trouble.water !== null;
  });
  return { soaked: a.soak > 0, warned, a, match };
}

test('the kid with the water gun warns you, then soaks you if you fly straight on', () => {
  const { soaked, warned, a, match } = squirtedAt(0);
  assert.ok(soaked);
  assert.ok(warned > AIM_SECONDS - 0.2, `${warned} s of warning`);
  assert.equal(count(match, 'soak'), 1);
  // It can't flap for two seconds.
  a.fly = fly({ flap: true });
  const from = a.y;
  run(match, SOAK_SECONDS - 0.2);
  assert.ok(a.y < from);
  const low = a.y;
  run(match, 1);
  assert.ok(a.y > low + 3);
});

test('turning when you see the glint dodges it', () => {
  for (const way of [-1, 1]) assert.ok(!squirtedAt(way).soaked);
});

test('the kid leaves you alone far away, and does not pick the same one twice running', () => {
  const match = start(['a', 'b']);
  match.trouble.kid.left = 0;
  run(match, 2, () => false, () => { for (const g of match.gulls) Object.assign(g, { x: 55, y: 15, z: -30 }); });
  assert.equal(match.trouble.kid.target, '');
  const aimed: string[] = [];
  run(match, 40, () => false, () => {
    match.gulls.forEach((g, i) => Object.assign(g, { x: kid.x + 6 + i * 3, y: 8, z: kid.z, safe: 0, soak: 0 }));
    const { target } = match.trouble.kid;
    if (target && aimed.at(-1) !== target) aimed.push(target);
  });
  assert.ok(aimed.length >= 4, aimed.join(' '));
});

test('the dog leaps at a low gull and makes them drop their snack, but not a high one', () => {
  for (const [y, gets] of [[1, true], [7, false]] as const) {
    const match = start();
    const { dog } = match.trouble;
    Object.assign(dog, { mode: 'trot', x: 0, z: DOG_RUNS.z, y: 0 });
    const a = put(match, 'a', -10, y, DOG_RUNS.z, { yaw: Math.PI / 2, held: PIZZA, speed: 10 });
    run(match, 2.5, () => a.held === null, () => { a.y = y; });
    assert.equal(a.held === null, gets);
    assert.equal(count(match, 'bite'), gets ? 1 : 0);
    if (!gets) continue;
    assert.equal(a.tumble, 0);
    assert.ok(match.snacks.some((s) => s.kind === PIZZA && s.spot < 0));
  }
});

test('the dog stays near its own bit of beach', () => {
  const match = start();
  Object.assign(match.trouble.dog, { mode: 'trot', x: 0, z: DOG_RUNS.z });
  const seen = new Set<number>();
  run(match, 80, () => false, () => {
    const { x, z } = match.trouble.dog;
    seen.add(Math.sign(Math.round(x / 30)));
    assert.ok(Math.abs(x) < DOG_RUNS.x + 3 && Math.abs(z - DOG_RUNS.z) <= DOG_RUNS.stray + 0.01);
  });
  assert.deepEqual([...seen].sort(), [-1, 0, 1]);
});

test('granny swats whoever hangs about by the best picnic, unless she is asleep or they are high up', () => {
  const visit = (mode: 'watch' | 'doze', y: number) => {
    const match = start();
    Object.assign(match.trouble.granny, { mode, left: 99, rest: 0 });
    const a = put(match, 'a', granny.x - 3, y, granny.z, { held: PIZZA });
    run(match, 1, () => a.held === null, () => Object.assign(a, { x: granny.x - 3, y, z: granny.z }));
    return a;
  };
  const a = visit('watch', 1.5);
  assert.ok(a.held === null && a.tumble > 0);
  assert.equal(visit('doze', 1.5).held, PIZZA);
  assert.equal(visit('watch', 8).held, PIZZA);
});

test('a fast dive gets past her before she can swing', () => {
  const match = start();
  Object.assign(match.trouble.granny, { mode: 'watch', left: 99, rest: 0 });
  const a = put(match, 'a', granny.x - 4, 1.5, granny.z - 9, { speed: 26, held: PIZZA });
  run(match, 1);
  assert.equal(count(match, 'swing'), 1);
  assert.ok(a.held === PIZZA && Math.hypot(a.x - granny.x, a.z - granny.z) > GRANNY_REACH);
});

test('granny dozes off now and then, and wakes up', () => {
  const match = start();
  match.trouble.granny.left = 1;
  const naps: boolean[] = [];
  run(match, 80, () => false, () => {
    const asleep = match.trouble.granny.mode === 'doze';
    if (naps.at(-1) !== asleep) naps.push(asleep);
  });
  assert.ok(naps.filter(Boolean).length >= 3);
});

test('nobody is hit twice in a row', () => {
  const match = start();
  Object.assign(match.trouble.granny, { mode: 'watch', left: 99, rest: 0 });
  const a = put(match, 'a', granny.x - 3, 1.5, granny.z);
  let hits = 0;
  run(match, 2.8, () => false, () => {
    Object.assign(a, { x: granny.x - 3, y: 1.5, z: granny.z });
    hits = Math.max(hits, count(match, 'swat'));
  });
  assert.equal(hits, 1);
});
