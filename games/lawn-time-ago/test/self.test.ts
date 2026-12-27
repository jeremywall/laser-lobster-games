import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boxesIn } from '../src/boxes.ts';
import { noHistory } from '../src/history.ts';
import { HURTS } from '../src/physics.ts';
import type { Drive } from '../src/physics.ts';
import { Self } from '../src/self.ts';
import { driving } from '../src/shared.ts';
import type { MowerView } from '../src/shared.ts';
import { BOX_BOOST, SET_SECONDS } from '../src/tuning.ts';
import { course, DT, put, racing, pond } from './help.ts';

const { track, spots } = course;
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
  // What the browser's been told about the boost boxes, and how many it took.
  const boxes = boxesIn(course, match.groups);
  const told: string[] = [];
  let there = match.view('a').boxes;
  let popped = 0;
  let worst = 0;
  let boosts = 0;
  for (let tick = 0; tick < seconds / DT; tick++) {
    const drive = driveAt(tick * DT);
    toServer.push(drive);
    // The browser draws more often than the server ticks.
    const before = self.body.boost;
    for (let k = 0; k < 3; k++) {
      const now = (tick + (k + 1) / 3) * DT * 1000;
      self.step(drive, match.ground, DT / 3, now);
      if (self.open(boxes, there, now)) popped++;
    }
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
      told.push(match.view('a').boxes);
    }
    // What the server did `late` ticks ago arrives now, and it's about `late` ticks before that.
    const heard = toBrowser[tick - late * 2];
    there = told[tick - late * 2] ?? there;
    if (heard) self.correct(heard, (tick - late * 2 + 1) * DT * 1000 - 1);
  }
  return { worst, boosts, popped, self, m: match.mower('a')! };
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

test('a boost box starts straight away, and what was in it is soon the same on both sides', () => {
  for (const late of [1, 2, 4]) for (const [kind, roll] of [['putt', 0.9], ['turbo', 0.3], ['mega', 0.1], ['rocket', 0.01]] as const) {
    let match!: ReturnType<typeof racing>;
    const setUp = (made: ReturnType<typeof racing>) => {
      match = made;
      Object.assign(match, { random: () => roll });
      // On the long straight.
      match.putBoxes([[1250, 0]]);
      put(match, 'a', 1235, 0.3, 30);
    };
    // The box is half a second away.
    const early = together(0.5, late, () => straight, setUp, 1);
    assert.equal(early.popped, 1);
    assert.ok(early.self.body.boost > 0.3 && early.self.body.speed > 31, `${kind} hasn't started: ${early.self.body.speed}`);
    if (late > 1) assert.equal(early.m.boxes, 0, 'before the server knows');
    const { self, m, popped, worst } = together(1.4, late, () => straight, setUp, 1);
    assert.deepEqual([m.prize, m.boxes, popped], [kind, 1, 1]);
    // Only a rocket is much faster than what the browser guessed until it hears.
    assert.ok(worst < (kind === 'rocket' ? 4 : 1.5), `${kind}: ${worst} apart, ${late} ticks late`);
    const behind = late * DT;
    assert.ok(Math.abs(self.body.boost - Math.max(0, m.boost - behind)) < 0.35, `${kind}: ${self.body.boost} here and ${m.boost} there`);
    assert.ok(Math.abs(self.body.rocket - Math.max(0, m.rocket - behind)) < 0.12, `${kind}: ${self.body.rocket} here and ${m.rocket} there`);
    // Once it’s run out, they’re together again.
    const after = together(1.6 + BOX_BOOST[kind], late, () => straight, setUp, 1);
    assert.equal(after.self.body.boost, 0);
    assert.ok(Math.abs(after.self.body.speed - after.m.speed) < 1, `${kind}: ${after.self.body.speed} here and ${after.m.speed} there`);
    assert.equal(after.popped, 1);
  }
});

test('a box someone else got to first is given back', () => {
  const match = racing(['a', 'b']);
  match.putBoxes([[230, 0]]);
  put(match, 'a', 229, 0, 30);
  const boxes = boxesIn(course, match.groups);
  const self = new Self(match.view('a').mowers[0]!, track, match.mower('a')!.s);
  self.step(straight, match.ground, DT, 50);
  self.step(straight, match.ground, DT, 100);
  assert.ok(self.open(boxes, '111', 100));
  assert.ok(!self.open(boxes, '111', 110), 'only once');
  assert.ok(self.took(1, 110) && !self.took(0, 110));
  assert.ok(self.body.boost > 0.5);
  // The server's had it as gone all along.
  match.boxes[1]!.gone = 3;
  match.tick();
  match.tick();
  self.correct(match.view('a').mowers[0]!, 100);
  assert.equal(self.body.boost, 0);
  assert.ok(!self.took(1, 1200), 'and we stop hiding it');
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

test('the browser and the server agree about when you can move, after a storm', () => {
  // Everyone holds go and steers from the moment the storm clears, and in another match nobody touches anything.
  const everyone = ['a', 'b', 'c', 'd', 'e'];
  const [busy, idle] = [0, 1].map(() => {
    const match = racing(everyone);
    everyone.forEach((id, i) => put(match, id, track.length - 1 - i * 50, 0, 30));
    match.steer('a', 0, 1, false, 1);
    while (match.phase !== 'set') match.tick();
    match.putBoxes([]);
    match.steer('a', 0, 0, false, 1);
    return match;
  }) as [ReturnType<typeof racing>, ReturnType<typeof racing>];
  const go: Drive = { steer: 0.1, gas: 1, drift: false };
  for (const id of everyone) busy.steer(id, go.steer, go.gas, go.drift, 2);
  const selves = new Map<string, Self>();
  const since = new Map<string, number>();
  const began: string[] = [];
  let waited = 0;
  // Until the last has been off for a while.
  for (let tick = 0; tick < 6.5 / DT; tick++) {
    const [now, still] = [busy.view('a'), idle.view('a')];
    if (now.phase === 'set') waited++;
    for (const [i, m] of now.mowers.entries()) {
      if (!driving(now, m)) {
        assert.ok(!selves.has(m.id));
        assert.deepEqual([m.x, m.z, m.yaw, m.speed], [still.mowers[i]!.x, still.mowers[i]!.z, still.mowers[i]!.yaw, still.mowers[i]!.speed], 'what they held did something early');
        continue;
      }
      if (!selves.has(m.id)) {
        selves.set(m.id, new Self(m, track));
        began.push(m.id);
        since.set(m.id, tick);
      }
      // After that, how the state's numbers are rounded adds up.
      if (tick - since.get(m.id)! > 1.5 / DT) continue;
      const { body } = selves.get(m.id)!;
      assert.ok(Math.hypot(body.x - m.x, body.z - m.z) < 0.5, `${m.id} is ${Math.hypot(body.x - m.x, body.z - m.z)} apart`);
    }
    // The browser drives everyone it thinks can drive, and the server ticks.
    for (const self of selves.values()) self.step(go, busy.ground, DT, tick * 50);
    busy.tick();
    idle.tick();
  }
  assert.equal(waited, SET_SECONDS / DT);
  assert.deepEqual(began, everyone);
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
