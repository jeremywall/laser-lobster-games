import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planBites, tiltAt } from '../src/burrito.ts';
import { BITES, FIRST_BITE, HALF_LENGTH, RADIUS, TURN_AFTER, WARNING_SECONDS } from '../src/tuning.ts';
import { place, started, until } from './help.ts';

const close = (a: number, b: number, by = 1e-6) => assert.ok(Math.abs(a - b) < by, `${a} should be ${b}`);

test('bites start 8 seconds apart, get quicker, and tip the burrito more each time', () => {
  const { bites } = planBites(-1);
  assert.equal(bites.length, BITES);
  close(bites[0]!.at, FIRST_BITE);
  close(bites[0]!.warnAt, FIRST_BITE - WARNING_SECONDS);
  for (let i = 1; i < BITES; i++) assert.ok(Math.abs(bites[i]!.tilt) > Math.abs(bites[i - 1]!.tilt));
  const gaps = bites.slice(1).map((b, i) => b.at - bites[i]!.at);
  gaps.forEach((gap, i) => {
    // The turn takes longer, of course.
    if (i > 0 && i !== TURN_AFTER - 1 && i !== TURN_AFTER) assert.ok(gap < gaps[i - 1]!);
    assert.ok(gap > WARNING_SECONDS + 1, 'there’s time between a bite and the next warning');
  });
});

test('the eater turns the burrito around halfway, between bites, and starts on the other end', () => {
  for (const first of [-1, 1] as const) {
    const { bites, turnAt, turnEnds } = planBites(first);
    assert.deepEqual(bites.map((b) => b.side), [...Array(TURN_AFTER).fill(first), ...Array(BITES - TURN_AFTER).fill(-first)]);
    assert.ok(turnAt > bites[TURN_AFTER - 1]!.at && turnEnds < bites[TURN_AFTER]!.warnAt);
  }
});

test('until the last bite there’s always somewhere safe: at least another bite’s worth, all in one piece', () => {
  for (const first of [-1, 1] as const) {
    let [left, right] = [-HALF_LENGTH, HALF_LENGTH];
    for (const b of planBites(first).bites) {
      const size = b.to - b.from;
      close(b.side === -1 ? b.from : b.to, b.side === -1 ? left : right);
      if (b.side === -1) left = b.to;
      else right = b.from;
      if (b.last) close(right, left);
      else assert.ok(right - left >= size - 1e-6 && right - left >= RADIUS * 2, 'there’s room for somebody');
    }
  }
});

test('the burrito is level between bites, and tips toward the mouth from the warning until after the bite', () => {
  for (const first of [-1, 1] as const) {
    const plan = planBites(first);
    for (const b of plan.bites) {
      assert.equal(tiltAt(plan, b.warnAt), 0);
      close(tiltAt(plan, b.warnAt + 1), b.tilt);
      close(tiltAt(plan, b.at), b.tilt);
      assert.equal(Math.sign(b.tilt), b.side);
      assert.equal(tiltAt(plan, b.at + 1.1), 0);
    }
  }
});

test('the warning shows for 2 seconds, and then the bite takes whoever’s in that chunk and nobody else', () => {
  const match = started(4);
  const bite = match.plan.bites[0]!;
  until(match, () => match.view().bite !== null);
  const shown = match.view().bite!;
  close(shown.left, WARNING_SECONDS, 0.06);
  assert.deepEqual([shown.side, shown.from, shown.to, shown.last], [-1, bite.from, bite.to, false]);
  until(match, () => match.clock >= bite.at - 0.06);
  assert.equal(match.bites, 0);
  place(match.find('a')!, bite.to - 0.5);
  place(match.find('b')!, bite.to + 4.5);
  place(match.find('c')!, 5);
  place(match.find('d')!, 12);
  // Holding on doesn't help when your bit of the burrito goes.
  match.steer('a', 0, 0, true, 0);
  match.tick();
  assert.equal(match.bites, 1);
  assert.deepEqual(match.players.map((p) => p.mode), ['ghost', 'in', 'in', 'in']);
  assert.equal(match.tube.left, bite.to);
  assert.equal(match.tube.leftOpen, true);
  assert.equal(match.tube.rightOpen, false);
  assert.equal(match.view().bite, null);
});

test('a bite takes the loose filling in it too', () => {
  const match = started(2);
  const { to, at } = match.plan.bites[0]!;
  until(match, () => match.clock >= at - 0.06);
  place(match.find('a')!, 5);
  const piece = (n: number, x: number) => ({ n, kind: 'corn' as const, x, y: 5, vx: 0, vy: 0, size: 1.5, give: 3, air: 0 });
  match.filling = [piece(0, to - 2), piece(1, to + 6)];
  match.tick();
  assert.deepEqual(match.filling.map((f) => f.n), [1]);
});

test('everyone’s told about the turn, and the mouth goes round during it', () => {
  const match = started(2);
  const keepSafe = () => match.players.forEach((p, i) => { if (p.mode === 'in') place(p, 3 + i * 6); });
  const seen: (number | null)[] = [];
  const mouths = new Set<string>();
  until(match, () => {
    keepSafe();
    const view = match.view();
    if (view.turning !== null) {
      seen.push(view.turning);
      assert.equal(view.bite, null);
      mouths.add(`${view.turning < 0.48 ? 'before' : view.turning > 0.52 ? 'after' : 'during'} ${view.mouth}`);
    }
    return match.bites === TURN_AFTER + 1;
  });
  assert.ok(seen.length > 55 && seen.length < 70);
  assert.ok(mouths.has('before -1') && mouths.has('after 1') && !mouths.has('before 1') && !mouths.has('after -1'));
  assert.ok(match.tube.leftOpen && match.tube.rightOpen);
});
