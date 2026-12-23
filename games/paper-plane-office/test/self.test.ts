import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BALL, DART, STUNT } from '../src/folds.ts';
import type { Match } from '../src/match.ts';
import { CHECKPOINTS, SWITCHES } from '../src/office.ts';
import { STILL } from '../src/physics.ts';
import type { Fly } from '../src/physics.ts';
import { Self } from '../src/self.ts';
import type { PlaneView } from '../src/shared.ts';
import { DT, put, racing } from './help.ts';

/**
 * Your own browser flies ahead of the server by `late` ticks each way. Runs both and says how far the browser's plane ever
 * is from where the server puts it for the same moment, and how far apart they are at the end.
 */
function together(fold: number, seconds: number, late: number, flyAt: (t: number) => Fly, setUp: (match: Match) => void, each: (match: Match, t: number) => void = () => {}) {
  const match = racing(['a'], { fold });
  setUp(match);
  const view = () => match.view().planes[0]!;
  const self = new Self(view());
  const wentTo: { x: number; y: number; z: number }[] = [];
  const toServer: Fly[] = [];
  const toBrowser: PlaneView[] = [];
  let [worst, last] = [0, 0];
  for (let tick = 0; tick < seconds / DT; tick++) {
    const fly = flyAt(tick * DT);
    toServer.push(fly);
    // The browser draws more often than the server ticks.
    for (let k = 0; k < 3; k++) self.step(fly, DT / 3, (tick + (k + 1) / 3) * DT * 1000);
    wentTo.push({ x: self.body.x, y: self.body.y, z: self.body.z });
    if (tick >= late) {
      each(match, tick * DT);
      match.steer('a', toServer[tick - late]!, tick);
      match.tick();
      const g = match.plane('a')!;
      const mine = wentTo[tick - late]!;
      last = Math.hypot(g.x - mine.x, g.y - mine.y, g.z - mine.z);
      worst = Math.max(worst, last);
      toBrowser.push(view());
    }
    // What the server did `late` ticks ago arrives now, and it's about `late` ticks before that.
    const heard = toBrowser[tick - late * 2];
    if (heard) self.correct(heard, (tick - late * 2 + 1) * DT * 1000 - 1);
  }
  return { worst, last };
}

test('diving, climbing, turning and riding a vent feel the same here as they turn out on the server', () => {
  for (const fold of [DART, STUNT]) {
    for (const late of [1, 2, 4]) {
      const { worst } = together(fold, 4, late, (t) => ({ steer: t < 1 ? 0.3 : t < 2 ? -0.4 : 0, nose: t < 0.6 ? -1 : t < 1.4 ? 0.8 : 0, easy: t > 2 }), (match) => put(match, 'a', -6, 15, 20));
      assert.ok(worst < 1.5, `${worst} apart, ${late} ticks late`);
    }
  }
});

test('so do bumping off a wall and bouncing about as a ball', () => {
  const wall = together(STUNT, 2.5, 2, () => STILL, (match) => put(match, 'a', 20, 24, 95, { yaw: 1.2, speed: 20 }));
  assert.ok(wall.last < 2.5, `${wall.last} apart`);
  const ball = together(BALL, 3, 2, () => STILL, (match) => put(match, 'a', 0, 9, 18));
  assert.ok(ball.worst < 2.5 && ball.last < 1.5, `${ball.worst} apart, and ${ball.last} at the end`);
});

test('a gust the browser did not know about is soon made up', () => {
  let done = false;
  const { last } = together(STUNT, 3, 2, () => STILL, (match) => put(match, 'a', 0, 22, 20), (match, t) => {
    if (t < 0.5 || done) return;
    done = true;
    match.plane('a')!.x += 2;
  });
  assert.ok(done && last < 1, `${last} apart`);
});

test('being crumpled and soaked, and switches changing the air, all fly the same here as on the server', () => {
  const { worst } = together(STUNT, 3, 2, (t) => ({ steer: t < 1 ? 0.2 : 0, nose: 0, easy: true }), (match) => put(match, 'a', 0, 18, 20, { crumple: 3, soggy: 2, heavy: 1 }));
  assert.ok(worst < 1.5, `${worst} apart`);
  // The fan by the first switch, off and on.
  const { fan } = SWITCHES[0]!;
  const speeds = [0, 1].map((flips) => {
    const match = racing(['a'], { fold: STUNT });
    put(match, 'a', fan.x, fan.y, fan.z, { yaw: fan.yaw });
    const self = new Self(match.view().planes[0]!);
    for (let i = 0; i < 20; i++) self.step(STILL, DT, i * 50, [], flips);
    return self.body.speed;
  });
  assert.ok(speeds[0]! > speeds[1]! + 3, `${speeds}`);
});

test('being put somewhere else is taken as it is', () => {
  const match = racing(['a']);
  const self = new Self(match.view().planes[0]!);
  for (let i = 1; i < 10; i++) self.step(STILL, DT, i * 50);
  const { x, y, z } = CHECKPOINTS[4]!;
  put(match, 'a', x, y, z);
  self.correct(match.view().planes[0]!, 400);
  assert.ok(Math.hypot(self.body.x - x, self.body.z - z) < 3);
});
