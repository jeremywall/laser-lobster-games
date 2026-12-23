import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isHot, windAt } from '../src/air.ts';
import { BALL, DART, FOLDS, GLIDER, STUNT } from '../src/folds.ts';
import { Match } from '../src/match.ts';
import { AIR, CHECKPOINTS, CUPS, DRAWERS, DRIPS, FINISH, flipsOf, inside, isOn, progressAt, ROOMS, routeAt, SOLIDS, SWITCHES, TAPES } from '../src/office.ts';
import { newBody, STILL, stepPlane } from '../src/physics.ts';
import type { Body, Fly } from '../src/physics.ts';
import { sheetsAt } from '../src/sheets.ts';
import { BAND, CLIP, STICKY, SUPPLIES } from '../src/supplies.ts';
import { CLIP_SECONDS, CRUMPLES, FLOOR, PRINT_SECONDS, SAFE_SECONDS, SHEET_KEEP, SOGGY_SECONDS, STICKY_SECONDS, SWITCH_SECONDS } from '../src/tuning.ts';
import { DT, flyTo, pilot, put, racing, run } from './help.ts';

const near = (a: number, b: number, by = 0.11) => assert.ok(Math.abs(a - b) <= by, `${a} is not about ${b}`);
const many = (match: Match, what: string) => match.news.filter((h) => h.what === what).length;
/** Out over the copy room, high up, where the air's still, heading +x. */
const still = (fold: number, more: Partial<Body> = {}): Body => ({ ...newBody(fold, { x: 214, y: 27, z: 425, yaw: Math.PI / 2 }, 14), ...more });
const fly = (b: Body, seconds: number, how: Partial<Fly> = {}) => {
  for (let t = 0; t < seconds - 1e-9; t += DT) stepPlane(b, { ...STILL, ...how }, DT);
  return b;
};
/** Straight at the wall of the mail room. */
const atWall = (match: Match, id = 'a', more = {}) => put(match, id, 31, 24, 95, { yaw: Math.PI / 2, speed: 18, ...more });

// --- Crumpling ---

test('a hard bump crumples you one level, up to three, and a glancing one does not', () => {
  const match = racing(['a'], { fold: STUNT });
  for (const level of [1, 2, 3, 3]) {
    const p = atWall(match, 'a', { bumped: 0 });
    run(match, 0.4);
    assert.equal(p.crumple, level);
  }
  assert.equal(many(match, 'crumple'), CRUMPLES);
  const other = racing(['a'], { fold: STUNT });
  atWall(other, 'a', { yaw: 0.25 });
  run(other, 1);
  assert.equal(other.plane('a')!.crumple, 0);
});

test('one crash into a corner only counts once', () => {
  const match = racing(['a'], { fold: DART });
  const p = put(match, 'a', 32, 24, 158, { yaw: 0.8, speed: 20 });
  run(match, 0.7);
  assert.equal(p.crumple, 1);
});

test('the ball crumples off walls, but not from landing on the floor', () => {
  const match = racing(['a'], { fold: BALL });
  const p = put(match, 'a', 0, 24, 18);
  run(match, 2.5);
  assert.equal(p.crumple, 0);
  atWall(match);
  run(match, 0.4);
  assert.equal(p.crumple, 1);
});

test('each crumple is a little slower and droopier, for every fold', () => {
  for (const fold of [DART, GLIDER, STUNT]) {
    const went = [0, 1, 2, 3].map((crumple) => fly(still(fold, { crumple }), 2.5));
    for (let n = 1; n <= CRUMPLES; n++) {
      assert.ok(went[n]!.x < went[n - 1]!.x - 0.2, `${FOLDS[fold]!.id} at ${n} goes ${went[n]!.x}, after ${went[n - 1]!.x}`);
      assert.ok(went[n]!.y < went[n - 1]!.y - 0.2);
      assert.ok(went[n]!.x > went[n - 1]!.x - 3, 'but only a little');
    }
  }
  const rolls = [0, 3].map((crumple) => fly(newBody(BALL, { x: 86, y: FLOOR, z: 402, yaw: Math.PI / 2 }, 12), 2, {}) && fly({ ...newBody(BALL, { x: 86, y: FLOOR, z: 402, yaw: Math.PI / 2 }, 12), crumple }, 2));
  assert.ok(rolls[1]!.speed < rolls[0]!.speed - 1);
});

