import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nestAt } from '../src/beach.ts';
import type { Match } from '../src/match.ts';
import { STILL } from '../src/physics.ts';
import type { Fly } from '../src/physics.ts';
import { Self } from '../src/self.ts';
import type { GullView } from '../src/shared.ts';
import { PIZZA } from '../src/snacks.ts';
import { DT, lying, noMore, playing, put } from './help.ts';

/**
 * Your own browser flies ahead of the server by `late` ticks each way. Runs both and says how far the browser's gull ever
 * is from where the server puts it for the same moment, and how far apart they are at the end.
 */
function together(seconds: number, late: number, flyAt: (t: number) => Fly, setUp: (match: Match) => void, each: (match: Match, t: number) => void = () => {}) {
  const match = playing(['a', 'b']);
  noMore(match);
  match.snacks = [];
  put(match, 'b', 60, 20, 55);
  setUp(match);
  const view = () => match.view().gulls[0]!;
  const self = new Self(view());
  const wentTo: { x: number; y: number; z: number }[] = [];
  const toServer: Fly[] = [];
  const toBrowser: GullView[] = [];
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
      const g = match.gull('a')!;
      const mine = wentTo[tick - late]!;
      last = Math.hypot(g.x - mine.x, g.y - mine.y, g.z - mine.z);
      worst = Math.max(worst, last);
      toBrowser.push(view());
    }
    // What the server did `late` ticks ago arrives now, and it's about `late` ticks before that.
    const heard = toBrowser[tick - late * 2];
    if (heard) self.correct(heard, (tick - late * 2 + 1) * DT * 1000 - 1);
  }
  return { worst, last, self, g: match.gull('a')! };
}

const go: Fly = { ...STILL, push: 0.5 };

test('climbing, diving and turning feel the same here as they turn out on the server', () => {
  for (const late of [1, 2, 4]) {
    const { worst } = together(4, late, (t) => (t < 1 ? { ...go, flap: true, steer: 0.4 } : t < 2 ? { ...go, dive: true } : t < 3 ? { ...go, steer: -1, push: -1 } : go), (match) => put(match, 'a', -9, 6, -35));
    assert.ok(worst < 1.2, `${worst} apart, ${late} ticks late`);
  }
});

test('picking something heavy up, which only the server decides, is soon the same on both sides', () => {
  const { self, last, g } = together(3.5, 2, () => go, (match) => {
    put(match, 'a', -9, 1, -35);
    lying(match, PIZZA, -9, 0.35, -20);
  });
  assert.equal(g.held, PIZZA);
  assert.equal(self.body.load, 0.95);
  assert.ok(last < 1.5, `${last} apart`);
});

test('so is being bumped', () => {
  let done = false;
  const { self, last, g } = together(3, 2, () => go, (match) => put(match, 'a', -9, 9, -35), (match, t) => {
    if (t < 0.5 || done) return;
    done = true;
    match.gull('a')!.tumble = 1;
  });
  assert.ok(done && g.tumble === 0);
  assert.equal(self.body.tumble, 0);
  assert.ok(last < 1.5, `${last} apart`);
});

test('so are being soaked, sticky and spun round', () => {
  let done = false;
  const { self, last, g } = together(5, 2, (t) => ({ ...go, flap: t > 0.5 && t < 4 }), (match) => put(match, 'a', -9, 9, -35), (match, t) => {
    if (t < 0.7 || done) return;
    done = true;
    Object.assign(match.gull('a')!, { tumble: 1, spin: 1, sticky: 2, soak: 2 });
  });
  assert.ok(done && g.soak === 0 && g.sticky === 0);
  assert.ok(Math.abs(self.body.sticky) < 0.2 && self.body.soak === 0);
  assert.ok(last < 1.5, `${last} apart`);
});

test('so is landing in a nest, and flapping off it feels instant', () => {
  let offAt = 0;
  const { self, last, g } = together(3, 3, (t) => ({ ...STILL, flap: t > 1.2 }), (match) => {
    const nest = nestAt(match.gull('b')!.nest);
    match.gull('b')!.haul = [{ kind: PIZZA, points: 5 }];
    put(match, 'a', nest.x, nest.y + 1, nest.z + 6, { yaw: Math.PI });
  }, (match) => { if (!offAt && match.news.some((h) => h.what === 'saved')) offAt = 1; });
  assert.ok(offAt === 1 && g.sit === -1 && self.body.sit === -1);
  assert.ok(last < 1.5, `${last} apart`);
});

test('so is being tangled in a string', () => {
  let done = false;
  const tangled = together(3, 2, () => go, (match) => put(match, 'a', -9, 9, -35), (match, t) => {
    if (t < 0.5 || done) return;
    done = true;
    match.gull('a')!.tangle = 1;
  });
  assert.ok(done && tangled.g.tangle === 0 && tangled.self.body.tangle === 0);
  assert.ok(tangled.last < 1.5, `${tangled.last} apart`);
});

test('being put somewhere else is taken as it is', () => {
  const match = playing(['a']);
  const self = new Self(match.view().gulls[0]!);
  for (let i = 1; i < 10; i++) self.step(go, DT, i * 50);
  const { x, y, z } = nestAt(0);
  put(match, 'a', x, y, z);
  self.correct(match.view().gulls[0]!, 400);
  assert.ok(Math.hypot(self.body.x - x, self.body.z - z) < 3);
});
