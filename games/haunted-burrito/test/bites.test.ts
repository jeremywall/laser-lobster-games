import assert from 'node:assert/strict';
import { test } from 'node:test';
import { biteSize, dealTroubles, planBites, tiltAt } from '../src/burrito.ts';
import { MEALS } from '../src/shared.ts';
import { BITE_SPEEDUP, FIRST_BITE, QUICK_AFTER, RADIUS, SHAPES, TILT_QUICK, WARNING_SECONDS } from '../src/tuning.ts';
import { place, seeded, started, until } from './help.ts';

const close = (a: number, b: number, by = 1e-6) => assert.ok(Math.abs(a - b) < by, `${a} should be ${b}`);

test('bites start 8 seconds apart, get quicker, and tip the food more each time', () => {
  for (const meal of MEALS) {
    const { bites } = planBites(-1, undefined, meal);
    const { turns, quick } = SHAPES[meal];
    assert.equal(bites.length, SHAPES[meal].bites);
    close(bites[0]!.at, FIRST_BITE);
    close(bites[0]!.warnAt, FIRST_BITE - WARNING_SECONDS);
    for (let i = 1; i < bites.length; i++) assert.ok(Math.abs(bites[i]!.tilt) > Math.abs(bites[i - 1]!.tilt));
    let usual = FIRST_BITE;
    bites.slice(1).forEach((b, n) => {
      const gap = b.at - bites[n]!.at;
      if (quick.includes(n + 1)) {
        close(gap, WARNING_SECONDS + QUICK_AFTER);
        return;
      }
      usual *= BITE_SPEEDUP;
      // The turn takes longer, of course.
      if (!turns.includes(n + 1)) close(gap, usual);
      assert.ok(gap > WARNING_SECONDS + 1, 'there’s time between a bite and the next warning');
    });
  }
});

test('the eater turns the food around between bites, and starts on the other end', () => {
  for (const meal of MEALS) {
    for (const first of [-1, 1] as const) {
      const { bites, turns } = planBites(first, undefined, meal);
      assert.equal(turns.length, SHAPES[meal].turns.length);
      bites.forEach((b, i) => assert.equal(b.side, SHAPES[meal].turns.filter((n) => i >= n).length % 2 === 0 ? first : -first));
      turns.forEach((t, i) => {
        const n = SHAPES[meal].turns[i]!;
        assert.ok(t.at > bites[n - 1]!.at && t.ends < bites[n]!.warnAt);
      });
    }
  }
});

test('until the last bite there’s always somewhere safe, for every food: at least another bite’s worth, all in one piece', () => {
  for (const meal of MEALS) {
    for (const first of [-1, 1] as const) {
      let [left, right] = [-SHAPES[meal].half, SHAPES[meal].half];
      for (const b of planBites(first, undefined, meal).bites) {
        close(b.side === -1 ? b.from : b.to, b.side === -1 ? left : right);
        if (b.side === -1) left = b.to;
        else right = b.from;
        if (b.last) close(right, left);
        else assert.ok(right - left >= biteSize(meal) - 1e-6 && right - left >= RADIUS * 2, 'there’s room for somebody');
      }
    }
  }
});

test('every round’s over within about 90 seconds, whatever’s dealt', () => {
  for (const meal of MEALS) {
    for (let seed = 0; seed < 100; seed++) {
      const { bites } = planBites(1, dealTroubles(seeded(seed), meal), meal);
      assert.ok(bites.at(-1)!.at < 80 && bites.at(-1)!.at > 45, `${meal}: ${bites.at(-1)!.at}`);
    }
  }
});

test('a taco rocks away from the mouth before it tips toward it', () => {
  const plan = planBites(-1, undefined, 'taco');
  for (const b of plan.bites) {
    const { rocks, tiltIn } = SHAPES.taco;
    close(tiltAt(plan, b.warnAt + tiltIn), -b.tilt * rocks);
    close(tiltAt(plan, b.warnAt + tiltIn * 2), b.tilt);
    close(tiltAt(plan, b.at), b.tilt);
  }
});

test('a sub tips slowly, and stays tipped between two quick bites', () => {
  const plan = planBites(-1, undefined, 'sub');
  const [one, two] = plan.bites;
  assert.ok(Math.abs(tiltAt(plan, one!.warnAt + 0.8)) < Math.abs(one!.tilt) * 0.6);
  close(tiltAt(plan, one!.at), one!.tilt);
  for (let t = one!.at; t < two!.at; t += 0.05) assert.ok(Math.abs(tiltAt(plan, t)) >= Math.abs(one!.tilt) - 1e-6);
  close(tiltAt(plan, two!.warnAt + TILT_QUICK), two!.tilt);
  assert.equal(tiltAt(plan, two!.at + 1.1), 0);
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
    return match.bites === SHAPES.burrito.turns[0]! + 1;
  });
  assert.ok(seen.length > 55 && seen.length < 70);
  assert.ok(mouths.has('before -1') && mouths.has('after 1') && !mouths.has('before 1') && !mouths.has('after -1'));
  assert.ok(match.tube.leftOpen && match.tube.rightOpen);
});