test('being printed again makes you flat, dry and new', () => {
  const match = racing(['a'], { fold: DART });
  const p = put(match, 'a', 0, 1, 120, { pitch: -0.8, crumple: 3, soggy: 4, heavy: 2 });
  run(match, 1, () => p.gone > 0);
  assert.equal(p.crumple, 3, 'still crumpled on the floor');
  run(match, PRINT_SECONDS + 1, () => p.gone <= 0);
  assert.deepEqual([p.crumple, p.soggy, p.heavy], [0, 0, 0]);
});

test('flying past a tape dispenser takes off every crumple', () => {
  for (const t of TAPES) {
    const match = racing(['a'], { fold: STUNT });
    const p = put(match, 'a', t.x + 5, 12, t.z, { crumple: 3 });
    run(match, DT);
    assert.equal(p.crumple, 0);
    assert.equal(many(match, 'tape'), 1);
    put(match, 'a', t.x + 5, 12, t.z);
    run(match, DT);
    assert.equal(many(match, 'tape'), 1, 'and there is nothing to say if you were flat');
  }
});

// --- Coffee ---

test('mugs and drips make you soggy for 5 seconds, and soggy is heavy', () => {
  for (const at of [...DRIPS.map((d) => ({ ...d, y: 12 })), ...CUPS.map((c) => ({ ...c, y: c.y + 2 }))]) {
    const match = racing(['a'], { fold: GLIDER });
    const p = put(match, 'a', at.x, at.y, at.z);
    run(match, DT);
    assert.equal(p.soggy, SOGGY_SECONDS);
    assert.equal(many(match, 'splash'), 1);
    // Somewhere with nothing in it, for as long as it takes.
    near(run(match, 10, () => p.soggy <= 0, () => { put(match, 'a', 100, 27, 420, { soggy: p.soggy }); }), SOGGY_SECONDS);
  }
  for (const fold of [DART, GLIDER, STUNT]) assert.ok(fly(still(fold, { soggy: 5 }), 2).y < fly(still(fold), 2).y - 0.6);
});

test('mugs are only low down, and the drips go all the way to the floor for the ball', () => {
  const match = racing(['a'], { fold: STUNT });
  const p = put(match, 'a', CUPS[0]!.x, CUPS[0]!.y + 7, CUPS[0]!.z);
  run(match, DT);
  assert.equal(p.soggy, 0);
  const ball = racing(['a'], { fold: BALL });
  put(ball, 'a', DRIPS[0]!.x, FLOOR, DRIPS[0]!.z);
  run(ball, DT);
  assert.ok(ball.plane('a')!.soggy > 0);
});

test('flying over something hot dries you at once, and a floor vent does not', () => {
  const hot = AIR.filter((a) => a.kind === 'hot');
  assert.ok(hot.length >= 8);
  for (const a of hot) {
    const match = racing(['a'], { fold: STUNT });
    const p = put(match, 'a', a.x, a.y + 5, a.z, { soggy: 4 });
    run(match, DT);
    assert.equal(p.soggy, 0);
    assert.equal(many(match, 'dry'), 1);
  }
  for (const a of AIR) if (a.kind === 'vent') assert.ok(!isHot(a.x, 8, a.z) || hot.some((h) => Math.hypot(h.x - a.x, h.z - a.z) < 14));
});

// --- Switches ---

