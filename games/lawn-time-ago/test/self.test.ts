import assert from 'node:assert/strict';
import { test } from 'node:test';
import { noHistory } from '../src/history.ts';
import { HURTS } from '../src/physics.ts';
import type { Drive } from '../src/physics.ts';
import { Self } from '../src/self.ts';
import type { MowerView } from '../src/shared.ts';
import { course, DT, put, racing } from './help.ts';

const { track, pond, spots } = course;
/**
 * Your own browser drives ahead of the server by `late` ticks each way. Runs both and says how
 * far the browser's mower ever is from where the server puts it for the same moment.
 */
function together(seconds: number, late: number, driveAt: (t: number) => Drive, setUp: (match: ReturnType<typeof racing>) => void, age = 0) {
  const match = racing(['a'], age, noHistory(course));
  setUp(match);
  const view = () => match.view('a').mowers[0]!;
  const self = new Self(view(), track, match.mower('a')!.s);
  const wentTo: { x: number; z: number }[] = [];
  const toServer: Drive[] = [];
  const toBrowser: MowerView[] = [];
  let worst = 0;
  let boosts = 0;
  for (let tick = 0; tick < seconds / DT; tick++) {
    const drive = driveAt(tick * DT);
    toServer.push(drive);
    // The browser draws more often than the server ticks.
    const before = self.body.boost;
    for (let k = 0; k < 3; k++) self.step(drive, match.ground, DT / 3, (tick + (k + 1) / 3) * DT * 1000);
    if (self.body.boost > before + 0.2) boosts++;
    wentTo.push({ x: self.body.x, z: self.body.z });
    if (tick >= late) {
      const d = toServer[tick - late]!;
      match.steer('a', d.steer, d.gas, d.drift, tick);
      match.tick();
      const m = match.mower('a')!;
      const mine = wentTo[tick - late]!;
      worst = Math.max(worst, Math.hypot(m.x - mine.x, m.z - mine.z));
      toBrowser.push(view());
    }
    // What the server did `late` ticks ago arrives now, and it's about `late` ticks before that.
    const heard = toBrowser[tick - late * 2];
    if (heard) self.correct(heard, (tick - late * 2 + 1) * DT * 1000 - 1);
  }
  return { worst, boosts, self, m: match.mower('a')! };
}

const straight: Drive = { steer: 0, gas: 1, drift: false };

test('driving, drifting and boosting feel the same here as they turn out on the server', () => {
  for (const late of [1, 2, 4]) {
    const { worst, boosts } = together(2.6, late, (t) => (t < 0.3 ? straight : t < 1.2 ? { steer: 0.35, gas: 1, drift: true } : straight), (match) => put(match, 'a', 20, -11, 28));
    assert.ok(worst < 1.5, `${worst} apart, ${late} ticks late`);
    assert.equal(boosts, 1, 'one boost from one drift');
  }
});

test('a boost strip works straight away too', () => {
  const strip = spots.find((p) => p.kind === 'flowers' && p.age === 0)!;
  const { worst, self } = together(1.2, 2, () => straight, (match) => put(match, 'a', strip.s - 16, strip.side, 28), 1);
  assert.ok(self.body.speed > 34, `${self.body.speed}`);
  assert.ok(worst < 1.5, `${worst} apart`);
});

test('being hit, which only the server knows about, is soon the same on both sides', () => {
  for (const how of Object.values(HURTS)) {
    let match!: ReturnType<typeof racing>;
    const { self, m } = together(2.4, 2, (t) => {
      if (Math.abs(t - 0.5) < 0.01) match.hurt(match.mower('a')!, how, 'egg');
      return straight;
    }, (made) => {
      match = made;
      put(match, 'a', 200, 4, 30);
    }, 1);
    assert.equal(m.hits, 1);
    assert.equal(self.body.hurt, 0);
    // The browser is two ticks ahead, which is about 3 at this speed.
    assert.ok(Math.hypot(self.body.x - m.x, self.body.z - m.z) < 5, `${Math.hypot(self.body.x - m.x, self.body.z - m.z)} apart`);
    assert.ok(Math.abs(self.body.speed - m.speed) < 3);
  }
});

test('being put somewhere else is taken as it is', () => {
  const match = racing(['a']);
  put(match, 'a', pond.s - 30);
  const self = new Self(match.view('a').mowers[0]!, track, match.mower('a')!.s);
  for (let i = 1; i < 10; i++) self.step(straight, match.ground, DT, i * 50);
  put(match, 'a', 700);
  self.correct(match.view('a').mowers[0]!, 300);
  assert.ok(Math.abs(self.s - 700) < 15, `it still thinks it's at ${self.s}`);
  assert.ok(Math.hypot(self.body.x - match.mower('a')!.x, self.body.z - match.mower('a')!.z) < 8);
});