test('flying through a switch turns its fan on or off for 6 seconds, and then it goes back', () => {
  assert.ok(SWITCHES.some((s) => s.fan.off) && SWITCHES.some((s) => !s.fan.off), 'some of each');
  SWITCHES.forEach((s, i) => {
    const match = racing(['a', 'b'], { fold: BALL });
    const blows = () => windAt(s.fan.x + Math.sin(s.fan.yaw) * 8, s.fan.y, s.fan.z + Math.cos(s.fan.yaw) * 8, undefined, flipsOf(match.flips));
    const usual = Math.hypot(blows().x, blows().z);
    const p = put(match, 'a', s.x, 1, s.z);
    run(match, DT);
    assert.ok(match.flips[i]! > 0);
    assert.equal(many(match, 'switch'), 1);
    const now = Math.hypot(blows().x, blows().z);
    assert.ok(s.fan.off ? now > usual + 5 : now < usual - 5, `switch ${i}: ${usual} and then ${now}`);
    // Going through again does nothing until it's gone back.
    run(match, 1, () => false, () => put(match, 'a', s.x, 1, s.z));
    assert.equal(many(match, 'switch'), 1);
    p.gone = 99;
    near(1 + DT + run(match, 10, () => match.flips[i] === 0), SWITCH_SECONDS);
    near(Math.hypot(blows().x, blows().z), usual);
  });
});

test('switches all start the usual way each race', () => {
  const match = racing(['a']);
  put(match, 'a', SWITCHES[0]!.x, 5, SWITCHES[0]!.z);
  run(match, DT);
  put(match, 'a', 300, 14, 46.5, { yaw: Math.PI, speed: 20 });
  run(match, 3, () => match.phase === 'break');
  run(match, 60, () => match.phase === 'race');
  assert.deepEqual(match.flips, SWITCHES.map(() => 0));
});

// --- Never stuck ---

/** Crumpled as much as can be and soaked right through, all the way. */
const worst = (easy: boolean) => (b: Body) => {
  Object.assign(b, { crumple: CRUMPLES, soggy: SOGGY_SECONDS });
  return pilot(b, easy);
};

test('fully crumpled and soggy, any fold still gets from every printer to the next checkpoint, whatever the switches are doing', () => {
  const all = (1 << SWITCHES.length) - 1;
  for (let flips = 0; flips <= all; flips++) {
    FOLDS.forEach((fold, f) => {
      CHECKPOINTS.forEach((c, i) => {
        const b = newBody(f, c, 16, f === BALL ? 0 : 0.16);
        const next = CHECKPOINTS[i + 1]?.along ?? FINISH - 1;
        const went = flyTo(b, next, 30, worst(flips % 2 === 1), flips);
        assert.ok(went.there, `${fold.id} from printer ${i}, switches ${flips.toString(2)}: ${went.crashed ? 'crashed' : 'ran out of time'} at ${progressAt(b.x, b.y, b.z).toFixed(0)}`);
      });
    });
  }
});

test('and fully crumpled, the whole way in one flight', () => {
  FOLDS.forEach((fold, f) => {
    const b = newBody(f, { x: 0, y: 8.2, z: 11, yaw: 0 }, 19, f === BALL ? 0 : 0.16);
    const went = flyTo(b, FINISH - 1, 150, (now) => pilot(Object.assign(now, { crumple: CRUMPLES })));
    assert.ok(went.there && went.seconds < 100, `${fold.id} got to ${progressAt(b.x, b.y, b.z).toFixed(0)} in ${went.seconds.toFixed(0)}`);
  });
});

// --- Supplies ---

/** Somebody behind and somebody ahead in the open part of the mail room. */
function pair(kind: number): Match {
  const match = racing(['a', 'b'], { fold: STUNT });
  put(match, 'a', 0, 14, 60, { holds: kind });
  put(match, 'b', 0, 14, 80);
  return match;
}
const throwAt = (match: Match) => {
  match.throw('a');
  run(match, 3, () => many(match, 'hit') > 0);
};

test('a drawer gives you one supply, and you only hold one', () => {
  const match = racing(['a'], { fold: STUNT });
  const p = put(match, 'a', DRAWERS[0]!.x, 7, DRAWERS[0]!.z);
  run(match, DT);
  assert.ok(p.holds !== null && SUPPLIES[p.holds]);
  const was = p.holds;
  put(match, 'a', DRAWERS[2]!.x, 7, DRAWERS[2]!.z);
  run(match, DT);
  assert.equal(p.holds, was);
  assert.equal(many(match, 'find'), 1);
});

test('planes further back find something more often', () => {
  const found = { first: 0, last: 0 };
  let seed = 5;
  const random = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  for (let n = 0; n < 200; n++) {
    const match = new Match(['first', 'mid', 'last'], 3, random);
    run(match, 60, () => match.phase === 'race');
    put(match, 'mid', 0, 14, 300, { far: 300 });
    put(match, 'first', DRAWERS[14]!.x, 7, DRAWERS[14]!.z, { far: 950 });
    put(match, 'last', DRAWERS[0]!.x, 7, DRAWERS[0]!.z);
    run(match, DT);
    for (const id of ['first', 'last'] as const) if (match.plane(id)!.holds !== null) found[id]++;
  }
  assert.ok(found.last === 200 && found.first > 50 && found.first < 110, JSON.stringify(found));
});

test('a sticky note covers their view for 2 seconds', () => {
  const match = pair(STICKY);
  throwAt(match);
  const b = match.plane('b')!;
  assert.equal(match.plane('a')!.holds, null);
  assert.equal(match.news.find((h) => h.what === 'hit')!.by, 'a');
  assert.equal(match.view().planes[1]!.stuck, STICKY_SECONDS);
  near(run(match, 5, () => b.stuck <= 0), STICKY_SECONDS);
});

test('a rubber band pings them sideways', () => {
  const match = pair(BAND);
  const b = match.plane('b')!;
  run(match, DT);
  throwAt(match);
  const from = b.x;
  run(match, 0.6);
  assert.ok(Math.abs(b.x - from) > 4 && Math.abs(b.x - from) < 16, `${b.x - from}`);
});

test('a paper clip makes them nose-heavy for 3 seconds, and pulling up still works', () => {
  const match = pair(CLIP);
  throwAt(match);
  const b = match.plane('b')!;
  assert.equal(b.heavy, CLIP_SECONDS);
  for (const fold of [DART, GLIDER, STUNT]) {
    assert.ok(fly(still(fold, { heavy: 3 }), 1.2).pitch < fly(still(fold), 1.2).pitch - 0.3);
    assert.ok(fly(still(fold, { heavy: 3, speed: 18 }), 0.4, { nose: 1 }).pitch > 0.3);
  }
  assert.ok(fly(still(BALL, { heavy: 3 }), 0.8).y < fly(still(BALL), 0.8).y - 1);
});

test('nobody can be hit again for 3 seconds after a hit', () => {
  const match = racing(['a', 'b', 'c'], { fold: STUNT });
  put(match, 'a', 0, 14, 60, { holds: STICKY });
  put(match, 'c', 4, 14, 60, { holds: CLIP });
  const b = put(match, 'b', 0, 14, 80);
  // Both on their way at once.
  match.plane('c')!.safe = DT;
  match.throw('a');
  match.plane('a')!.safe = DT;
  match.throw('c');
  assert.ok(match.shots.every((s) => s.to === 'b') && match.shots.length === 2);
  run(match, 1.5, () => match.shots.length === 0);
  assert.equal(many(match, 'hit'), 1);
  assert.ok(b.safe > 0 && b.safe <= SAFE_SECONDS);
  // And nobody aims at them until it's over.
  assert.notEqual(match.targetOf(match.plane('a')!)?.id, 'b');
  run(match, SAFE_SECONDS + 1, () => b.safe <= 0, () => { put(match, 'a', 0, 14, 60); put(match, 'c', 4, 14, 60, { gone: 9 }); put(match, 'b', 0, 14, 80); });
  assert.equal(match.targetOf(match.plane('a')!)?.id, 'b');
});

test('it goes for the nearest ahead, then the nearest behind, and you keep it if nobody is near', () => {
  const match = racing(['a', 'b', 'c', 'd'], { fold: STUNT });
  const a = put(match, 'a', 0, 14, 80, { holds: BAND });
  put(match, 'b', 0, 14, 74);
  put(match, 'c', 0, 14, 110);
  put(match, 'd', 0, 14, 140);
  assert.equal(match.targetOf(a)!.id, 'c');
  match.leave('c');
  match.leave('d');
  assert.equal(match.targetOf(a)!.id, 'b');
  put(match, 'b', 300, 14, 200);
  match.throw('a');
  assert.equal(a.holds, BAND);
  assert.equal(match.shots.length, 0);
  assert.equal(many(match, 'nobody'), 1);
  a.holds = null;
  match.throw('a');
  assert.equal(many(match, 'nobody'), 1, 'and nothing happens with empty hands');
});

test('a wall stops it, and so does its target crashing', () => {
  const match = racing(['a', 'b'], { fold: STUNT });
  put(match, 'a', 50, 14, 420, { holds: CLIP });
  put(match, 'b', 100, 14, 420);
  match.throw('a');
  assert.equal(match.shots.length, 1);
  run(match, 3, () => match.shots.length === 0, () => { put(match, 'a', 50, 14, 420); put(match, 'b', 100, 14, 420); });
  assert.equal(many(match, 'hit'), 0);
  const again = pair(CLIP);
  again.throw('a');
  again.plane('b')!.gone = 3;
  run(again, DT);
  assert.equal(again.shots.length, 0);
});

// --- Flying sheets ---

test('sheets of paper fly across the copy room, and one that hits you shoves you and slows you a bit', () => {
  for (let t = 0; t < 30; t += 0.1) for (const s of sheetsAt(t)) assert.ok(ROOMS.some((r) => r.name === 'copy' && inside(r, s.x, Math.max(0.1, s.y), s.z)), `${s.x}, ${s.y}, ${s.z}`);
  assert.deepEqual(sheetsAt(12.3), sheetsAt(12.3), 'the same for everyone');
  assert.deepEqual(sheetsAt(0), [{ ...sheetsAt(0)[0]!, age: 0 }]);
  const match = racing(['a'], { fold: STUNT });
  run(match, 8);
  const s = sheetsAt(match.time + DT).find((o) => o.age > 0.6 && o.age < 2)!;
  const p = put(match, 'a', s.x, s.y, s.z, { yaw: Math.PI / 2, speed: 15 });
  run(match, DT);
  assert.equal(many(match, 'sheet'), 1);
  assert.ok(p.speed < 15 * SHEET_KEEP + 1 && p.wz < -8 && p.crumple === 0);
});

// --- Where it all is ---

test('everything is where you can get at it, and the good way through keeps you dry', () => {
  const clear = (x: number, y: number, z: number, room = 1) => ROOMS.some((r) => r.name !== 'duct' && inside(r, x, y, z, room)) && !SOLIDS.some((s) => inside(s, x, y, z, -room));
  for (const d of DRAWERS) assert.ok(clear(d.x, 7, d.z), `drawer at ${d.x}, ${d.z}`);
  for (const s of SWITCHES) assert.ok(clear(s.x, 7, s.z) && clear(s.x, 2, s.z), `switch at ${s.x}, ${s.z}`);
  for (const d of DRIPS) assert.ok(clear(d.x, 2, d.z), `drip at ${d.x}, ${d.z}`);
  for (const c of CUPS) assert.ok(SOLIDS.some((s) => s.y1 === c.y && c.x > s.x0 && c.x < s.x1 && c.z > s.z0 && c.z < s.z1), `mug at ${c.x}, ${c.z}`);
  for (const t of TAPES) {
    const on = routeAt(progressAt(t.x, 5, t.z));
    assert.ok(Math.hypot(on.x - t.x, on.z - t.z) < 12, 'close to the way');
  }
  for (let along = 0; along < FINISH; along++) {
    const { x, z } = routeAt(along);
    for (const d of [...DRIPS, ...CUPS]) assert.ok(Math.hypot(d.x - x, d.z - z) > 6);
  }
  for (const a of AIR) assert.equal(isOn(a, 0), !a.off);
});
